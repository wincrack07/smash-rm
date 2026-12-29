import { DurableObject } from 'cloudflare:workers';
import { Match, settingsFor } from './match.js';
import { GlobalLeaderboardDO as GlobalLeaderboardCore, routeLeaderboardRequest } from './leaderboard.js';
import { CODE_CHARS, CODE_LENGTH, MAX_PLAYERS, validCode } from '../src/multiplayer/protocol.js';

const EMPTY_TTL = 90000;
const PRESENCE_TTL = 85000;
const HELLO_TTL = 10000;
const json = (value, status = 200) => Response.json(value, { status, headers: { 'Cache-Control': 'no-store' } });

function makeCode() {
  const bytes = crypto.getRandomValues(new Uint8Array(CODE_LENGTH));
  return Array.from(bytes, (byte) => CODE_CHARS[byte % CODE_CHARS.length]).join('');
}

function rejectSocket(socket, reason) {
  socket.send(JSON.stringify({ type: 'error', reason }));
  socket.close(4000, reason);
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const origin = request.headers.get('Origin');
    if (origin && origin !== url.origin) return json({ error: 'origin' }, 403);
    const lbRes = await routeLeaderboardRequest(request, env, ctx);
    if (lbRes) return lbRes;
    if (url.pathname === '/api/rooms' && request.method === 'POST') {
      if (!request.headers.get('Content-Type')?.startsWith('application/json') ||
          Number(request.headers.get('Content-Length') || Infinity) > 1024) return json({ error: 'invalid' }, 400);
      const settings = settingsFor(await request.json().catch(() => null));
      if (!settings) return json({ error: 'invalid' }, 400);
      for (let i = 0; i < 4; i++) {
        const code = makeCode();
        if (await ctx.exports.SmashRoom.getByName(code).create({ code, ...settings })) return json({ code }, 201);
      }
      return json({ error: 'busy' }, 503);
    }

    const code = url.pathname.match(/^\/api\/rooms\/([A-Z0-9]+)$/)?.[1];
    if (!code || !validCode(code)) return json({ error: 'missing' }, 404);
    if (request.method !== 'GET' || request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') {
      return json({ error: 'websocket' }, 426);
    }
    return ctx.exports.SmashRoom.getByName(code).fetch(request);
  },
};

// One serial authority per room code. The room sleeps when no physics or
// inputs are pending. Its next message or alarm restores the same game.
export class SmashRoom extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    const saved = ctx.storage.kv.get('room');
    this.sockets = new Map();
    if (!saved) return;
    this.match = new Match(null, saved);
    this.emptySince = saved.emptySince;
    for (const ws of ctx.getWebSockets()) {
      const session = ws.deserializeAttachment();
      if (session) this.sockets.set(ws, session);
    }
    // A runtime restart can restore a checkpoint without all its sockets.
    // Release the missing seats, retaining their ability to resume.
    const connected = new Set([...this.sockets.values()].map((session) => session.id));
    const missing = this.match.active.filter((p) => !connected.has(p.id));
    if (missing.length) {
      const now = Date.now();
      for (const p of missing) this.match.leave(p.id, now);
      if (!this.match.active.length) this.emptySince = now;
      this.save();
      this.scheduleAlarm();
      this.broadcast({ type: 'roster', ...this.match.roster() });
    }
    this.schedulePhysics();
  }

  create(settings) {
    if (this.match) return false;
    this.match = new Match(settings);
    this.emptySince = Date.now();
    this.save();
    this.scheduleAlarm();
    return true;
  }

  fetch() {
    const [client, ws] = Object.values(new WebSocketPair());
    if (!this.match || (this.emptySince && Date.now() - this.emptySince >= EMPTY_TTL) ||
        this.sockets.size >= MAX_PLAYERS + 4) {
      ws.accept();
      rejectSocket(ws, this.sockets.size >= MAX_PLAYERS + 4 ? 'full' : 'missing');
    } else {
      this.ctx.acceptWebSocket(ws);
      const session = { id: null, seen: Date.now(), count: 0, window: 0 };
      this.sockets.set(ws, session);
      ws.serializeAttachment(session);
      this.scheduleAlarm();
    }
    return new Response(null, { status: 101, webSocket: client });
  }

  save() {
    clearTimeout(this.saveTimer);
    this.saveTimer = null;
    this.ctx.storage.kv.put('room', { ...this.match.checkpoint(), emptySince: this.emptySince });
  }

  saveSoon() {
    // Coalesce movement and physics writes. A pending timer also prevents
    // hibernation before the final pose has been saved.
    this.saveTimer ??= setTimeout(() => this.save(), 1500);
  }

  scheduleAlarm() {
    let next = this.emptySince ? this.emptySince + EMPTY_TTL : Infinity;
    for (const session of this.sockets.values()) {
      next = Math.min(next, session.seen + (session.id ? PRESENCE_TTL : HELLO_TTL));
    }
    next = Math.min(next, this.match.deadline);
    if (Number.isFinite(next) && this.alarmAt !== next) {
      this.alarmAt = next;
      this.ctx.storage.setAlarm(next);
    }
  }

  async alarm() {
    this.alarmAt = null;
    if (!this.match) return;
    const now = Date.now();
    for (const [ws, session] of this.sockets) {
      if (now - session.seen >= (session.id ? PRESENCE_TTL : HELLO_TTL)) {
        this.disconnect(ws);
        ws.close(4001, 'timeout');
      }
    }
    if (this.emptySince && now - this.emptySince >= EMPTY_TTL) {
      clearTimeout(this.physicsTimer);
      clearTimeout(this.saveTimer);
      for (const ws of this.sockets.keys()) ws.close(4000, 'missing');
      this.sockets.clear();
      this.match = null;
      await this.ctx.storage.deleteAll();
      return;
    }
    this.step(now);
    this.scheduleAlarm();
  }

  sendTo(playerId, data) {
    const message = JSON.stringify(data);
    for (const [ws, session] of this.sockets) {
      if (session.id === playerId && ws.readyState === WebSocket.OPEN) {
        ws.send(message);
        return;
      }
    }
  }

  broadcast(data, except) {
    const message = JSON.stringify(data);
    for (const [ws, session] of this.sockets) {
      if (session.id && ws !== except && ws.readyState === WebSocket.OPEN) ws.send(message);
    }
  }

  schedulePhysics() {
    if (this.match.state.phase !== 'playing') return;
    const now = Date.now();
    const physicsAt = this.match.world.moving() ? Math.max(now + 34, this.match.state.startAt) : Infinity;
    const continuousAt = this.match.needsContinuousTick() ? Math.max(now + 110, this.match.state.startAt) : Infinity;
    const next = Math.min(physicsAt, continuousAt, this.match.nextRespawn);
    if (!Number.isFinite(next) || (this.physicsTimer && this.physicsAt <= next)) return;
    clearTimeout(this.physicsTimer);
    this.physicsAt = next;
    this.physicsTimer = setTimeout(() => {
      this.physicsTimer = null;
      this.step(Date.now());
    }, Math.max(0, next - now));
  }

  step(now) {
    const match = this.match;
    if (match.state.phase !== 'playing') return;
    match.advance(now);
    const frame = match.frame();
    if (frame) {
      this.broadcast(frame);
      this.saveSoon();
    }
    if (match.state.phase === 'ended') this.end();
    else this.schedulePhysics();
  }

  end() {
    const { endAt, results } = this.match.state;
    this.broadcast({ type: 'ended', endAt, results, ...this.match.roster() });
    this.save();
    this.scheduleAlarm();
  }

  join(ws, session, msg, now) {
    this.step(now);
    const p = this.match.join(msg.name, msg.token, now, msg.operator);
    if (!p) return rejectSocket(ws, 'full');
    for (const [other, peer] of this.sockets) {
      if (peer.id === p.id) {
        this.sockets.delete(other);
        other.close(4000, 'replaced');
      }
    }
    session.id = p.id;
    ws.serializeAttachment(session);
    this.emptySince = 0;
    this.schedulePhysics();
    this.save();
    this.scheduleAlarm();
    ws.send(JSON.stringify({ type: 'welcome', self: p.id, token: p.token, state: this.match.snapshot(now) }));
    if (this.match.state.variant === 'infiltrator' && this.match.infiltrator) {
      const rolePayload = this.match.rolePayloadFor(p.id);
      if (rolePayload) this.sendTo(p.id, { type: 'role', ...rolePayload });
    }
    this.broadcast({ type: 'roster', ...this.match.roster() }, ws);
  }

  webSocketMessage(ws, data) {
    const session = this.sockets.get(ws);
    if (!session || !this.match) return;
    const now = Date.now();
    if (now - session.window >= 1000) { session.window = now; session.count = 0; }
    if (++session.count > 50 || typeof data !== 'string' || data.length > 1024) {
      ws.close(4000, 'invalid');
      return;
    }
    let msg;
    try { msg = JSON.parse(data); } catch { return; }
    if (typeof msg?.type !== 'string') return;
    if (!session.id) {
      if (msg.type === 'hello') this.join(ws, session, msg, now);
      return;
    }
    session.seen = now;
    ws.serializeAttachment(session);
    if (msg.type === 'leave') {
      this.disconnect(ws, true);
      ws.close(1000, 'left');
      return;
    }
    if (msg.type === 'ping') {
      ws.send(JSON.stringify({ type: 'pong', now, sent: msg.sent }));
      return;
    }
    const match = this.match;
    const p = match.player(session.id);
    if (!p) return;
    if (now >= match.deadline) this.step(now);
    if (msg.type === 'move') {
      if (match.action(p, msg, now) === 'move') {
        this.broadcast({ type: 'pose', id: p.id, pose: [p.x, p.z, p.yaw, p.pitch, p.weapon] }, ws);
        if (match.world.getHeldProp(p.id)) this.step(now);
        this.saveSoon();
      }
      return;
    }
    this.step(now);
    const action = match.action(p, msg, now);
    if (!action) return;
    if (action === 'start') {
      clearTimeout(this.physicsTimer);
      this.physicsTimer = null;
      match.frame();
      this.broadcast(match.snapshot(now));
      if (match.state.variant === 'infiltrator' && match.infiltrator) {
        for (const peer of this.sockets.values()) {
          if (!peer.id) continue;
          const rolePayload = match.rolePayloadFor(peer.id);
          if (rolePayload) this.sendTo(peer.id, { type: 'role', ...rolePayload });
        }
      }
      this.save();
      this.schedulePhysics();
      this.scheduleAlarm();
    } else if (action === 'next_day') {
      clearTimeout(this.physicsTimer);
      this.physicsTimer = null;
      match.frame();
      this.broadcast(match.snapshot(now));
      this.save();
      this.schedulePhysics();
      this.scheduleAlarm();
    } else if (action === 'infiltrator_update' || action === 'coop_update') {
      this.step(now);
      this.saveSoon();
    } else if (action === 'operator') {
      this.broadcast({ type: 'roster', ...match.roster() });
      this.saveSoon();
    } else if (action === 'end') {
      this.end();
    } else {
      if (action === 'drop') {
        this.broadcast({ type: 'drop', seed: match.state.drops.at(-1) });
      } else if (action === 'fury') {
        this.broadcast({ type: 'fury', id: p.id, ...match.roster() });
      } else {
        this.broadcast({ type: 'swing', id: p.id, pose: [p.x, p.z, p.yaw, p.pitch, p.weapon], action });
      }
      this.step(now);
      this.saveSoon();
    }
  }

  disconnect(ws, permanent = false) {
    const session = this.sockets.get(ws);
    this.sockets.delete(ws);
    if (!session?.id || !this.match) return;
    const now = Date.now();
    this.match.leave(session.id, now, permanent);
    if (!this.match.active.length) this.emptySince = now;
    this.broadcast({ type: 'roster', ...this.match.roster() });
    this.step(now);
    this.save();
    this.scheduleAlarm();
  }

  webSocketClose(ws, code) {
    this.disconnect(ws, code === 1000);
    if (code !== 1006) ws.close();
  }

  webSocketError(ws) {
    this.disconnect(ws);
  }
}

export class GlobalLeaderboardDO extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.inner = new GlobalLeaderboardCore(ctx, env);
  }

  fetch(request) {
    return this.inner.fetch(request);
  }
}

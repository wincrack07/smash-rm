import { validCode } from './protocol.js';

const SESSION_KEY = 'smash_rm_session';

export function lastSession() {
  try {
    const saved = JSON.parse(sessionStorage.getItem(SESSION_KEY));
    if (saved?.code && validCode(saved.code) && typeof saved.token === 'string') return saved;
  } catch {}
  return null;
}

export function createConnection({ onMessage, onStatus, onLatency, onError }) {
  let session = null;
  let clockOffset = 0;
  let attempts = 0;

  function send(type, fields = {}) {
    if (!session?.ready || session.ws.readyState !== WebSocket.OPEN) return false;
    session.ws.send(JSON.stringify({ type, ...fields }));
    return true;
  }

  function leave() {
    const prev = session;
    if (!prev) return;
    send('leave');
    session = null;
    prev.controller.abort();
    clearTimeout(prev.timer);
    clearInterval(prev.heartbeat);
    prev.ws?.close();
    try { sessionStorage.removeItem(SESSION_KEY); } catch {}
  }

  function fail(reason) {
    leave();
    onError(reason);
  }

  function connect(s) {
    const url = new URL('/api/rooms/' + s.code, location.origin);
    url.protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = s.ws = new WebSocket(url);
    const current = () => s === session && s.ws === ws;
    s.timer = setTimeout(() => ws.close(), 9500);
    ws.onopen = () => {
      if (current()) ws.send(JSON.stringify({ type: 'hello', name: s.name, token: s.token, operator: s.operator }));
    };
    ws.onmessage = ({ data }) => {
      if (!current()) return;
      const msg = JSON.parse(data);
      if (msg.type === 'error') return fail(msg.reason);
      if (msg.type === 'welcome') {
        clearTimeout(s.timer);
        s.token = msg.token;
        s.ready = true;
        attempts = 0;
        clockOffset = msg.state.now - Date.now();
        s.lastPong = Date.now();
        try { sessionStorage.setItem(SESSION_KEY, JSON.stringify({ code: s.code, name: s.name, token: s.token, operator: s.operator })); } catch {}
        onStatus('');
        send('ping', { sent: Date.now() });
        s.heartbeat = setInterval(() => {
          if (Date.now() - s.lastPong > 45000) ws.close(4001);
          else send('ping', { sent: Date.now() });
        }, 15000);
      } else if (msg.type === 'pong') {
        const received = Date.now();
        s.lastPong = received;
        const latency = received - msg.sent;
        if (latency >= 0 && latency < 1500) {
          clockOffset = msg.now - (received + msg.sent) / 2;
          onLatency(latency);
        }
        return;
      }
      onMessage(msg);
    };
    ws.onclose = ({ code, reason }) => {
      if (!current()) return;
      clearTimeout(s.timer);
      clearInterval(s.heartbeat);
      s.ready = false;
      if (code === 4000) return fail(reason);
      if (!s.token || ++attempts > 9) return fail('unavailable');
      onStatus('reconnecting');
      const delay = Math.min(5000, 450 * 2 ** (attempts - 1)) + Math.random() * 350;
      s.timer = setTimeout(() => connect(s), delay);
    };
  }

  async function open({ code, name, token, operator, settings }) {
    leave();
    if (!['https:', 'http:'].includes(location.protocol)) return onError('offline');
    attempts = 0;
    const s = session = { code, name, token, operator, ready: false, controller: new AbortController() };
    onStatus(token ? 'reconnecting' : 'connecting');
    try {
      if (!code) {
        s.timer = setTimeout(() => s.controller.abort(), 10000);
        const response = await fetch('/api/rooms', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(settings), signal: s.controller.signal,
        });
        if (!response.ok) throw new Error('create');
        s.code = (await response.json()).code;
        clearTimeout(s.timer);
        if (!validCode(s.code)) throw new Error('code');
      }
      if (s === session) connect(s);
    } catch {
      if (s === session) fail('unavailable');
    }
  }

  window.addEventListener('pagehide', () => {
    if (session?.ws?.readyState === WebSocket.OPEN) session.ws.close(4001);
  });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && session?.ready) send('ping', { sent: Date.now() });
  });

  return {
    open, send, leave,
    get ready() { return session?.ready === true; },
    now: () => Date.now() + clockOffset,
  };
}

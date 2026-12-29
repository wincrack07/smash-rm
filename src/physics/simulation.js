import { Box3, Vector3 } from 'three';
import { ROOM_W, ROOM_D } from '../rooms/dimensions.js';

const UP = new Vector3(0, 1, 0);
const SHOCK = new Vector3(0, 0.4, -1).normalize();

// One set of collision, weapon and damage rules for solo games and the room server.
// Network clients only render the results. Prop IDs are stable within a round.
export function createSimulation(events = {}) {
  const props = [];
  const projectiles = [];
  let nextBall = 1;

  function addProps(bodies) {
    for (const p of bodies) {
      p.id = props.length + 1;
      if (!p.initialPosition) {
        Object.defineProperty(p, 'initialPosition', {
          value: p.position.clone(), writable: true, configurable: true, enumerable: false,
        });
      }
      if (!p.initialRotation) {
        Object.defineProperty(p, 'initialRotation', {
          value: p.rotation.clone(), writable: true, configurable: true, enumerable: false,
        });
      }
      props.push(p);
      events.add?.(p);
    }
  }

  function restoreProp(propId) {
    const p = props.find((item) => item.id === propId);
    if (!p) return null;
    p.destroyed = false;
    p.hp = p.maxHp;
    p.hissing = false;
    p.hissTimer = 0;
    p.heldBy = null;
    p.grounded = true;
    p.thrown = false;
    p.vel.set(0, 0, 0);
    p.angVel.set(0, 0, 0);
    if (p.initialPosition) p.position.copy(p.initialPosition);
    if (p.initialRotation) p.rotation.copy(p.initialRotation);
    if (events.restore) events.restore(p);
    else events.add?.(p);
    return p;
  }

  function loadProps(bodies) {
    for (const p of props) events.remove?.(p);
    props.length = projectiles.length = 0;
    nextBall = 1;
    addProps(bodies);
  }

  function getStats() {
    let totalValue = 0, destroyedValue = 0, destroyedCount = 0;
    for (const p of props) {
      totalValue += p.value;
      if (p.destroyed) {
        destroyedValue += p.value;
        destroyedCount++;
      }
    }
    return {
      totalValue, destroyedValue, totalCount: props.length, destroyedCount,
      remainingCount: props.length - destroyedCount,
      percent: totalValue ? 100 * destroyedValue / totalValue : 0,
    };
  }

  function getPropCenter(p, out = new Vector3()) {
    out.copy(p.position);
    if (!p.hanging && !p.wallMounted) out.y += p.halfExtents.y;
    return out;
  }

  function releaseSupportedBy(support) {
    for (const p of props) {
      if (p.destroyed || p.supportedBy !== support.id) continue;
      p.supportedBy = null;
      p.grounded = false;
      p.owner = support.owner;
      p.vel.y = Math.max(p.vel.y, 0.35);
      p.angVel.set((Math.random() - 0.5) * 4.5, (Math.random() - 0.5) * 3, (Math.random() - 0.5) * 4.5);
    }
  }

  function damageProp(p, damage, point, direction, opts = {}) {
    if (p.destroyed || p.heldBy) return false;
    const owner = opts.owner ?? p.owner;
    if (opts.canDamage && !opts.canDamage(p)) return false;
    if (events.canDamage && !events.canDamage(p, owner)) return false;
    p.owner = owner;
    let finalDamage = damage;
    if (p.armored && !p.armorBroken) {
      if (opts.isCrit || opts.weaponId === 'sledge' || opts.armorBreakNoCharge || opts.detonate) {
        p.armorBroken = true;
        finalDamage = damage * (opts.armorDamageMult ?? 1);
      } else {
        finalDamage = Math.max(1, Math.round(damage * (p.armorResistance ?? 0.25)));
      }
    }
    const dir = direction.clone().normalize();
    p.hp = Math.max(0, p.hp - finalDamage);
    if (!p.hanging && !p.wallMounted && p.mass < 30 && !opts.floor) {
      const kick = Math.min(7.5, finalDamage / Math.max(6, p.mass) * 2.4);
      p.vel.addScaledVector(dir, kick);
      p.vel.y = Math.max(p.vel.y, 1.35 + Math.random() * 1.1);
      p.angVel.set((Math.random() - 0.5) * 6, (Math.random() - 0.5) * 6, (Math.random() - 0.5) * 6);
      p.grounded = false;
      p.supportedBy = null;
      if (p.supportTopY) releaseSupportedBy(p);
    } else if (p.hanging) {
      p.angVel.x += dir.z * 5.2;
      p.angVel.z -= dir.x * 5.2;
    }
    // A direct hit plus the melee sweep must only light the fuse once.
    if (p.explosive && !opts.detonate) {
      if (!p.hissing) {
        p.hissing = true;
        p.hissTimer = p.hp > 0 ? 0.55 : 0.45;
        events.hiss?.(p, point);
      }
      p.hp = Math.max(1, p.hp);
    }
    if (!p.hp) {
      p.destroyed = true;
      p.hissing = false;
      events.remove?.(p);
      if (p.supportTopY) releaseSupportedBy(p);
    }
    events.hit?.(p, point, dir, Boolean(opts.isChain), Boolean(opts.isCrit));
    return p.destroyed;
  }

  function explode(source) {
    const origin = getPropCenter(source);
    damageProp(source, source.hp, origin, UP, { detonate: true, isCrit: true });
    events.explosion?.(origin, source.owner);
    const center = new Vector3();
    for (const p of props) {
      if (p.destroyed || p.heldBy) continue;
      if (events.canDamage && !events.canDamage(p, source.owner)) continue;
      getPropCenter(p, center);
      const dist = center.distanceTo(origin);
      if (dist <= 4.2 && dist > 0.01) {
        const dir = center.clone().sub(origin).normalize();
        dir.y += 0.45;
        damageProp(p, 115 * (1 - dist / 4.2) + 28, center, dir, {
          owner: source.owner, isChain: true, isCrit: true,
        });
      }
    }
  }

  const box = new Box3(), point = new Vector3(), center = new Vector3(), size = new Vector3();
  function raycastProps(ray, maxDist = 4.6) {
    let best = null;
    for (const p of props) {
      if (p.destroyed || p.heldBy) continue;
      getPropCenter(p, center);
      size.copy(p.halfExtents).addScalar(0.12).multiplyScalar(2);
      box.setFromCenterAndSize(center, size);
      if (ray.intersectBox(box, point)) {
        const dist = ray.origin.distanceTo(point);
        if (dist <= maxDist && (!best || dist < best.dist)) {
          best = { prop: p, point: point.clone(), dist };
        }
      }
    }
    return best;
  }

  function strike(ray, origin, spec, charge, fury, owner = 'local', strikeOpts = {}) {
    const crit = charge >= 0.62;
    const mult = fury ? 2 : 1;
    const reach = spec.reach + (strikeOpts.reachBonus ?? 0);
    const base = spec.damage * (1 + charge * (spec.chargeMult - 1)) * mult;
    const direct = raycastProps(ray, reach + 1.15);
    const dmgOpts = {
      owner,
      weaponId: spec.id,
      canDamage: strikeOpts.canDamage,
      armorBreakNoCharge: strikeOpts.armorBreakNoCharge,
      armorDamageMult: strikeOpts.armorDamageMult,
    };
    const directAllowed = Boolean(direct) &&
      (!strikeOpts.canDamage || strikeOpts.canDamage(direct.prop)) &&
      (!events.canDamage || events.canDamage(direct.prop, owner));
    let hit = directAllowed, killed = false;
    if (directAllowed) {
      const bonus = direct.prop.material === 'glass' ? spec.glassBonus : 1;
      killed = damageProp(direct.prop, base * bonus, direct.point, ray.direction, {
        ...dmgOpts, isCrit: crit || bonus > 1.5,
      });
    }
    const offset = new Vector3();
    function sweep(from, dir, maxReach, arc, dmg, chain) {
      for (const p of props) {
        if (p.destroyed || p.heldBy) continue;
        if (strikeOpts.canDamage && !strikeOpts.canDamage(p)) continue;
        if (events.canDamage && !events.canDamage(p, owner)) continue;
        getPropCenter(p, center);
        offset.subVectors(center, from);
        const dist = offset.length();
        if (dist > maxReach + Math.max(p.halfExtents.x, p.halfExtents.z) * 0.75) continue;
        if (dist < 1.15 || offset.normalize().dot(dir) >= arc) {
          hit = true;
          if (damageProp(p, dmg, center, dir, { ...dmgOpts, isCrit: crit, isChain: chain })) killed = true;
        }
      }
    }
    sweep(origin, ray.direction, reach, spec.arcDot, base * 0.85, directAllowed);
    if (spec.shockwave && directAllowed) sweep(direct.point, SHOCK, spec.shockwave, -1, 32 * mult, true);
    return { hit, killed };
  }

  function getHeldProp(owner = 'local') {
    return props.find((p) => p.heldBy === owner);
  }

  function release(owner) {
    const p = getHeldProp(owner);
    if (p) {
      p.heldBy = null;
      p.grounded = false;
      p.vel.set(0, 0, 0);
    }
    return p;
  }

  function pickupOrThrow(ray, playerPos, dir, owner = 'local') {
    const held = release(owner);
    if (held) {
      held.vel.copy(dir).multiplyScalar(15.5);
      held.vel.y += 2.6;
      held.angVel.set(7, 9, 5);
      held.thrown = true;
      return 'throw';
    }
    const target = ray && raycastProps(ray, 4.2)?.prop;
    if (target?.liftable && !target.hissing) {
      target.heldBy = target.owner = owner;
      if (target.supportTopY) releaseSupportedBy(target);
      target.supportedBy = null;
      target.grounded = target.thrown = false;
      return 'pickup';
    }
    const position = playerPos.clone().addScaledVector(dir, 0.72);
    position.y -= 0.08;
    const vel = dir.clone().multiplyScalar(17.8);
    vel.y += 2.2;
    nextBall = Math.max(nextBall, (projectiles.at(-1)?.id ?? 0) + 1);
    projectiles.push({ id: nextBall++, position, vel, owner, life: 0 });
    return 'ball';
  }

  function moveHeld(owner, anchor, dt) {
    const p = getHeldProp(owner);
    if (p) {
      p.position.lerp(anchor, Math.min(1, dt * 16));
      p.rotation.y += dt * 0.8;
    }
  }

  const hw = ROOM_W / 2 - 0.3, hd = ROOM_D / 2 - 0.3;
  const otherCenter = new Vector3();
  function update(dt, elapsed) {
    for (const p of props) {
      if (p.destroyed || p.heldBy) continue;
      if (p.hissing) {
        p.hissTimer -= dt;
        p.rotation.y += dt * 26;
        p.position.x += Math.sin(elapsed * 85) * 0.015;
        if (p.hissTimer <= 0) {
          explode(p);
          continue;
        }
      }
      if (p.hanging) {
        for (const axis of ['x', 'z']) {
          p.rotation[axis] += p.angVel[axis] * dt;
          p.angVel[axis] += (-p.rotation[axis] * 16 - p.angVel[axis] * 2.2) * dt;
          if (Math.abs(p.rotation[axis]) + Math.abs(p.angVel[axis]) < 0.002) {
            p.rotation[axis] = p.angVel[axis] = 0;
          }
        }
        continue;
      }
      if (p.wallMounted || p.grounded) continue;
      p.vel.y -= 16.5 * dt;
      p.position.addScaledVector(p.vel, dt);
      p.rotation.x += p.angVel.x * dt;
      p.rotation.y += p.angVel.y * dt;
      p.rotation.z += p.angVel.z * dt;
      if (Math.abs(p.position.x) > hw) { p.position.x = Math.sign(p.position.x) * hw; p.vel.x *= -0.45; }
      if (Math.abs(p.position.z) > hd) { p.position.z = Math.sign(p.position.z) * hd; p.vel.z *= -0.45; }

      if (p.thrown && p.vel.length() > 3.5) {
        getPropCenter(p, center);
        if (events.collidePlayer?.(center, p.vel, p.owner, true)) {
          p.thrown = false;
          damageProp(p, 55, center, p.vel.clone().negate());
          continue;
        }
        for (const other of props) {
          if (other === p || other.destroyed || other.heldBy) continue;
          getPropCenter(other, otherCenter);
          if (center.distanceTo(otherCenter) < Math.max(p.halfExtents.x, other.halfExtents.x) + 0.35) {
            const dir = p.vel.clone().normalize();
            damageProp(other, 42, otherCenter, dir, { owner: p.owner, isChain: true });
            damageProp(p, 55, center, dir.negate());
            p.thrown = false;
            break;
          }
        }
      }
      if (!p.destroyed && p.position.y <= 0) {
        p.position.y = 0;
        const speed = Math.abs(p.vel.y);
        if (speed > 3.2) {
          const fallDamage = speed * (p.material === 'glass' || p.material === 'ceramic' ? 9.5 : 4.2);
          damageProp(p, fallDamage, getPropCenter(p, center), UP, { floor: true, isChain: true });
        }
        if (speed > 2.2) {
          p.vel.y *= -0.25;
          p.vel.x *= 0.6;
          p.vel.z *= 0.6;
        } else {
          p.vel.set(0, 0, 0);
          p.angVel.set(0, 0, 0);
          p.grounded = true;
          p.thrown = false;
          p.rotation.x *= 0.1;
          p.rotation.z *= 0.1;
        }
      }
    }

    for (let i = projectiles.length - 1; i >= 0; i--) {
      const pr = projectiles[i];
      pr.life += dt;
      pr.vel.y -= 16.5 * dt;
      pr.position.addScaledVector(pr.vel, dt);
      if (events.collidePlayer?.(pr.position, pr.vel, pr.owner, false)) {
        projectiles.splice(i, 1);
        continue;
      }
      for (const p of props) {
        if (p.destroyed || p.heldBy) continue;
        const radius = Math.max(p.halfExtents.x, p.halfExtents.y, p.halfExtents.z) * 0.85 + 0.23;
        if (pr.position.distanceTo(getPropCenter(p, center)) <= radius) {
          damageProp(p, 58, pr.position, pr.vel, { owner: pr.owner, isCrit: true });
          pr.vel.multiplyScalar(-0.35);
          pr.vel.y = Math.max(pr.vel.y, 2.2);
          break;
        }
      }
      if (pr.position.y <= 0.11) {
        pr.position.y = 0.11;
        pr.vel.y *= -0.45;
        pr.vel.x *= 0.78;
        pr.vel.z *= 0.78;
      }
      if (Math.abs(pr.position.x) > hw) { pr.position.x = Math.sign(pr.position.x) * hw; pr.vel.x *= -0.65; }
      if (Math.abs(pr.position.z) > hd) { pr.position.z = Math.sign(pr.position.z) * hd; pr.vel.z *= -0.65; }
      if (pr.life > 4.5) projectiles.splice(i, 1);
    }
  }

  function moving() {
    return projectiles.length > 0 || props.some((p) => !p.destroyed && !p.heldBy && (
      p.hissing || (p.hanging ? p.angVel.lengthSq() > 0 || p.rotation.x || p.rotation.z : !p.wallMounted && !p.grounded)
    ));
  }

  return {
    props, projectiles, loadProps, addProps, restoreProp, getStats, getPropCenter, raycastProps, strike,
    pickupOrThrow, getHeldProp, release, moveHeld, update, moving,
  };
}

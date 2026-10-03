/**
 * Multiplayer side of the objective modes (core/Modes.js runs the rules on the host; a client mirrors them:
 * Modes.onNetMatchStart).
 *
 * King of the Hill: snapshot section 3 carries the hill state with every snapshot (latest wins: live / next zone index,
 * phase, seconds left, owner, contested, hold progress, preview, presence per team); clients feed it to
 * Modes.koth.applyNet, which drives the same zone visuals and HUD widget / markers as on the host. The hill:* events
 * become messages, so the announcements and stingers play everywhere. Zones are sent by index: every machine resolves
 * the same zone list from the same map.
 *
 * Escalation: esc:tier / esc:kill / esc:final become messages. They set the fighter's tier and kills on it on every
 * machine (the snapshot entity records leave a client's own fighter out, so its ladder HUD needs them) and re-emit
 * the events for the HUD.
 *
 * @param {import('./NetSession.js').NetSession} net
 */
import { register } from './NetEvents.js';

const HILL_SECTION = 3;
const PHASES = ['countdown', 'live', 'relocating'];
const LEFT_MAX_DS = 0xffff;

export function install(net) {
  net.registerSection(HILL_SECTION, {
    // empty in any other mode (the section header costs 3 bytes)
    encode(w, ctx) {
      const modes = ctx.game.modes;
      const s = modes && modes.isKoth ? modes.koth.s : null;
      if (!s) return;
      w.u8(s.index & 255).u8(Math.max(0, PHASES.indexOf(s.phase)));
      w.u16(Math.max(0, Math.min(LEFT_MAX_DS, Math.round((s.left || 0) * 10))));
      w.u8(s.owner & 255).u8((s.contested ? 1 : 0) | (s.previewed ? 2 : 0));
      w.u8(Math.round(Math.max(0, Math.min(1, s.progress || 0)) * 255));
      w.u8(Math.min(255, s.presence[1] | 0)).u8(Math.min(255, s.presence[2] | 0));
    },
    decode(r, ctx, len) {
      if (!len) return;
      const index = r.u8(), phase = PHASES[r.u8()] || 'countdown', left = r.u16() / 10;
      const owner = r.u8(), flags = r.u8(), progress = r.u8() / 255, p1 = r.u8(), p2 = r.u8();
      const modes = ctx.game.modes;
      if (r.overflow || !modes || !modes.isKoth) return;
      const age = Math.max(0, (net.clock.hostNowMs() - ctx.tHost) / 1000);
      modes.koth.applyNet({ index, phase, left, owner, contested: !!(flags & 1), previewed: !!(flags & 2), progress, presence: [p1, p2] }, age);
    },
  });
}

// ---------------------------------------------------------------------------------------------- King of the Hill

/** Host: a zone object -> its index in the hill's zone list (-1 = none). */
function zoneIndex(host, z) {
  const s = host.game.modes && host.game.modes.koth.s;
  return s && z ? s.zones.indexOf(z) : -1;
}

/** Client: a zone index -> the mirrored zone (null = none). */
function zoneAt(client, i) {
  const s = client.game.match && client.game.match.koth;
  return s && i >= 0 ? s.zones[i] || null : null;
}

register('hill:move', {
  kind: 'hmv',
  toWire: (p, host) => ({ k: 'hmv', i: zoneIndex(host, p.zone) }),
  apply(msg, client) {
    const zone = zoneAt(client, msg.i | 0);
    return zone ? { zone, index: msg.i | 0 } : null;
  },
});

register('hill:relocate', {
  kind: 'hrl',
  toWire: (p, host) => ({ k: 'hrl', i: zoneIndex(host, p.next) }),
  apply(msg, client) {
    const next = zoneAt(client, msg.i | 0);
    return next ? { next } : null;
  },
});

register('hill:preview', {
  kind: 'hpv',
  toWire: (p, host) => ({ k: 'hpv', i: zoneIndex(host, p.next) }),
  apply(msg, client) {
    const next = zoneAt(client, msg.i | 0);
    return next ? { next } : null;
  },
});

register('hill:capture', {
  kind: 'hcp',
  toWire: (p, host) => ({ k: 'hcp', t: p.team | 0, pv: p.prev | 0, i: zoneIndex(host, p.zone) }),
  apply: (msg, client) => ({ team: msg.t | 0, prev: msg.pv | 0, zone: zoneAt(client, msg.i | 0) }),
});

register('hill:contested', {
  kind: 'hct',
  toWire: (p, host) => ({ k: 'hct', i: zoneIndex(host, p.zone) }),
  apply: (msg, client) => ({ zone: zoneAt(client, msg.i | 0) }),
});

register('hill:neutral', {
  kind: 'hnt',
  toWire: p => ({ k: 'hnt', pv: p.prev | 0 }),
  apply: msg => ({ prev: msg.pv | 0 }),
});

register('hill:score', {
  kind: 'hsc',
  toWire: p => ({ k: 'hsc', t: p.team | 0, tot: p.total | 0, n: p.n | 0, r: p.reason === 'kill' ? 'kill' : 'hold' }),
  apply(msg, client) {
    const m = client.game.match, at = Number(msg.at) || 0;
    // the snapshot header re-syncs team scores; this makes the HUD show the point with the stinger
    if (m && (msg.t === 1 || msg.t === 2) && at >= client.scoreAt) {
      m.teamScores[msg.t] = msg.tot | 0;
      client.scoreAt = at;
    }
    return { team: msg.t | 0, total: msg.tot | 0, n: msg.n | 0, reason: msg.r === 'kill' ? 'kill' : 'hold' };
  },
});

// ---------------------------------------------------------------------------------------------- Escalation

register('esc:tier', {
  kind: 'esc',
  required: ['e'],
  toWire: p => (p.entity ? { k: 'esc', e: p.entity.id, t: p.tier | 0, d: p.delta | 0, w: p.weapon || '', c: p.cause || '' } : null),
  apply(msg, client) {
    const entity = client.game.getEntityById(msg.e | 0);
    entity.tier = msg.t | 0;
    entity.tierKills = 0;
    return { entity, tier: entity.tier, delta: msg.d | 0, weapon: String(msg.w || ''), cause: String(msg.c || '') };
  },
});

register('esc:kill', {
  kind: 'esck',
  required: ['e'],
  toWire: p => (p.entity ? { k: 'esck', e: p.entity.id, t: p.tier | 0, n: p.kills | 0, nd: p.need | 0, w: p.weapon || '', c: p.cause || '' } : null),
  apply(msg, client) {
    const entity = client.game.getEntityById(msg.e | 0);
    entity.tier = msg.t | 0;
    entity.tierKills = msg.n | 0;
    return { entity, tier: entity.tier, kills: entity.tierKills, need: msg.nd | 0, weapon: String(msg.w || ''), cause: String(msg.c || '') };
  },
});

register('esc:final', {
  kind: 'escf',
  required: ['e'],
  toWire: p => (p.entity ? { k: 'escf', e: p.entity.id } : null),
  apply: (msg, client) => ({ entity: client.game.getEntityById(msg.e | 0) }),
});

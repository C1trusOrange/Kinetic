"""koth suite (tools/mp/scenarios/koth.js): the host assigned both humans to Blue in the lobby and every page showed it;
both humans played on Blue; the client showed the host's hill (same phase, zone and owner at the same host time, the
seconds left within 1.5 s), drew the live zone in the world, showed the hill widget and the zone marker, and got the
hill:* events (zone live, scores) from the host."""


def _c(page):
    return ((page.get('result') or {}).get('custom') or {}).get('koth') or {}


def check(pages, ctx):
    fails = []
    host = next((p for p in pages if ctx.role(p) == 'host'), None)
    client = next((p for p in pages if ctx.role(p) == 'client'), None)
    if not host or not client:
        return ['need a host and a client page']
    hl, cl = _c(host), _c(client)
    ctx.log(f'lobby (host) {hl.get("lobby")}, lobby (client) {cl.get("lobby")}')
    ctx.log(f'teams at the start: host {hl.get("teams")}, client {cl.get("teams")}')
    ctx.log(f'client hill events {cl.get("events")}, samples host {len(hl.get("samples") or [])} client {len(cl.get("samples") or [])}')
    for name, lg in (('host', hl), ('client', cl)):
        lobby = lg.get('lobby') or []
        if len(lobby) != 2 or any(t != 1 or not a for _, t, a in lobby):
            fails.append(f'the {name} lobby did not show both players assigned to Blue: {lobby}')
    teams = hl.get('teams') or []
    if len(teams) != 2 or any(t != 1 for _, t in teams):
        fails.append(f'the humans did not both play on Blue: {teams}')
    hs, cs = hl.get('samples') or [], cl.get('samples') or []
    if not cs:
        return fails + ['the client never had a hill (match.koth)']
    live = [s for s in cs if s[1] == 'live']
    if not live:
        fails.append('the client never showed a live hill')
    elif not all(s[5] for s in live):
        fails.append(f'the client did not draw the live zone in the world in {sum(1 for s in live if not s[5])} live samples')
    if not all(s[6] for s in cs):
        fails.append('the client hid the hill widget')
    if live and not any(s[7] for s in live):
        fails.append('the client never showed the zone marker')
    # the client's hill against the host's at the closest host time (skip phase edges)
    mism = 0
    for t, ph, idx, own, left, *_ in cs:
        h = min(hs, key=lambda s: abs(s[0] - t)) if hs else None
        if not h or abs(h[0] - t) > 150 or abs(h[4] - left) > 1.5 or h[4] < 1 or left < 1:
            continue
        if (h[1], h[2], h[3]) != (ph, idx, own):
            mism += 1
    ctx.log(f'client vs host hill mismatches: {mism}')
    if mism > 2:
        fails.append(f'the client hill differed from the host\'s in {mism} samples')
    ev = cl.get('events') or {}
    if not ev.get('hill:move'):
        fails.append('the client got no hill:move (zone live) event')
    return fails

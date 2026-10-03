"""escalation suite (tools/mp/scenarios/escalation.js): the host staged kills by the client's fighter; with two kills
per weapon the client climbed one tier per two kills. The client got an esc:kill (1 of 2) and then an esc:tier for
itself for every pair, ended on the same tier / kills as the host's view of it, its ladder HUD showed that tier with
the right number of kill pips, and it held the weapon of its tier."""


def _c(page):
    return ((page.get('result') or {}).get('custom') or {}).get('esc') or {}


def check(pages, ctx):
    fails = []
    host = next((p for p in pages if ctx.role(p) == 'host'), None)
    client = next((p for p in pages if ctx.role(p) == 'client'), None)
    if not host or not client:
        return ['need a host and a client page']
    hl, cl = _c(host), _c(client)
    staged = hl.get('staged') or 0
    ev = cl.get('events') or []
    ctx.log(f'staged kills {staged}, host view of the client {hl.get("hostView")}, client own {cl.get("own")}, '
            f'client HUD (chip, pips) {cl.get("hud")}, client weapon {cl.get("weapon")}')
    ctx.log(f'client events {ev}')
    if staged < 4:
        return [f'only {staged} kills staged (need >= 4 for two promotions)']
    want = [staged // 2, staged % 2]
    if hl.get('hostView') != want:
        fails.append(f'the host has the client on {hl.get("hostView")}, want {want} after {staged} kills')
    if cl.get('own') != want:
        fails.append(f'the client is on {cl.get("own")} (tier, kills), want {want}')
    kills = [e for e in ev if e[0] == 'kill']
    tiers = [e for e in ev if e[0] == 'tier']
    if len(tiers) != staged // 2 or len(kills) != staged - staged // 2:
        fails.append(f'{len(kills)} esc:kill and {len(tiers)} esc:tier events, want {staged - staged // 2} and {staged // 2}')
    # strictly alternating: kill 1/2 on tier n, then up to n + 1
    for i, e in enumerate(ev):
        n = i // 2
        exp = ['kill', n, 1, 2] if i % 2 == 0 else ['tier', n + 1, 1]
        if e != exp:
            fails.append(f'event #{i} {e}, want {exp}')
            break
    hud = cl.get('hud')
    if hud != want:
        fails.append(f'the client ladder HUD shows tier chip / kill pips {hud}, want {want}')
    ladder = cl.get('ladder') or []
    if ladder and want[0] < len(ladder) and cl.get('weapon') not in (ladder[want[0]], 'pistol'):
        fails.append(f'the client holds {cl.get("weapon")}, its tier weapon is {ladder[want[0]]}')
    return fails

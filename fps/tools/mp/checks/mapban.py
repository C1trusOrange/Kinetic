"""mapban suite (tools/mp/scenarios/mapban.js): the host called the first vote off and everyone went back to the
lobby; in the second vote every page saw the same pool (the six arenas, no training map), the host and C1 banned
Foundry, C2 banned Ruins and switched to Skyline; the vote closed early because everyone had voted; Foundry and
Skyline are out, Ruins is not; every page got the same result and started its match on the drawn map."""


def _log(page):
    return ((page.get('result') or {}).get('custom') or {}).get('mapban') or {}


def check(pages, ctx):
    fails = []
    if len(pages) != 3:
        return [f'need 3 pages, got {len(pages)}']
    logs = [_log(p) for p in pages]
    for i, lg in enumerate(logs):
        ctx.log(f'p{i} ({ctx.role(pages[i])}): votes seen={lg.get("votes")} bans={lg.get("bans")} result={lg.get("result")} '
                f'closed after {lg.get("closedAfter")} ms, match map {lg.get("matchMap")}, phases {lg.get("phases")}')
    for i, lg in enumerate(logs):
        ph = [p for p in (lg.get('phases') or []) if p != 'connecting']
        want = ['lobby', 'vote', 'lobby', 'vote', 'loading', 'playing']
        if ph[:len(want)] != want:
            fails.append(f'p{i} phases {ph}: want {want} (vote called off, back to the lobby, second vote, match)')
    if not all(lg.get('pool') for lg in logs):
        return fails + ['a page never saw the second vote']
    pool = logs[0].get('pool') or []
    if 'sandbox' in pool or len(pool) != 6:
        fails.append(f'unexpected pool {pool}')
    if any((lg.get('pool') or []) != pool for lg in logs):
        fails.append('the pages saw different pools')
    results = [lg.get('result') for lg in logs]
    if not all(results):
        return fails + ['a page never saw the result']
    if any(r != results[0] for r in results):
        fails.append(f'the pages saw different results: {results}')
    res = results[0]
    if res.get('banned') != ['foundry', 'skyline']:
        fails.append(f'banned {res.get("banned")}, want foundry (2 bans) then skyline (1)')
    tally = res.get('tally') or {}
    if tally.get('foundry') != 2 or tally.get('skyline') != 1 or tally.get('ruins') != 0:
        fails.append(f'tally {tally}: want foundry 2, skyline 1, ruins 0 (the changed ban)')
    if res.get('map') in (res.get('banned') or []) or res.get('map') not in pool:
        fails.append(f'drawn map {res.get("map")} is banned or not in the pool')
    host = next((lg for p, lg in zip(pages, logs) if ctx.role(p) == 'host'), logs[0])
    if (host.get('closedAfter') or 1e9) > 12000:
        fails.append(f'the vote did not close early (after {host.get("closedAfter")} ms; everyone had voted)')
    for i, lg in enumerate(logs):
        if lg.get('matchMap') != res.get('map'):
            fails.append(f'p{i} started its match on {lg.get("matchMap")}, the vote drew {res.get("map")}')
    return fails

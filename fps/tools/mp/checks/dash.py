"""dash suite: dash, slam, siphon, parry and the bots' moves with a host and a client (tools/mp/scenarios/dash.js).

The tracks are compared exactly like the move suite's, with wider limits (a dash is 27 m/s, a slam 44 m/s); then the
moves must have happened and the host-credited siphon must have reached the client's own health.
"""
import importlib.util
import os

_spec = importlib.util.spec_from_file_location('mp_checks_move', os.path.join(os.path.dirname(__file__), 'move.py'))
move = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(move)
move.LIMITS = {'host': (0.35, 1.6), 'client': (0.35, 1.6)}


def check(pages, ctx):
    fails = move.check(pages, ctx)
    for p in pages:
        c = (p.get('result') or {}).get('custom') or {}
        if ctx.role(p) == 'host':
            ctx.log(f'siphon: client health 40 -> {c.get("after")} on the host')
            if not c.get('after') or abs(c['after'] - 60) > 0.5:
                fails.append(f'siphon on the host: client health {c.get("after")}, expected 60')
            ctx.log(f'dash: {c.get("inDash")} shots during it hurt {c.get("hurtInDash")}, the others {c.get("hurtOutside")}; '
                    f'claims refused {c.get("claims")}')
            if not c.get('inDash') or c.get('hurtInDash') or not c.get('hurtOutside'):
                fails.append('the dash did not protect the client on the host (or nothing else hurt it)')
            if not (c.get('claims') or {}).get('dash'):
                fails.append(f'the claim on the dashing bot was not refused: {c.get("claims")}')
            ctx.log(f'slam: damage {c.get("slamDamage")}, bot health {c.get("botHp")}, thrown up at {c.get("botUp")} m/s')
            if not c.get('slamDamage') or (c.get('botHp') or 100) > 95 or (c.get('botUp') or 0) < 2:
                fails.append('the client\'s slam did not hurt and throw the bot')
            ctx.log(f'parry: {c.get("parryEvents")}, rocket turned {c.get("turned")}, client health 50 -> {c.get("hpParry")}')
            if not c.get('turned') or (c.get('hpParry') or 0) < 85:
                fails.append('the client\'s parry did not turn the rocket and heal it')
        else:
            ctx.log(f'client ({c.get("t")} s): {c.get("dashes")} dashes, {c.get("slams")} slams, own health went {c.get("hp")}')
            if (c.get('dashes') or 0) < 4 or (c.get('slams') or 0) < 1:   # how many fit depends on when it joined
                fails.append(f'client made {c.get("dashes")} dashes and {c.get("slams")} slams')
            seen = c.get('seen') or {}
            ctx.log(f'client saw the bot dash in {seen.get("dash")} frames and on the hook in {seen.get("hook")}; '
                    f'parry events {c.get("parryEvents")}')
            if not seen.get('dash') or not seen.get('hook'):
                fails.append(f'the bot\'s moves did not reach the client: {seen}')
            if True not in (c.get('parryEvents') or []):
                fails.append('the client never heard of its own parry')
            if 60 not in (c.get('hp') or []):
                fails.append(f'client never showed the 60 health the siphon left it with: {c.get("hp")}')
    return fails

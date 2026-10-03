"""weapons2 suite (tools/mp/scenarios/weapons2.js): the client's Kestrel arrows run on the host and hit the host player
(full draw headshots one-shot: 170); the client's Tempest claims land at every ramp stage up to the top tick (7.5,
the host's claim cap must allow it); P-9 Hornet bursts and Thresher pellets land; the client's Ion Blade lunge (100) and
swings land through claims with knockback; the host's arrows hit the client; arrows are replicated / predicted on the
client; no action was refused."""


def _c(page):
    return (page.get('result') or {}).get('custom') or {}


def check(pages, ctx):
    fails = []
    host = next((p for p in pages if ctx.role(p) == 'host'), None)
    client = next((p for p in pages if ctx.role(p) == 'client'), None)
    if not host or not client:
        return ['need a host and a client page']
    ha = (ctx.net(host).get('custom') or {}).get('ars') or {}
    ca = (ctx.net(client).get('custom') or {}).get('ars') or {}
    hl, cl = _c(host).get('weapons2') or {}, _c(client).get('weapons2') or {}
    ctx.log(f'client sent {ca.get("sent")}, refused {ca.get("refused")}, replicated max {ca.get("replicatedMax")}, '
            f'predicted max {ca.get("predictedMax")}')
    ctx.log(f'host executed {ha.get("exec")}, rejected {ha.get("rejected")}')
    ctx.log(f'host took {hl.get("taken")} (max tick {hl.get("maxTick")}), deaths {hl.get("deaths")}')
    ctx.log(f'client took {cl.get("taken")} (max tick {cl.get("maxTick")}), deaths {cl.get("deaths")}')
    sent, ex = ca.get('sent') or {}, ha.get('exec') or {}
    if not sent.get('arrow'):
        fails.append('the client sent no arrow')
    elif ex.get('arrow', 0) < sent['arrow']:
        fails.append(f'the host executed {ex.get("arrow", 0)} of {sent["arrow"]} arrows')
    if ha.get('rejected'):
        fails.append(f'actions rejected: {ha["rejected"]}')
    taken, top = hl.get('taken') or {}, hl.get('maxTick') or {}
    if not taken.get('bow'):
        fails.append("the host player took no damage from the client's arrows")
    if not taken.get('arc'):
        fails.append("the host player took no Tempest damage from the client")
    elif (top.get('arc') or 0) < 7.4:
        fails.append(f'the Tempest never reached its top stage on the host (max tick {top.get("arc")})')
    if not taken.get('glock'):
        fails.append('no P-9 Hornet hit reached the host player')
    if not taken.get('drum'):
        fails.append('no Thresher pellet reached the host player')
    if not (ca.get('predictedMax') or 0):
        fails.append('the client never showed a predicted arrow')
    if not (ca.get('replicatedMax') or 0):
        fails.append("the client never saw the host's arrows")
    if not (cl.get('taken') or {}).get('bow'):
        fails.append("the client took no damage from the host's arrows")
    if not taken.get('sword'):
        fails.append('no Ion Blade hit reached the host player')
    elif (top.get('sword') or 0) < 99:
        fails.append(f'the Ion Blade lunge (100) never landed on the host (max {top.get("sword")})')
    return fails

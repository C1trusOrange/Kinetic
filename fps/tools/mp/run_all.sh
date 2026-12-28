#!/usr/bin/env bash
# Runs every multiplayer suite and checks each one (from fps/; ~10 minutes; exit code = number of failed suites).
# Suites: move dash smoke hostloop session duel latejoin arsenal weapons2 mapban koth escalation menu (menu always uses the
# Node relay).
#   bash tools/mp/run_all.sh                 the Python relay (tools/serve.py, as in the browser version)
#   bash tools/mp/run_all.sh --node-relay    the desktop app's Node relay (desktop/relay.js)
#   bash tools/mp/run_all.sh --node-relay move duel   only these suites
cd "$(dirname "$0")/../.." || exit 99
EXTRA=()
if [ "$1" = "--node-relay" ]; then EXTRA=(--node-relay); shift; fi
ONLY=" $* "
C="autotest=1&quality=low&scenario=tools/mp/scenarios"
fails=0
failed=""
run() {
  local suite=$1; shift
  if [ "$ONLY" != "  " ] && [[ "$ONLY" != *" $suite "* ]]; then return; fi
  mkdir -p "tools/out/mp/$suite"
  python tools/run_mp.py "${EXTRA[@]}" --out "tools/out/mp/$suite/shot" --report --json "tools/out/mp/$suite/report.json" \
    --timeout 200 --size 960x540 --quiet "$@" > "tools/out/mp/$suite/run.log" 2>&1
  if python tools/mp_check.py "tools/out/mp/$suite/report.json" --expect "$suite"; then :; else fails=$((fails + 1)); failed="$failed $suite"; fi
}
run move \
  --page "index.html?$C/move.js&net=host&room={room}&players=3&map=sandbox&bots=2&mode=ffa&duration=30&godall=1" \
  --page "index.html?$C/move.js&net=join&room={room}&name=C1&duration=30" \
  --page "index.html?$C/move.js&net=join&room={room}&name=C2&duration=30"
run dash \
  --page "index.html?$C/dash.js&net=host&room={room}&players=2&map=sandbox&bots=1&mode=ffa&time=5&duration=28" \
  --page "index.html?$C/dash.js&net=join&room={room}&name=C1&duration=28"
run smoke \
  --page "index.html?$C/smoke.js&net=host&room={room}&players=3&map=sandbox&bots=2&mode=ffa&time=0.5&duration=120&godall=1" \
  --page "index.html?$C/smoke.js&net=join&room={room}&name=C1&duration=120" \
  --page "index.html?$C/smoke.js&net=join&room={room}&name=C2&duration=120&stall=1"
run hostloop --hide 0:22:5 \
  --page "index.html?$C/hostloop.js&net=host&room={room}&players=2&map=sandbox&bots=2&mode=ffa&duration=120&godall=1" \
  --page "index.html?$C/hostloop.js&net=join&room={room}&name=C1&duration=120"
run session \
  --page "index.html?$C/session.js&net=host&room={room}&players=3&map=sandbox&bots=2&mode=ffa&duration=120&godall=1" \
  --page "index.html?$C/session.js&net=join&room={room}&name=C1&duration=120" \
  --page "index.html?$C/session.js&net=join&room={room}&name=C2&duration=120&freeze=8" \
  --page "index.html?$C/session.js&net=join&room={room}&name=OLD&duration=120&buildOverride=old"
run duel \
  --page "index.html?$C/duel.js&net=host&room={room}&players=2&map=sandbox&bots=0&mode=ffa&duration=26" \
  --page "index.html?$C/duel.js&net=join&room={room}&name=C1&duration=26"
run latejoin \
  --page "index.html?$C/latejoin.js&net=host&room={room}&players=2&map=sandbox&bots=2&mode=ffa&duration=40" \
  --page "index.html?$C/latejoin.js&net=join&room={room}&name=C1&duration=40" \
  --page "index.html?$C/latejoin.js&net=join&room={room}&name=C2&duration=15&latejoin=22"
run arsenal \
  --page "index.html?$C/arsenal.js&net=host&room={room}&players=2&map=sandbox&bots=0&mode=ffa&duration=27" \
  --page "index.html?$C/arsenal.js&net=join&room={room}&name=C1&duration=27"
run weapons2 \
  --page "index.html?$C/weapons2.js&net=host&room={room}&players=2&map=sandbox&bots=0&mode=ffa&duration=35" \
  --page "index.html?$C/weapons2.js&net=join&room={room}&name=C1&duration=35"
run mapban \
  --page "index.html?$C/mapban.js&net=host&room={room}&players=3&map=sandbox&bots=0&mode=ffa&mapvote=ban&duration=6" \
  --page "index.html?$C/mapban.js&net=join&room={room}&name=C1&duration=6" \
  --page "index.html?$C/mapban.js&net=join&room={room}&name=C2&duration=6"
run koth \
  --page "index.html?$C/koth.js&net=host&room={room}&players=99&map=sandbox&bots=2&mode=koth&duration=22" \
  --page "index.html?$C/koth.js&net=join&room={room}&name=C1&duration=22"
run escalation \
  --page "index.html?$C/escalation.js&net=host&room={room}&players=2&map=sandbox&bots=0&mode=escalation&duration=24" \
  --page "index.html?$C/escalation.js&net=join&room={room}&name=C1&duration=24"
# hosting on an online server through the menus (tools/mp/menu_online.js): always on the Node relay, set up as
# server/install.sh sets one up (host key, rooms unlisted, no LAN info)
MENU_WAIT="window.__GAME__ && (window.__MENU_RUN__ || (window.__MENU_RUN__ = import('/tools/mp/menu_online.js').then(m => m.run())\
.then(r => { window.__MENU__ = r; }, e => { window.__MENU__ = { ok: false, error: String(e) }; }))) && window.__MENU__"
run menu --node-relay --node-relay-env KINETIC_HOST_KEY=menu-key --node-relay-arg=--no-room-list --node-relay-arg=--no-lan-info \
  --wait "$MENU_WAIT" --eval "window.__MENU__" \
  --page "index.html?quality=low&srv={server}&key=menu-key"
echo "[run_all] failed suites: $fails$failed"
exit $fails

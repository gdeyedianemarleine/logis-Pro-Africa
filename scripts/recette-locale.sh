#!/usr/bin/env bash
# Depuis la racine. Dossier neuf demandé pour ne pas mélanger deux versions.
set -euo pipefail
out=${1:?Indiquer un nouveau répertoire pour les preuves}
mkdir "$out"
out=$(cd "$out" && pwd)
mkdir "$out"/{chain,web,applied,special,direct-final}
export CHROMIUM_PATH=${CHROMIUM_PATH:-/usr/bin/chromium}
unset EX_APPLY EX_INSTANT EX_BROWSER EX_AUTO EX_EFFECTS EX_CHAIN EX_CONTROL EX_PROJECT_UI EX_EVIDENCE EX_RESULTS
verify() {
  local mode=$1 group=$2 filter=$3
  shift 3
  echo "$mode $group"
  env EX_RESULTS="$out/$mode" "$@" node scripts/verify-ex.mjs "$group" "$filter" >"$out/$mode/$group.log" 2>&1
}
for group in agency people land sales finance offline; do
  verify chain "$group" '^EX' EX_CONTROL=1 EX_AUTO=1 EX_CHAIN=1
  verify web "$group" '^EX' EX_CONTROL=1 EX_BROWSER=1 EX_INSTANT=1
  case $group in
    agency) codes="026|027|057"; acts="013|014";;
    people) codes=127; acts=138;;
    land) codes=""; acts="179|252";;
    sales) codes="312|314"; acts="";;
    finance) codes="383|388|389|390|395"; acts=373;;
    offline) codes=441; acts="";;
  esac
  if [[ -n "$codes" ]];then verify applied "$group" "^EX($codes)$" EX_BROWSER=1 EX_APPLY=1; fi
  if [[ -n "$acts" ]];then verify special "$group" "^EX($acts)$" EX_BROWSER=1 EX_EFFECTS=1; fi
done
for name in direct-{agency,people,survey,sales,finance,offline,pilot} test-{offline-field-browser,historical-menus};do
  echo "$name"
  node "scripts/$name.cjs" >"$out/direct-final/$name.log" 2>&1
  echo 0 >"$out/direct-final/$name.exit"
done
python3 scripts/recette-directe.py "$out/direct-final"
for name in agency land finance sharing;do
  node "scripts/test-$name-direct-ui.cjs" >"$out/$name-direct-ui.log" 2>&1
done
EX_PROJECT_UI=1 node scripts/direct-people.cjs >"$out/project-direct-ui.log" 2>&1
EX_RESULTS="$out" node scripts/test-land-dashboard.cjs >"$out/dashboard.log" 2>&1
EX_DRAFTS=1 EX_RESULTS="$out" node scripts/test-land-dashboard.cjs >"$out/drafts.log" 2>&1
EX_EVIDENCE="$out/activities.json" node scripts/test-activities-browser.cjs >"$out/activities.log" 2>&1
for name in land-navigation people-editor-browser geo-links activities-roles service-plan-browser dashboard-browser pwa-browser;do
  node "scripts/test-$name.cjs" >"$out/$name.log" 2>&1
done
node scripts/check-criteria.mjs
GEO_BROWSER=1 node --test --test-concurrency=2 *.test.mjs scripts/{activities-api,geo560-api,build_verify_api}.test.mjs >"$out/full.log" 2>&1
python3 scripts/recette-fonciere.py "$out" "$out/matrices"

#!/bin/sh
# Recompile public/rtklib/rtklib.js depuis RTKLIB 2.4.3 b34 (BSD-2-Clause) avec Emscripten 4.0.10.
# Usage : scripts/build-rtklib.sh <dossier RTKLIB v2.4.3-b34> · emcc doit être dans le PATH.
# Source : https://github.com/tomojitakasu/RTKLIB/tree/v2.4.3-b34 · code non modifié.
set -eu
src=$(cd "$1" && pwd); out=$(cd "$(dirname "$0")/.." && pwd)/public/rtklib
set -- "$src/app/consapp/rnx2rtkp/rnx2rtkp.c"
for f in rtkcmn rinex rtkpos postpos solution lambda geoid sbas preceph pntpos ephemeris options ppp ppp_ar rtcm rtcm2 rtcm3 rtcm3e ionex tides; do set -- "$@" "$src/src/$f.c"; done
emcc -O2 -w -I"$src/src" -DENAGLO -DENAQZS -DENAGAL -DENACMP -DNFREQ=3 -o "$out/rtklib.js" "$@" -lm \
  -sSINGLE_FILE=1 -sMODULARIZE=1 -sEXPORT_NAME=createRtklib -sALLOW_MEMORY_GROWTH=1 -sMAXIMUM_MEMORY=1gb -sSTACK_SIZE=4mb \
  -sINVOKE_RUN=0 -sEXIT_RUNTIME=1 -sENVIRONMENT=web,worker,node -sEXPORTED_RUNTIME_METHODS=FS,callMain -sFORCE_FILESYSTEM=1
cp "$src/LICENSE.txt" "$out/LICENSE.txt"

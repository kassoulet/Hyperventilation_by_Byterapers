#!/bin/sh
# it.sh SNAP(ck) SNAPPREFIX TICK LO-HI [MAX]: instruction-level comparison emulator / recompile of a code range in one frame
cd "$(dirname "$0")"; D=${D:-$HOME/tmp/claude/bhyper-agent}; C="sh ../../../../kkowboyf/tools/capped.sh"
FUSE=0 ITRACE=$4 PIECE=100 OUT=js/hyper.it.mjs sh gen.sh >/dev/null; MEMCAP=3G $C ~/venv/bin/python -I itrace.py $1 $3 $4 $D/it.json ${5:-40000}; GEN=./js/hyper.it.mjs MEMCAP=3G $C node itrcmp.mjs $2 $3 $D/it.json

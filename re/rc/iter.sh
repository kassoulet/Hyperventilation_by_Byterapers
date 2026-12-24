#!/bin/sh
# iter.sh SNAP N: regenerate and run chk.mjs; every "ind to non-function 0xADDR" is appended to entries.txt and retried
cd "$(dirname "$0")"; for i in $(seq 1 ${MAXIT:-60}); do sh gen.sh > gen.log 2>&1; out=$(MEMCAP=3G sh ../../../../kkowboyf/tools/capped.sh timeout ${TMO:-60} node chk.mjs $1 $2 2>&1)
 a=$(echo "$out" | sed -n 's/.*ind to non-function 0x\([0-9a-f][0-9a-f]*\).*/\1/p' | head -1); [ -z "$a" ] && { echo "$out" | tail -${TAIL:-16}; break; }; echo "+ $a"; echo " $a" >> entries.txt; tr '\n' ' ' < entries.txt > e2; mv e2 entries.txt; done; grep -v "^ *at\|^exter\|unhandled" gen.log

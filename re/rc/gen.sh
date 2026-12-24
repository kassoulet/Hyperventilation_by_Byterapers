#!/bin/sh
# gen.sh: recompile the code of HYPER.EXE (0x1b000-0x70000 of re/mem_clean.bin) -> js/hyper.gen.mjs (offline oracle, git-ignored). Snapshots of the running demo
# (mksnap.py) locate the self-modified operands. Scratch in $B (default ~/tmp/claude/bhyper-agent/rc).
cd "$(dirname "$0")" || exit 1
B=${B:-$HOME/tmp/claude/bhyper-agent/rc}; mkdir -p $B
export CLO=1b000 CHI=70000 ENTRIES="$(cat entries.txt)"
[ -f $B/code.dis ] || { tail -c +$((0x1b001)) ../mem_clean.bin | head -c $((0x55000)) > $B/code; objdump -D -b binary -mi386 -Mintel --adjust-vma=0x1b000 $B/code > $B/code.dis; }
python3 mk_fix.py ../mem_clean.bin $B/code.dis $B/code.fix >/dev/null
FLAT=../mem_clean.bin SNAPS=$(ls $B/*.flat | tr '\n' ',') RANGE=1b000-70000 PATCHES="1d56a=R.H.spin();$EXTRAP" NATIVES="27fac=R.H.status();@@6817c=R.H.int86();" python3 x86js.py ${OUT:-js/hyper.gen.mjs} $B/code.dis $B/code.fix -- 1d56a 1de94 $ENTRIES | grep -v '^called'

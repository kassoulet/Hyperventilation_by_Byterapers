"""ckat.py SNAP OUTDIR TICK...: run the emulator from a snapshot and save mksnap-format files (OUTDIR/kTICK.json/.bin/.flat) at the given frame-boundary ticks (for memcmp.mjs)."""
import sys,os
sys.path.insert(0,os.path.join(os.path.dirname(os.path.abspath(__file__)),'..'))
from harness import *
import subprocess
g=Golden(sys.argv[1]); out=sys.argv[2]; want=[int(x) for x in sys.argv[3:]]; os.makedirs(out,exist_ok=True); g.stop_at=max(want)+1
def cb(g,i):
    if g.ticks in want: p='%s/k%d'%(out,g.ticks); g.checkpoint(p+'.ck'); subprocess.run([sys.executable,'-I',os.path.dirname(os.path.abspath(__file__))+'/mksnap.py',p+'.ck',p])
g.on_frame=cb; g.run()

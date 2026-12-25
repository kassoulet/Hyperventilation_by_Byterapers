#!/usr/bin/env python3
"""goldall.py OUTDIR [T1] [K] [SEED]: run the original from state.bin (virtual clock, K ticks/frame, default 7) and store EVERY frame boundary's screen.
 OUTDIR/frames.bin = per frame: u32 ticks, u32 n, n bytes zlib(320x240 BGRX); OUTDIR/ck/ckNNNN.bin = checkpoints every 20 s (use with harness.Golden(path))."""
import sys,os,time,zlib,struct
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from harness import *
out=sys.argv[1]; t1=float(sys.argv[2]) if len(sys.argv)>2 else 189; k=int(sys.argv[3]) if len(sys.argv)>3 else 7
os.makedirs(out+'/ck',exist_ok=True); f=open(out+'/frames.bin','wb')
g=Golden(os.environ.get('RESUME')); g.k=k
if len(sys.argv)>4: wr32(0x1067f4,int(sys.argv[4]))   # state of the random generator
g.stop_at=int(t1*70)+1; T=time.time(); last=[-1]
def cb(g,i):
    b=zlib.compress(bytes(mu.mem_read(FB,W*H*4)),1); f.write(struct.pack('<II',g.ticks,len(b))+b); f.flush()
    s=g.ticks//1400
    if s!=last[0]: last[0]=s; g.checkpoint('%s/ck/ck%04d.bin'%(out,s*20)); print('t=%.1f %.0fs'%(g.ticks/70,time.time()-T),flush=True)
g.on_frame=cb; g.run()

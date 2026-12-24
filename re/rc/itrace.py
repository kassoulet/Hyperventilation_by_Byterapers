"""itrace.py SNAP TICK LO-HI OUT.json [MAX]: per-instruction log (eip, x87 depth, st0, eax ecx edx ebx esi edi ebp) of the code range during the frame starting at boundary TICK (for itrcmp.mjs, build with ITRACE=LO-HI)."""
import sys,os,json
sys.path.insert(0,os.path.join(os.path.dirname(os.path.abspath(__file__)),'..'))
from harness import *
g=Golden(sys.argv[1]); T=int(sys.argv[2]); lo,hi=[int(x,16) for x in sys.argv[3].split('-')]; MX=int(sys.argv[5]) if len(sys.argv)>5 else 40000; L=[]; on=[0]
R=[getattr(sys.modules['unicorn.x86_const'],'UC_X86_REG_'+n) for n in 'EAX ECX EDX EBX ESI EDI EBP'.split()]
def st0():
    sp=(mu.reg_read(UC_X86_REG_FPSW)>>11)&7; m,e=mu.reg_read(UC_X86_REG_FP0+(sp&7)); ex=e&0x7fff
    return [sp, repr((-1 if e&0x8000 else 1)*(0.0 if ex==0 else float('inf') if ex==0x7fff else m*2.0**(ex-16383-63)))]
def end(): json.dump(L,open(sys.argv[4],'w')); print(len(L),flush=True); os._exit(0)
def ins(uc,a,sz,_):
    if on[0]:
        L.append([a]+st0()+[mu.reg_read(r) for r in R])
        if len(L)>=MX: end()
def cb(g,i):
    if on[0]: end()
    if g.ticks==T: on[0]=1
mu.hook_add(UC_HOOK_CODE,ins,begin=lo,end=hi-1); g.on_frame=cb; g.stop_at=T+15; g.run()

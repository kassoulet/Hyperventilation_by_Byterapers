"""trace.py SNAP TICK OUT FUNCS.json: function entries (addr, eax, edx, ebx, ecx, esp, depth of x87 stack, st0) of the frame that starts at boundary TICK, from the emulator (for trcmp.mjs)."""
import sys,os,json,struct
sys.path.insert(0,os.path.join(os.path.dirname(os.path.abspath(__file__)),'..'))
from harness import *
g=Golden(sys.argv[1]); T=int(sys.argv[2]); F=set(json.load(open(sys.argv[4]))); L=[]; on=[0]
R=[UC_X86_REG_EAX,UC_X86_REG_EDX,UC_X86_REG_EBX,UC_X86_REG_ECX,UC_X86_REG_ESP]
def st0():
    sw=mu.reg_read(UC_X86_REG_FPSW); m,e=mu.reg_read(UC_X86_REG_FP0+((sw>>11)&7))
    ex=(e&0x7fff); return (-1 if e&0x8000 else 1)*(0.0 if ex==0 else float('inf') if ex==0x7fff else m*2.0**(ex-16383-63))
prev=[0]
def blk(uc,a,sz,_):   # a block entered by a call: the return address on the stack is the end of the previous block
    p=prev[0]; prev[0]=a+sz
    if on[0] and a in F and rd32(mu.reg_read(UC_X86_REG_ESP))==p: L.append([a]+[mu.reg_read(r) for r in R]+[repr(st0())])
def cb(g,i):
    if on[0]: json.dump(L,open(sys.argv[3],'w')); print(len(L)); os._exit(0)
    if g.ticks==T: on[0]=1
mu.hook_add(UC_HOOK_BLOCK,blk); g.on_frame=cb; g.stop_at=T+15; g.run()

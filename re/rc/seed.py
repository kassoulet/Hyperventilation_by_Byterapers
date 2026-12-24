"""seed.py: candidate indirect-call targets of the program -> entries.txt: dwords of the data object (vtables, script table) and code immediates that point at an instruction start right after a ret/jmp/padding."""
import re,os,struct
B=os.path.expanduser(os.environ.get('B','~/tmp/claude/bhyper-agent/rc')); im=open(os.path.dirname(os.path.abspath(__file__))+'/../mem_clean.bin','rb').read(0x10f000)
st={}; prev=None; good=set(); imm=set()
for l in open(B+'/code.dis'):
    p=l.rstrip('\n').split('\t')
    if len(p)<3 or not re.match(r'\s*[0-9a-f]+:',p[0]): continue
    a=int(p[0].strip().rstrip(':'),16); t=p[2].strip()
    if prev is None or re.match(r'(ret|jmp|nop|lea\s+(e..),\[\2(\+eiz\*1)?(\+0x0)?\]|mov\s+(e..),\5$|xchg)',prev): good.add(a)
    prev=t
    if re.match(r'(mov|push)',t):
        for x in re.findall(r'(?:,|push\s+)0x([0-9a-f]{5})$',t): imm.add(int(x,16))
c={v for o in range(0x100000,0x10f000-3) for v in [struct.unpack_from('<I',im,o)[0]] if 0x1b000<=v<0x70000}|{v for v in imm if 0x1b000<=v<0x70000}
r=sorted(c&good); open('entries.txt','w').write(' '.join('%x'%x for x in r)+'\n'); print(len(c),len(r))

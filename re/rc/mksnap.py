"""mksnap.py CHECKPOINT OUTPREFIX: emulator snapshot (state.bin or goldall.py ck/*.bin) -> OUT.json (regs, page list, cw, ticks) + OUT.bin (4 KiB pages) + OUT.flat (first 2 MB)."""
import sys,zlib,pickle,json
S,O=sys.argv[1:3]; st,pg=pickle.loads(zlib.decompress(open(S,'rb').read()))
ps=sorted(p for p in pg if p<0x30000000)
json.dump({'regs':st['regs'],'pages':ps,'cw':st['fpcw'],'ticks':(st.get('extra') or {}).get('ticks',0),'arena':st['arena_ptr']},open(O+'.json','w'))
open(O+'.bin','wb').write(b''.join(pg[p] for p in ps)); f=bytearray(0x200000)
for p in ps:
    if p<0x200000: f[p:p+4096]=pg[p]
open(O+'.flat','wb').write(f); print(O,len(ps),'pages',{k:hex(v) for k,v in st['regs'].items()},hex(st['fpcw']))

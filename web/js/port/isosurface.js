// isosurface.js - the soft balls of the metaball and flesh scenes: a density sampled on a cube of (n+1)^3 points (0x24698, 0x23ac0) and its surface as triangles by marching cubes (0x3697c, 0x377fc),
// a new mesh for geometry.js every frame. Rounding as the original's x87 (fp.js).
import {add,sub,mul,div} from './fp.js';
import {invSqrtFast} from './geometry.js';
import {facePlane} from './scene3d.js';
import {chop} from './clock.js';
const LEVEL=Math.fround(0.12),TINY=Math.fround(1e-5),INV_PI=0.3183098861837907,MAX_VERTICES=8024,MAX_FACES=8024;
// corners of a cell (x,y,z), and its edges as the vertex routine gets them: from corner, to corner. The order matters for the rounding.
const CORNERS=[[0,0,1],[1,0,1],[1,0,0],[0,0,0],[0,1,1],[1,1,1],[1,1,0],[0,1,0]];
const EDGES=[[0,1],[1,2],[3,2],[3,0],[4,5],[6,5],[7,6],[7,4],[0,4],[1,5],[2,6],[3,7]];
export class IsoSurface{
  // n cells of size step along each axis, centred on the origin; triangles: corner case -> list of edge numbers (assets/mc.json);
  // flatV: v from the height instead of from the angle around the x axis; material: see Stage.material
  constructor(n,step,triangles,flatV,material){
    const half=mul(step,0.5),row=n+1;this.n=n;this.step=step;this.triangles=triangles;this.flatV=flatV;this.half=mul(half,n);this.perHeight=div(1,mul(half,n));this.perSlope=div(1,mul(step,2));
    this.stride=[1,row,row*row];this.field=new Float32Array(row**3+row*row+row+1);                     // slopes at the far border read past the cube
    this.corner=CORNERS.map(c=>c[0]+c[1]*row+c[2]*row*row);
    this.edges=EDGES.map(([a,b])=>{const low=CORNERS[a].map((v,k)=>Math.min(v,CORNERS[b][k])),axis=CORNERS[a].findIndex((v,k)=>v!==CORNERS[b][k]);return {a,b,cache:(low[0]+low[1]*row+low[2]*row*row)*3+axis};});
    this.made=new Int32Array(this.field.length*3);
    const e=this.half,box=new Float32Array(24);for(let i=0;i<8;i++)for(let k=0;k<3;k++)box[i*3+k]=(i>>k)&1?e:-e;
    this.mesh={nv:0,nf:0,pos:new Float32Array(MAX_VERTICES*3),nrm:new Float32Array(MAX_VERTICES*3),faces:new Int32Array(MAX_FACES*3),uv:new Float32Array(MAX_FACES*6),plane:new Float32Array(MAX_FACES*4),
      coplanar:new Uint8Array(MAX_FACES),material:new Array(MAX_FACES).fill(material),box,radius:chop(Math.sqrt(mul(mul(e,e),3)))};
    this.texcoord=new Float32Array(MAX_VERTICES*2);
  }
  // Density: every ball adds 1 - 4/9 q^3 + 17/9 q^2 - 22/9 q inside its radius (0.55 of half the cube), q = squared distance / squared radius
  sample(balls){
    const {n,step,field,half}=this,r=mul(half,0.55),r2=mul(r,r),nine=mul(r2,9),nine2=mul(nine,r2),k3=div(4,mul(r2,nine2)),k2=div(17,nine2),k1=div(22,nine),limit=chop(r2*0.999);
    const squares=balls.map(b=>b.map(c=>Float32Array.from({length:n+1},(_,i)=>{const d=sub(i*step-half,c);return mul(d,d);})));
    let o=0;
    for(let z=0;z<=n;z++)for(let y=0;y<=n;y++)for(let x=0;x<=n;x++){
      let sum=0;
      for(const [sx,sy,sz] of squares){
        let d2=add(add(sy[y],sx[x]),sz[z]);if(!(d2<limit))continue;if(d2<1e-5)d2=TINY;
        sum=add(sub(add(sub(1,mul(mul(mul(k3,d2),d2),d2)),mul(mul(k2,d2),d2)),mul(d2,k1)),sum);
      }
      field[o++]=sum;
    }
  }
  build(){
    const {n,field,mesh,corner,edges,made,triangles,stride}=this,at=new Int32Array(12);made.fill(-1);mesh.nv=mesh.nf=0;
    for(let z=0;z<n-1;z++)for(let y=0;y<n-1;y++)for(let x=0,o=y*stride[1]+z*stride[2];x<n-1;x++,o++){                // the original leaves out the last layer of cells on each axis
      let inside=0;for(let k=0;k<8;k++)if(field[o+corner[k]]<LEVEL)inside|=1<<k;
      const list=triangles[inside];if(!list.length)continue;
      let used=0;for(const e of list)used|=1<<e;
      for(let e=0;e<12;e++)if(used>>e&1){const c=o*3+edges[e].cache;at[e]=made[c]>=0?made[c]:made[c]=this.vertex(x,y,z,o,edges[e]);}
      for(let i=0;i<list.length;i+=3){
        const f=mesh.nf++;for(let k=0;k<3;k++){const v=at[list[i+2-k]];mesh.faces[f*3+k]=v;mesh.uv[f*6+k*2]=this.texcoord[v*2];mesh.uv[f*6+k*2+1]=this.texcoord[v*2+1];}
        facePlane(mesh,f);}
    }
    return mesh;
  }
  // The point on an edge where the density crosses the level, with normal and texture coordinates (0x377fc)
  vertex(x,y,z,o,{a,b}){
    const {field,step,half,mesh,stride,perSlope}=this,{pos,nrm}=mesh,v=mesh.nv++,p=v*3,A=o+this.corner[a],B=o+this.corner[b],t=div(sub(LEVEL,field[A]),sub(field[B],field[A])),cell=[x,y,z];
    for(let k=0;k<3;k++){
      const from=(cell[k]+CORNERS[a][k])*step-half,to=(cell[k]+CORNERS[b][k])*step-half;pos[p+k]=add(mul(sub(to,from),t),from);
      const sa=mul(sub(field[A+stride[k]],field[A]),perSlope),sb=mul(sub(field[B+stride[k]],field[B]),perSlope);nrm[p+k]=add(mul(sub(sb,sa),t),sa);
    }
    const nx=nrm[p],ny=nrm[p+1],nz=nrm[p+2],unit=invSqrtFast(add(add(mul(ny,ny),mul(nx,nx)),mul(nz,nz)));nrm[p]=mul(nx,unit);nrm[p+1]=mul(ny,unit);nrm[p+2]=mul(nz,unit);
    const angle=(s,c)=>add(chop(chop(Math.atan2(s,c)*4)*INV_PI),4);
    this.texcoord[v*2]=angle(pos[p+2],pos[p]);this.texcoord[v*2+1]=this.flatV?add(mul(mul(pos[p+1],4),this.perHeight),4):angle(pos[p+2],pos[p+1]);
    return v;
  }
}

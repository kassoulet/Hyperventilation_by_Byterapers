// stage.js - one 3DS scene of the demo drawn as the original does (0x31148, 0x2ae88, 0x31180): the exact chain scene3d.js -> geometry.js -> raster3d.js -> flares.js, copied into the player's picture.
import {W,VY,VH} from '../engine.js';
import {div,mul,sub} from './fp.js';
import {Raster3D,hazeTable,SCREEN} from './raster3d.js';
import {Engine3D} from './geometry.js';
import {OriginalScene} from './scene3d.js';
import {drawFlares} from './flares.js';
import {chop} from './clock.js';
const TEXTURED=1,ENV_ONLY=0x44,TEXTURE_AND_ENV=0x45,BUMPED=0x47,UNLIT=0,GOURAUD=3,PLAIN=1;        // shading bit 2: light the texture
const raster=new Raster3D(W,VH),engine=new Engine3D(raster,null);                    // shared: only one scene is on screen
// player texture (0xffBBGGRR, power of two) -> rows of 256 texels 0xRRGGBB; the coordinate scale is 0.2 texels short of the size
function texture(im){
  const rgb=new Uint32Array(65536);for(let y=0;y<im.h;y++)for(let x=0;x<im.w;x++){const p=im.d[y*im.w+x];rgb[y*256+x]=(p&255)<<16|(p&0xff00)|(p>>16&255);}
  return {rgb,uMask:im.w-1,vMask:im.h-1,w:sub(im.w,0.2),h:sub(im.h,0.2)};}
// height picture (palette numbers) -> slopes, x in the low byte and y in the high byte: neighbour before minus neighbour after, wrapped
function slopes(im){
  const h=(x,y)=>im.d[(y&255)*256+(x&255)]&255,table=new Uint16Array(65536);
  for(let y=0;y<256;y++)for(let x=0;x<256;x++)table[y*256+x]=(h(x-1,y)-h(x+1,y)&255)|(h(x,y-1)-h(x,y+1)&255)<<8;
  return table;}
const HERE=new Float32Array([1,0,0,0,1,0,0,0,1,0,0,0]);
const NO_FILE={nodes:[],byName:{},cams:{},lights:{},materials:{},ambient:[0,0,0]};
// Material whose name starts with 'feedback' (0x2c579): shows the picture of the frame before; the coordinates reach over 317.5 x 197.5 pixels of it
const SCREEN_PICTURE={screen:true,w:317.5,h:197.5};
export class Stage{
  // look: {fog: share of the light lost at the far plane, or 0; lights: {name start: {mult, flare}} set by the scene's own setup code;
  //   over: draw on what R.fb holds; uncleared, backdrop (picture name): see render(); screens: has faces that show the picture of the frame before; haze: [0xRRGGBB, near, far] shares of a haze colour (see hazeTable)}
  //   surface(scene,stage): function(frame) giving {mesh,at} to draw instead of the meshes of the file. sc: the 3DS file, or null
  constructor(sc,images,look){
    sc=sc||NO_FILE;
    this.images=images;const cache={},load=n=>n&&images[n.replace(/\.[a-z]+$/i,'').toLowerCase()]&&texture(images[n.replace(/\.[a-z]+$/i,'').toLowerCase()]);
    this.scene=new OriginalScene(sc,name=>cache[name]??=this.material(sc.materials[name],load));this.look=look;this.haze=look.haze?hazeTable(...look.haze):null;
    this.load=load;this.surface=look.surface&&look.surface(this.scene,this);
    for(const [start,set] of Object.entries(look.lights||{}))for(const L of this.scene.lights)if(L.name.startsWith(start))Object.assign(L,set);}
  material(m,load){
    if(/^feedback/i.test(m.name||''))return {type:TEXTURED,shade:PLAIN,twoSided:m.twoside,screen:true,tex:SCREEN_PICTURE};
    const env=load(m.refl);if(m.bump)env.bump=slopes(this.images[m.bump.replace(/\.[a-z]+$/i,'').toLowerCase()+'idx']);
    return {type:m.map?(m.bump?BUMPED:m.refl?TEXTURE_AND_ENV:TEXTURED):ENV_ONLY,shade:m.unlit?UNLIT:m.shading===1?PLAIN:GOURAUD,twoSided:m.twoside,faceMap:m.facemap,tex:load(m.map),env};}
  // Put the picture of the frame before on the screens. R.needed: null, or a flag per pixel of this picture that somebody will look at (see Demo.paint). Only pixels of the earlier
  // picture that such a pixel shows are asked for; when there are none the earlier picture is not painted at all. This is where a chain of screens in screens ends.
  // R.partial: the earlier picture is not painted, the one that is there is used, whatever it lacks; R.right then tells which pixels of the new picture are right (null: all).
  fillScreens(R,camera){
    const {fb}=raster,needed=R.needed,shown=new Uint8Array(W*VH);let any=false;
    for(let i=0;i<W*VH;i++)if((fb[i]&0xff000000)===SCREEN&&(!needed||needed[i])){const from=fb[i]&0xffffff;if(from<W*VH){shown[from]=1;any=true;}}
    let before=null;
    if(R.partial){const old=R.partial();before=old?.pixels;
      if(!old||old.right){R.right=new Uint8Array(W*VH).fill(1);for(let i=0;i<W*VH;i++)if((fb[i]&0xff000000)===SCREEN){const from=fb[i]&0xffffff;if(from<W*VH&&!old?.right[from])R.right[i]=0;}}}
    else if(any){before=R.known(shown);
      if(!before){const polygons=fb.slice(),depth=raster.zb.slice(),{lens,fog,haze}=engine;before=R.earlier(shown);fb.set(polygons);raster.zb.set(depth);Object.assign(engine,{camera,lens,fog,haze});}}
    for(let i=0;i<W*VH;i++)if((fb[i]&0xff000000)===SCREEN){const from=fb[i]&0xffffff,p=before&&from<W*VH?before[from]:0;fb[i]=(p&0xff00)|(p&255)<<16|(p>>16&255);}
  }
  // camera: name of a camera of the file, or a camera as lookAt() returns it. frame: 3DS frame number; previous: the one drawn before it, or null; between(engine): what the scene draws over the polygons before the flares; zoom: fovFactor()
  render(R,view,frame,previous,between,zoom){
    const {scene,look}=this,camera=typeof view==='string'?scene.camera(view,frame,zoom):view,per=div(1,camera.far);
    engine.lens={scale:160,aspect:0.625,cx:159.5,cy:99.5,depthScale:div(4128768,camera.far),bucketScale:mul(per,4999)};
    raster.clear();raster.haze=this.haze;raster.rows=R.rows;engine.haze=this.look.haze;engine.begin(camera,scene.ambient,look.fog?mul(per,chop(Math.fround(look.fog))):0);
    if(this.surface){const {mesh,at}=this.surface(frame);HERE.set(at,9);engine.drawMesh(mesh,HERE,[]);}
    else scene.draw(engine,frame,previous);
    engine.finish();
    // This callback does not clear the picture first: a pixel no polygon covers keeps what the buffer held, the picture of two frames ago (two buffers). R.holes counts them, R.under is that picture.
    // With a backdrop the callback copies a picture into the buffer first instead.
    const under=look.over?R.fb.subarray(VY*W):look.backdrop?this.images[look.backdrop].d:R.under;R.holes=0;
    if(look.uncleared||under)for(let i=0;i<W*VH;i++)if(raster.zb[i]===0xffff){if(look.uncleared)R.holes++;if(under){const p=under[i];raster.fb[i]=(p&0xff00)|(p&255)<<16|(p>>16&255);}}
    if(look.screens)this.fillScreens(R,camera);
    if(between)between(engine);
    drawFlares(engine,scene.flaresAt(frame),this.images);
    for(let i=0,o=VY*W;i<W*VH;i++,o++){const p=raster.fb[i];R.fb[o]=(p&0xff00ff00)|(p&255)<<16|(p>>16&255);}
  }
}

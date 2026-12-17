export const units = {m:1,cm:100,mm:1000,ft:1/0.3048,in:1/0.0254};
export const unitNames = {m:'Meters (m)',cm:'Centimeters (cm)',mm:'Millimeters (mm)',ft:'Feet (ft)',in:'Inches (in)'};
export const scales = [10,20,25,50,75,100,150,200,250,500,1000];
export const names = {rect:'Rectangle',ellipse:'Ellipse',line:'Line',wall:'Wall',dimension:'Dimension',text:'Text',symbol:'Furniture',polygon:'Polygon',path:'Path',art:'Imported SVG',group:'Group'};
export const uid = () => 'f'+crypto.getRandomValues(new Uint32Array(2)).join('');
export const round = (n,d=6) => Number(n.toFixed(d));
export const clamp = (n,min,max) => Math.min(max,Math.max(min,n));
export const rad = a => a * Math.PI / 180;
export const deg = a => a * 180 / Math.PI;
export const distance = (a,b) => Math.hypot(b.x-a.x,b.y-a.y);
export const angle = (a,b) => deg(Math.atan2(b.y-a.y,b.x-a.x));
export const midpoint = (a,b) => ({x:(a.x+b.x)/2,y:(a.y+b.y)/2});
export const center = o => ({x:o.x+o.w/2,y:o.y+o.h/2});
export const vector = (length,dir) => ({x:length*Math.cos(rad(dir)),y:length*Math.sin(rad(dir))});
export const add = (a,b) => ({x:a.x+b.x,y:a.y+b.y});
export const sub = (a,b) => ({x:a.x-b.x,y:a.y-b.y});
export const isLinear = o => ['wall','line','dimension'].includes(o.type);
export const normalize = a => (a%360+360)%360;
export const esc = s => String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
export const asUnit = (m,u='m') => round(m * units[u],5);
export function label(m,u='m') {
  const decimals=u==='mm'?0:u==='cm'?1:2;
  const n=round(asUnit(m,u),decimals+1);
  return n.toFixed(n===round(n,decimals)?decimals:decimals+1)+' '+u;
}
export const paperSize = (m,scale) => round(m*1000/scale);
export const formatArea = (sq,u) => round(sq*units[u]**2,3)+' '+u+'²';

export function length(value,unit='m',signed=false) {
  const match=String(value).trim().toLowerCase().replace(',','.').match(/^([+-]?(?:\d+(?:\.\d*)?|\.\d+))\s*([a-z"'′″]*)$/);
  if (!match) throw Error('Enter a length like 2 m, 80 cm or 1500 mm.');
  let key=match[2]||unit;
  if (/^(m|met(er|re)s?)$/.test(key)) key='m';
  if (/^(cm|centimet(er|re)s?)$/.test(key)) key='cm';
  if (/^(mm|millimet(er|re)s?)$/.test(key)) key='mm';
  if (/^(ft|foot|feet|'|′)$/.test(key)) key='ft';
  if (/^(in|inch|inches|"|″)$/.test(key)) key='in';
  const n=round(Number(match[1])/units[key]);
  if (!Number.isFinite(n)) throw Error('Use m, cm, mm, ft or in.');
  if (Math.abs(n)>100000 || (!signed && n<=0)) throw Error(signed?'Length exceeds 100 km.':'Enter a positive length up to 100 km.');
  return n;
}
export function number(value,min=-1e6,max=1e6) {
  const v=String(value).trim().replace(',','.');
  if (!v || !Number.isFinite(+v) || +v<min || +v>max) throw Error('Enter a number between '+min+' and '+max+'.');
  return +v;
}
export function rotate(p,c,a) {
  const d=sub(p,c),s=Math.sin(rad(a)),t=Math.cos(rad(a));
  return {x:c.x+d.x*t-d.y*s,y:c.y+d.x*s+d.y*t};
}
export function lineBetween(a,b) {
  const w=distance(a,b),c=midpoint(a,b);
  return {x:c.x-w/2,y:c.y,w,h:0,angle:angle(a,b)};
}
export function lineEnds(o) {
  const v=vector(o.w/2,o.angle);
  return [sub(center(o),v),add(center(o),v)];
}
export function box(points) {
  let x=Infinity,y=Infinity,x2=-Infinity,y2=-Infinity;
  for (const p of points) {
    x=Math.min(x,p.x); y=Math.min(y,p.y); x2=Math.max(x2,p.x); y2=Math.max(y2,p.y);
  }
  return {x,y,w:x2-x,h:y2-y};
}
export function corners(o,pad=0) {
  let {x,y,w,h,angle:a=0}=o;
  if (o.type==='dimension') {
    const off=o.offset||0,extra=(o.size||0.22)*1.6;
    y+=Math.min(0,off)-extra;
    h=Math.abs(off)+2*extra;
    const margin=Math.max(0,extra*1.6-w/2);
    x-=margin;w+=2*margin;
  }
  return [{x:x-pad,y:y-pad},{x:x+w+pad,y:y-pad},{x:x+w+pad,y:y+h+pad},{x:x-pad,y:y+h+pad}].map(p=>a?rotate(p,center(o),a):p);
}
export function bounds(items,stroke=false) {
  if(!items.length)return {x:0,y:0,w:14,h:9};
  return box(items.flatMap(o=>{
    const pad=stroke?(o.strokeWidth||0)/2:0;
    if(!stroke||!Object.keys(sides(o)).length)return corners(o,pad);
    return corners(o,pad+dimensionSize(o)*5.5);
  }));
}
export function dimensionSize(o) {
  if(o.dimSize)return o.dimSize;
  const n=Math.min(o.w||Infinity,o.h||Infinity);
  return Math.min(o.size||.22,Math.max(.001,n/2.5));
}
export function pointsShape(points) {
  const b=box(points);
  return {...b,angle:0,points:points.map(p=>[b.w?(p.x-b.x)/b.w:0,b.h?(p.y-b.y)/b.h:0])};
}
export function polygonArea(o) {
  if (o.type==='ellipse') return Math.PI*o.w*o.h/4;
  if (o.type==='rect') return o.w*o.h;
  if (o.type!=='polygon') return null;
  let a=0;
  o.points.forEach(([x,y],i)=>{
    const [x2,y2]=o.points[(i+1)%o.points.length];
    a+=x*y2-y*x2;
  });
  return Math.abs(a/2)*o.w*o.h;
}
export function fitStep(target) {
  const exp=10**Math.floor(Math.log10(target));
  return ([1,2,5,10].find(n=>n*exp>=target-1e-10)||10)*exp;
}
export function create(type,layer,fields) {
  const linear=['line','dimension','wall','path'].includes(type);
  return {id:uid(),type,layer,name:names[type],x:0,y:0,w:1,h:1,angle:0,opacity:1,
    fill:linear?'none':type==='text'?'#243148':'#d7e5ff',stroke:type==='wall'?'#303b4b':'#354863',
    strokeWidth:type==='wall'?.16:.025,...fields};
}
export const palette=['#4481ed','#ffae55','#9879ef','#43bb9c','#65748b','#df81b6','#87b85a'];
export function blank(name='Untitled plan',scale=200,unit='m') {
  return {id:uid(),version:1,name,scale,unit,grid:.25,showGrid:true,snapGrid:true,snapObjects:true,guides:[],showGuides:true,lockGuides:false,snapGuides:true,
    layers:[{id:uid(),name:'Layer 1',color:palette[0]}],objects:[]};
}

export const sideNames={top:'Top',right:'Right',bottom:'Bottom',left:'Left'};
export function sides(o){
  return o.sides || (o.showDimensions?{top:'auto',left:'auto'}:{});
}
export function sideKeys(o){
  if(!o||o.type==='dimension')return [];
  if(isLinear(o)||o.h===0||o.w===0||o.lineAxis){
    const a=rad(o.angle||0)+(!o.w||o.lineAxis==='y'?Math.PI/2:0);
    return Math.abs(Math.sin(a))>Math.abs(Math.cos(a))?['left','right']:['top','bottom'];
  }
  return Object.keys(sideNames);
}
export function toggleSide(o,side,size) {
  if(!Object.hasOwn(sideNames,side))return;
  o.sides={...sides(o)};
  if(Object.hasOwn(o.sides,side))delete o.sides[side];
  else o.sides[side]='auto';
  o.showDimensions=Object.keys(o.sides).length>0;
  if(!o.dimSize)o.dimSize=size;
}
export function sideLayout(o,side) {
  const {w,h}=o;
  const linear=isLinear(o)||!w||!h||o.lineAxis;
  const vertical=linear?!w||o.lineAxis==='y':side==='right'||side==='left';
  const rotation=vertical?-90:0;
  const length=vertical?h:w;
  let positive=side==='bottom'||side==='right';
  if(linear){
    const dir=rad(o.angle+rotation);
    const component=(side==='right'||side==='left')?-Math.sin(dir):Math.cos(dir);
    if(component<0)positive=!positive;
  }
  const pos=vertical?[positive?w:0,h]:[0,positive?h:0];
  const size=dimensionSize(o);
  return {x:pos[0],y:pos[1],rotation,length,size,offset:(size*2.35+(o.strokeWidth||0)/2)*(positive?1:-1)};
}

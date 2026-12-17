import {paintTree} from './layers.js?v=d18f1eec68';
import {esc,label,round,units,normalize,center,paperSize,bounds,formatArea,polygonArea,fitStep,dimensionSize,sides,sideLayout} from './geometry.js?v=f175c62924';
import {symbolSVG} from './symbols.js?v=fcb2d2accc';
export const ns='http://www.w3.org/2000/svg';
export const nsHeader='xmlns="'+ns+'" xmlns:xlink="http://www.w3.org/1999/xlink"';
export const transform=o=>`translate(${o.x} ${o.y}) rotate(${o.angle} ${o.w/2} ${o.h/2})`;
const flip=o=>(o.flipX||o.flipY?` translate(${o.flipX?o.w:0} ${o.flipY?o.h:0}) scale(${o.flipX?-1:1} ${o.flipY?-1:1})`:'');
const font='font-family="Arial, Helvetica, sans-serif" text-anchor="middle"';
function dimension(o,unit,edit,scaleFactor) {
  const {w,stroke,strokeWidth}=o, d=o.offset||0, s=o.size||.23, sign=d>=0?1:-1, t=s*.42;
  const text=label(w*scaleFactor,unit),gap=s*(text.length*.27+.46),over=gap*2>w-s;
  const reverse=normalize(o.angle)>90 && normalize(o.angle)<=270;
  const edge=d+sign*s*.67, start=sign*Math.min(.1,Math.abs(d));
  const y=over?d+sign*s*1.12:d;
  const line=over?`M0 ${d}H${w}`:`M0 ${d}H${w/2-gap}M${w/2+gap} ${d}H${w}`;
  return `<g stroke="${stroke}" stroke-width="${strokeWidth}" fill="none">
    <path d="M0 ${start}V${edge} M${w} ${start}V${edge} ${line}"/>
    <path stroke-width="${strokeWidth*2.35}" d="M${-t} ${d+t}l${2*t} ${-2*t} M${w-t} ${d+t}l${2*t} ${-2*t}"/>
    ${edit?`<path d="M0 ${d}H${w}" stroke="transparent" stroke-width="12" vector-effect="non-scaling-stroke"/>`:''}</g>
    <text ${font} fill="${stroke}" font-size="${s}" font-weight="500" x="${w/2}" y="${y+s*.345}" transform="rotate(${reverse?180:0} ${w/2} ${y})">${text}</text>`;
}
export function shape(o,u,edit=false,scaleFactor=1) {
  const {w,h,type}=o,k=o.d?w/o.view[2]||1:1;
  let attrs=`fill="${o.fill}" stroke="${o.stroke}" stroke-width="${o.strokeWidth/k}" stroke-linejoin="${o.join||'round'}"`;
  if(o.cap)attrs+=' stroke-linecap="'+o.cap+'"';
  if(o.evenodd)attrs+=' fill-rule="evenodd"';
  if(o.fillOpacity!=null)attrs+=' fill-opacity="'+o.fillOpacity+'"';
  if(o.strokeOpacity!=null)attrs+=' stroke-opacity="'+o.strokeOpacity+'"';
  if(o.dash)attrs+=' stroke-dasharray="'+o.dash.map(v=>v/k).join(' ')+'"';
  let result='';
  if(type==='rect'&&(o.rx||o.ry))attrs+=' rx="'+(o.rx??o.ry)+'" ry="'+(o.ry??o.rx)+'"';
  if (type==='rect') result=`<rect width="${w}" height="${h}" ${attrs}/>`;
  if (type==='ellipse') result=`<ellipse cx="${w/2}" cy="${h/2}" rx="${w/2}" ry="${h/2}" ${attrs}/>`;
  if(type==='path'&&o.d){
    const [x,y,bw,bh]=o.view;
    result=`<path d="${o.d}" transform="scale(${w/bw} ${h/bh}) translate(${-x} ${-y})" ${attrs}/>`;
  }else if (type==='polygon'||type==='path') {
    const points=o.points.map(([x,y])=>x*w+','+y*h).join(' ');
    result=`<${type==='path'?'polyline':'polygon'} points="${points}" ${attrs}/>`;
    if (edit) result+=`<polyline points="${points}" stroke="transparent" fill="none" stroke-width="10" vector-effect="non-scaling-stroke"/>`;
  }
  if (type==='line'||type==='wall') {
    result=`<path d="M0 0H${w}" ${attrs}/>`;
    if (edit) result+=`<path d="M0 0H${w}" fill="none" stroke="transparent" stroke-width="12" vector-effect="non-scaling-stroke"/>`;
  }
  if (type==='dimension') result=dimension(o,o.unit||u,edit,scaleFactor);
  if (type==='text') {
    const s=o.size||.26, hasArea=Number.isFinite(o.area);
    const x=o.anchor==='start'?0:o.anchor==='end'?w:w/2;
    const style=`font-family="${esc(o.fontFamily||'Arial, Helvetica, sans-serif')}" text-anchor="${o.anchor||'middle'}"`;
    const size=o.sourceSize||s,y=h/2+s*(hasArea?-.3:.35);
    const placement=o.sourceSize?`transform="translate(${x} ${y}) scale(${s/size})"`:`x="${x}" y="${y}"`;
    const spacing=o.tracking?' letter-spacing="'+size*o.tracking+'"':'';
    result=`<text ${style} fill="${o.fill}"${o.fillOpacity!=null?' fill-opacity="'+o.fillOpacity+'"':''}${spacing} font-size="${size}" font-weight="${o.bold?700:400}" ${placement}>${esc(o.text)}</text>`;
    if (hasArea) result+=`<text ${font} fill="#647287" font-size="${s*.81}" x="${w/2}" y="${h/2+s}">${formatArea(o.area,o.areaUnit||u)}</text>`;
  }
  if (type==='symbol') result=symbolSVG(o);
  if (type==='art') {
    const [x,y,bw,bh]=o.view;
    result=`<g transform="scale(${w/bw} ${h/bh}) translate(${-x} ${-y})">${o.markup.replaceAll('sf_local_',o.id+'_')}</g>`;
  }
  if (type==='group') result=`<g transform="scale(${w/o.baseW} ${h/o.baseH})">${o.children.map(child=>item(child,u,false,scaleFactor*w/o.baseW)).join('')}</g>`;
  if(o.flipX||o.flipY)result='<g transform="'+flip(o)+'">'+result+'</g>';
  for(const [side,unit] of Object.entries(sides(o))){
    const {x,y,rotation,length,size,offset}=sideLayout(o,side);
    const style={stroke:'#425572',strokeWidth:size/14,size,offset,w:length,angle:o.angle+rotation};
    const control=edit?'data-side="'+side+'"':'';
    result+='<g '+control+' transform="translate('+x+' '+y+') rotate('+rotation+')">'+
      dimension(style,unit==='auto'?u:unit,edit,scaleFactor)+'</g>';
  }
  if (o.showArea && polygonArea(o)!==null) {
    const text=formatArea(polygonArea(o)*scaleFactor**2,o.areaUnit||u),size=Math.min(dimensionSize(o),w/(text.length*.62));
    result+=`<text ${font} fill="#22304a" font-size="${size}" x="${w/2}" y="${h/2+size*.35}">${text}</text>`;
  }
  if (edit && !o.inkOnly && ['art','text','symbol','group'].includes(type)) result=`<rect width="${w}" height="${h}" fill="transparent"/>`+result;
  return result;
}
export function item(o,u,edit=false,scaleFactor=1) {
  return `<g ${edit?'data-id="'+o.id+'"'+(o.type==='text'?' data-label=""':''):'aria-label="'+esc(o.name)+'"'} transform="${transform(o)}" opacity="${o.opacity}">${shape(o,u,edit,scaleFactor)}</g>`;
}
export function visible(doc) {
  return paintTree(doc,o=>o,(_,parts)=>parts).flat(Infinity);
}
export function drawing(doc,edit=false) {
  return paintTree(doc,o=>item(o,doc.unit,edit),(l,parts)=>{
    const attrs=edit?(l.locked?'pointer-events="none"':''):
      'inkscape:groupmode="layer" inkscape:label="'+esc(l.name)+'"'+(l.locked?' data-locked="true"':'');
    return '<g '+attrs+'>'+parts.join('')+'</g>';
  }).join('');
}
export function exportSvg(doc) {
  const objects=visible(doc);
  if (!objects.length) throw Error('Draw or reveal something before exporting.');
  const a=bounds(objects,true), pad=Math.max(doc.scale*.003,...objects.map(o=>o.type==='dimension'?o.size||.22:0));
  const sheet=doc.sheet;
  const [left,top,right,bottom]=sheet?.bleed||[0,0,0,0];
  const fits=sheet&&a.x>=sheet.x-left-.0001&&a.y>=sheet.y-top-.0001&&a.x+a.w<=sheet.x+sheet.w+right+.0001&&a.y+a.h<=sheet.y+sheet.h+bottom+.0001;
  const {x,y,w:width,h:height}=fits?sheet:{x:a.x-pad,y:a.y-pad,w:a.w+pad*2,h:a.h+pad*2};
  const mmW=paperSize(width,doc.scale),mmH=paperSize(height,doc.scale);
  const source=doc.sourceInfo;
  const details=(source?.desc?'<desc>'+esc(source.desc)+'</desc>':'')+(source?.metadata?'<metadata>'+esc(source.metadata)+'</metadata>':'');
  const svg=`<svg ${nsHeader} xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" width="${mmW}mm" height="${mmH}mm" viewBox="${x} ${y} ${width} ${height}" data-floor-scale="${doc.scale}"><title>${esc(source?.title||doc.name)}</title>${details}${drawing(doc)}</svg>`;
  return {svg,mmW,mmH,width,height};
}
export function paintRuler(canvas,vertical,offset,k,u) {
  const width=canvas.clientWidth,height=canvas.clientHeight,span=vertical?height:width,ratio=devicePixelRatio||1;
  if (!span) return;
  canvas.width=width*ratio;canvas.height=height*ratio;
  const ctx=canvas.getContext('2d');
  ctx.scale(ratio,ratio);
  if (vertical) {ctx.translate(0,height);ctx.rotate(-Math.PI/2);offset=height-offset;k=-k;}
  const step=fitStep((u==='mm'?55:40)/Math.abs(k)*units[u])/units[u];
  const count=Math.abs(step*k)>74?10:5,delta=Math.abs(k)*step/count;
  const size=vertical?width:height;
  ctx.font='10px Inter, Arial, sans-serif';ctx.fillStyle='#748297';ctx.textAlign='center';ctx.strokeStyle='#b9c3cf';ctx.lineWidth=1;
  ctx.beginPath();
  for(let i=Math.floor(-offset/delta);i*delta+offset<span+2;i++) {
    const x=Math.floor(i*delta+offset)+.5,major=i%count===0;
    ctx.moveTo(x,size);ctx.lineTo(x,size-(major?8:count===10&&i%5===0?5:3.5));
    if(major) ctx.fillText(String(round(i*step/count*units[u]*Math.sign(k),5)),x,size-11);
  }
  ctx.stroke();
}
export function gridMarkup(doc,view,k) {
  if (!doc.showGrid) return '';
  let d=doc.grid*k;
  while(d<7) d*=5;
  let major=d*4;
  if (major>1e4) return '';
  const x=view.x%major, y=view.y%major;
  const paths=[1,2,3].map(n=>`M${n*d} 0v${major}M0 ${n*d}h${major}`).join('');
  return `<pattern id="grid" patternUnits="userSpaceOnUse" x="${x}" y="${y}" width="${major}" height="${major}">
    <path d="${paths}" fill="none" stroke="#e9edf3" stroke-width=".8"/>
    <path d="M0 ${major}V0H${major}" fill="none" stroke="#d7dfe9" stroke-width="1.8"/></pattern>`;
}

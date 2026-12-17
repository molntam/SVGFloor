import {editableSVG,validFamily,validPath,pathCommands} from './vectors.js?v=c90b63f30e';
import {blank,create,uid,names,units,number,esc,lineBetween,pointsShape,sideNames} from './geometry.js?v=f175c62924';
import {ancestry,planLayers,sourceScale} from './layers.js?v=d18f1eec68';
import {symbols} from './symbols.js?v=fcb2d2accc';
import {ns,nsHeader} from './render.js?v=969d917768';

const tags=new Set('svg g defs rect circle ellipse line path polygon polyline text tspan use clipPath mask symbol marker pattern linearGradient radialGradient stop'.split(' '));
const geometry=new Set('x y x1 y1 x2 y2 width height cx cy dx dy r rx ry fx fy fr d points transform viewBox gradientTransform gradientUnits spreadMethod patternTransform patternUnits patternContentUnits offset markerWidth markerHeight markerUnits refX refY orient maskUnits maskContentUnits clipPathUnits preserveAspectRatio textLength lengthAdjust rotate'.split(' '));
const presentation=new Set('fill fill-rule fill-opacity stroke stroke-width stroke-linecap stroke-linejoin stroke-dasharray stroke-dashoffset stroke-miterlimit stroke-opacity opacity font-size font-weight font-style font-family letter-spacing word-spacing text-anchor dominant-baseline alignment-baseline baseline-shift text-decoration vector-effect color stop-color stop-opacity clip-path clip-rule mask marker-start marker-mid marker-end visibility display'.split(' '));
const drawable=new Set('g svg rect ellipse circle line polygon polyline path text use'.split(' '));
const cleanId=id=>'sf_local_'+id.replace(/[^\w.-]/g,'_').replace(/^(sf_local_)+/,'');
function parseXml(raw) {
  if (/<!ENTITY/i.test(raw)) throw Error('SVG files with entity declarations are unsupported.');
  const d=new DOMParser().parseFromString(raw,'image/svg+xml');
  if (d.querySelector('parsererror') || d.documentElement.localName!=='svg') throw Error('This file is not a valid SVG.');
  if (d.getElementsByTagName('*').length>75000) throw Error('Simplify the SVG to fewer than 75,000 elements.');
  return d.documentElement;
}
function declarations(text) {
  const values={};
  for (const entry of text.split(';')) {
    const i=entry.indexOf(':'),key=entry.slice(0,i).trim();
    if (i>0&&presentation.has(key)) values[key]=entry.slice(i+1).replace(/!important/gi,'').trim();
  }
  return values;
}
function styleRules(svg) {
  const rules=new Map();
  for(const node of svg.querySelectorAll('style')) {
    for(const [,selectors,styles] of node.textContent.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      for(const selector of selectors.split(',').map(s=>s.trim())) {
        if(/^[.#]?[\w-]+(?:\.[\w-]+)?$/.test(selector)) rules.set(selector,{...rules.get(selector),...declarations(styles)});
      }
    }
  }
  return rules;
}
export function sanitize(svg,inspect=false) {
  const rules=styleRules(svg);
  let stripped=false;
  const tree=[];
  function clean(el,depth=0,items=tree) {
    if (depth>100) throw Error('This SVG has too many nested groups.');
    const tag=el.localName;
    if (!tags.has(tag)) {
      if (!['style','title','desc','metadata','namedview'].includes(tag)) stripped=true;
      return '';
    }
    const classes=[...el.classList];
    const attrs=new Map();
    function set(key,value) {
      let v=value.trim();
      if (key==='id') v=cleanId(v);
      else if (key==='href' && tag==='use' && /^#[\w.-]+$/.test(v)) v='#'+cleanId(v.slice(1));
      else if (geometry.has(key) || presentation.has(key)) {
        const ref=v.match(/^url\(\s*['"]?#([\w.-]+)['"]?\s*\)$/i);
        if (ref) v='url(#'+cleanId(ref[1])+')';
        else if (/url|javascript|expression|[\\<>{};@]|\/\*/i.test(v)) {stripped=true;return;}
      } else {
        if (/^on/i.test(key) || key==='href') stripped=true;
        return;
      }
      attrs.set(key,v);
    }
    for (const attr of el.attributes) {
      if (!depth && ['x','y','width','height','viewBox','preserveAspectRatio'].includes(attr.name)) continue;
      set(attr.localName,attr.value);
    }
    for(const selector of [tag,...classes.map(c=>'.'+c),...classes.map(c=>tag+'.'+c),'#'+el.id])
      for(const [key,value] of Object.entries(rules.get(selector)||{})) set(key,value);
    for(const [key,value] of Object.entries(declarations(el.getAttribute('style')||''))) set(key,value);
    if(tag==='use'&&!attrs.has('href')) return '';
    const out=depth?tag:'g';
    let markup='<'+out;
    for(const [key,value] of attrs) markup+=' '+key+'="'+esc(value)+'"';
    markup+='>';
    const children=[];
    for (const child of el.childNodes) {
      if (child.nodeType===1) markup+=clean(child,depth+1,children);
      else if (['text','tspan'].includes(tag) && child.nodeType===3) markup+=esc(child.textContent);
    }
    markup+='</'+out+'>';
    if(inspect){
      const attr=k=>el.getAttribute(k)||'';
      const local=k=>[...el.attributes].find(a=>a.localName===k)?.value||'';
      const name=local('label')||attr('data-name')||attr('aria-label')||attr('id');
      const layer=out==='g'&&depth>0&&(local('groupmode')==='layer'||['true','yes','1'].includes(local('layer'))||el.hasAttribute('data-layer'));
      const locked=['true','1','yes'].includes(local('insensitive')||attr('data-locked'));
      items.push({tag:out,attrs,children,markup,name,layer,locked,text:tag==='text'?el.textContent:undefined});
    }
    return markup;
  }
  const markup=clean(svg);
  if (!/<(rect|circle|ellipse|line|path|polyline|polygon|text|use)\b/.test(markup)) throw Error('No supported vector shapes found. Convert any images to paths first.');
  return {markup,stripped,root:tree[0]};
}
function physical(str) {
  const m=str?.trim().match(/^([+.\deE-]+)\s*(mm|cm|in|pt|px|pc|m)?$/i);
  if(!m || !isFinite(+m[1]) || +m[1]<=0) return 0;
  return +m[1]*({mm:1,cm:10,m:1000,in:25.4,pt:25.4/72,pc:25.4/6,px:25.4/96})[m[2]?.toLowerCase()||'px'];
}
export function readSVG(raw,scale) {
  const el=parseXml(raw),{markup,stripped,root}=sanitize(el,true);
  const w=physical(el.getAttribute('width')),h=physical(el.getAttribute('height'));
  let v=el.getAttribute('viewBox')?.trim().split(/[ ,\s]+/).map(Number);
  if (!v || v.length!==4 || !v.every(Number.isFinite) || !(v[2]>0 && v[3]>0)) v=[0,0,(w||210)*96/25.4,(h||148)*96/25.4];
  scale=sourceScale(el,scale);
  const width=(w|| (h?h*v[2]/v[3]:v[2]*25.4/96))*scale/1000;
  const height=h?h*scale/1000:width*v[3]/v[2];
  if(!v.every(n=>Math.abs(n)<1e15)||v[2]<1e-12||v[3]<1e-12||![width,height].every(n=>Number.isFinite(n)&&n>0))
    throw Error('This SVG has an invalid page size or viewBox.');
  let layers=[],layerError='';
  try{layers=planLayers(root);}catch(error){layerError=error.message;}
  const editable=!layerError&&Math.abs(width/v[2]/(height/v[3])-1)<1e-5?editableSVG(root,layers.length):null;
  const sourceInfo={};
  for(const node of el.children)if(['title','desc','metadata'].includes(node.localName))sourceInfo[node.localName]=node.textContent.slice(0,4000);
  return {markup,stripped,view:v,width,height,scale,layers,layerError,editable,sourceInfo};
}
function nativeShape(svg,part,o,sx,sy) {
  const elements=svg.querySelectorAll('rect, circle, ellipse, path, text, line, polygon, polyline, use');
  if (elements.length!==1) return;
  const el=elements[0],tag=el.localName;
  if (tag==='path'||tag==='use'||(tag==='rect'&&(el.rx.baseVal.value||el.ry.baseVal.value))) return;
  if (el.closest('[clip-path],[mask],[filter],[marker-start],[marker-end]')) return;
  const cs=getComputedStyle(el);
  const cssColor=value=>{
    if(value==='none') return 'none';
    const match=value.match(/^rgb\((\d+),\s*(\d+),\s*(\d+)\)$/);
    if(match) return '#'+match.slice(1).map(n=>Number(n).toString(16).padStart(2,'0')).join('');
  };
  const fill=cssColor(cs.fill),stroke=cssColor(cs.stroke);
  if (!fill||!stroke||cs.strokeDasharray!=='none'||cs.vectorEffect!=='none'||
      +cs.fillOpacity!==1||+cs.strokeOpacity!==1||cs.visibility!=='visible'||cs.display==='none') return;
  const m=el.getCTM();
  if(!m)return;
  const xScale=Math.hypot(m.a*sx,m.b*sy),yScale=Math.hypot(m.c*sx,m.d*sy);
  if(!xScale||!yScale||Math.abs(m.a*m.c*sx*sx+m.b*m.d*sy*sy)>xScale*yScale*.00001)return;
  const rotation=Math.atan2(m.b*sy,m.a*sx)*180/Math.PI;
  const map=(x,y)=>({x:o.x+(m.a*x+m.c*y+m.e-o.view[0])*sx,y:o.y+(m.b*x+m.d*y+m.f-o.view[1])*sy});
  const b=el.getBBox(),c=map(b.x+b.width/2,b.y+b.height/2);
  const w=xScale*b.width,h=yScale*b.height;
  const strokeWidth=stroke==='none'?0:parseFloat(cs.strokeWidth)*xScale;
  if(strokeWidth&&Math.abs(xScale-yScale)>xScale*.0001)return;
  let opacity=o.opacity;
  for(let n=el;n!==svg;n=n.parentNode)opacity*=+getComputedStyle(n).opacity;
  const fields={fill,stroke,strokeWidth,opacity,x:c.x-w/2,y:c.y-h/2,w,h,angle:rotation};
  let type=tag;
  if (tag==='circle')type='ellipse';
  if(tag==='line') {
    if(!strokeWidth)return;
    const a=map(el.x1.baseVal.value,el.y1.baseVal.value),z=map(el.x2.baseVal.value,el.y2.baseVal.value);
    Object.assign(fields,lineBetween(a,z));
  } else if(tag==='polygon'||tag==='polyline') {
    if(tag==='polyline'&&fill!=='none')return;
    if(tag==='polyline')type='path';
    const points=Array.from(el.points,p=>map(p.x,p.y));
    if(points.length<2)return;
    Object.assign(fields,pointsShape(points));
  } else if(tag==='text') {
    if(el.children.length||strokeWidth||cs.writingMode!=='horizontal-tb'||m.a*m.d<m.c*m.b)return;
    const size=parseFloat(cs.fontSize)*yScale;
    if(!(size>0))return;
    Object.assign(fields,{text:el.textContent,size,bold:Number(cs.fontWeight)>=600});
  }
  const name=part.id.replace(/^sf_local_/,'')||fields.text||names[type];
  return create(type,o.layer,{...fields,name});
}
function measureMarkup(markup,part,o,sx,sy) {
  const svg=document.createElementNS(ns,'svg');
  svg.style.cssText='position:fixed;left:-200vw;opacity:0;pointer-events:none;font-family:Arial,sans-serif';
  svg.setAttribute('width',o.view[2]);
  svg.setAttribute('height',o.view[3]);
  svg.innerHTML=markup;
  document.body.append(svg);
  try {return [svg.getBBox(),nativeShape(svg,part,o,sx,sy)];} finally {svg.remove();}
}
export function importLayers(art,frame,measure=measureLayerParts) {
  const layers=[],objects=[];
  const [vx,vy,vw,vh]=art.view,sx=frame.w/vw,sy=frame.h/vh;
  const parts=art.layers.flatMap(layer=>layer.parts);
  const boxes=measure(parts,art.view);
  let i=0;
  for(const {parts,...layer} of art.layers){
    layers.push(layer);
    for(const part of parts){
      const b=boxes[i++]||{},x=Number.isFinite(b.x)?b.x:vx,y=Number.isFinite(b.y)?b.y:vy;
      // Round-capped paths can be a single point. Keep the transform invertible without adding a second page.
      const bw=b.width===0?.0001:b.width||vw,bh=b.height===0?.0001:b.height||vh;
      const lineAxis=b.width>0&&b.height===0?'x':b.height>0&&b.width===0?'y':undefined;
      objects.push(create('art',layer.id,{name:part.name,slot:part.slot,inkOnly:true,lineAxis,markup:part.markup,
        view:[x,y,bw,bh],x:frame.x+(x-vx)*sx,y:frame.y+(y-vy)*sy,w:bw*sx,h:bh*sy,strokeWidth:0}));
    }
  }
  return {layers,objects};
}
function measureLayerParts(parts,view){
  const svg=document.createElementNS(ns,'svg');
  svg.style.cssText='position:fixed;left:-200vw;opacity:0;pointer-events:none;font-family:Arial,sans-serif';
  svg.setAttribute('width',view[2]);svg.setAttribute('height',view[3]);
  svg.innerHTML=parts.map((p,i)=>'<g>'+p.markup.replaceAll('sf_local_','measure'+i+'_')+'</g>').join('');
  document.body.append(svg);
  try{return [...svg.children].map(g=>g.getBBox());}finally{svg.remove();}
}
export function separateArt(o) {
  const root=parseXml('<svg '+nsHeader+'>'+o.markup+'</svg>');
  let parent=root,parts=[];
  do {
    parts=Array.from(parent.children).filter(el=>drawable.has(el.localName));
    if (parts.length!==1 || !['g','svg'].includes(parts[0].localName)) break;
    parent=parts[0];
  } while (true);
  if (!parts.length) throw Error('This vector has no more groups to separate.');
  if (parts.length>1500) throw Error('This group has more than 1,500 parts. Simplify the SVG first.');
  const [x,y,w,h]=o.view,sx=o.w/w,sy=o.h/h;
  const anchor=document.createComment('part');
  parent.insertBefore(anchor,parts[0]);
  parts.forEach(p=>p.remove());
  const template=root.innerHTML;
  if (template.length*parts.length>20000000) throw Error('Too many shared SVG definitions to ungroup.');
  const objects=[];
  for(const part of parts) {
    const markup=template.replace('<!--part-->',()=>part.outerHTML);
    const [b,native]=measureMarkup(markup,part,o,sx,sy);
    if(native){native.slot=o.slot;objects.push(native);continue;}
    if(parts.length===1)throw Error('This vector has no more editable groups.');
    if (!b.width&&!b.height) continue;
    const bw=b.width||.001,bh=b.height||.001;
    objects.push(create('art',o.layer,{markup,slot:o.slot,inkOnly:o.inkOnly,name:part.id?.replace(/^sf_local_/,'')||'SVG '+part.localName,
      view:[b.x,b.y,bw,bh],x:o.x+(b.x-x)*sx,y:o.y+(b.y-y)*sy,w:bw*sx,h:bh*sy,opacity:o.opacity,strokeWidth:0}));
  }
  if (!objects.length) throw Error('No visible parts to separate.');
  return objects;
}
const color=v=>typeof v==='string'&&/^(#[\da-f]{6}|none)$/i.test(v);
const idOK=v=>typeof v==='string'&&/^f\d{2,32}$/.test(v);
function check(ok) { if (!ok) throw Error('Invalid or unsupported SVGFloor project.'); }
export function readProject(text) {
  const data=JSON.parse(text);
  check(data.version===1 && Array.isArray(data.layers) && data.layers.length && Array.isArray(data.objects));
  const doc=blank(String(data.name).slice(0,100),number(data.scale,1,100000),data.unit);
  check(Object.hasOwn(units,data.unit));
  doc.grid=number(data.grid,.00001,100000);
  for(const opt of ['showGrid','snapGrid','snapObjects']) doc[opt]=Boolean(data[opt]);
  for(const opt of ['showGuides','snapGuides','lockGuides'])if(data[opt]!=null)doc[opt]=Boolean(data[opt]);
  if(data.guides){
    check(Array.isArray(data.guides));
    doc.guides=data.guides.map(g=>{
      check(['x','y'].includes(g.axis));
      return {id:uid(),axis:g.axis,pos:number(g.pos,-1e10,1e10)};
    });
  }
  const ids=new Set();
  doc.layers=data.layers.map(l=>{
    check(idOK(l.id)&&!ids.has(l.id)&&color(l.color));ids.add(l.id);
    const layer={id:l.id,name:String(l.name).slice(0,240),color:l.color,locked:!!l.locked,hidden:!!l.hidden};
    if(l.parent!==undefined){check(ids.has(l.parent)&&l.parent!==l.id);layer.parent=l.parent;}
    return layer;
  });
  doc.layers.forEach(l=>ancestry(doc.layers,l));
  if(data.sourceInfo){
    doc.sourceInfo={};
    for(const key of ['title','desc','metadata'])if(data.sourceInfo[key])doc.sourceInfo[key]=String(data.sourceInfo[key]).slice(0,4000);
  }
  if(data.sheet)doc.sheet={x:number(data.sheet.x),y:number(data.sheet.y),w:number(data.sheet.w,.000001,1e8),h:number(data.sheet.h,.000001,1e8)};
  if(data.sheet?.bleed){
    check(Array.isArray(data.sheet.bleed)&&data.sheet.bleed.length===4);
    doc.sheet.bleed=data.sheet.bleed.map(n=>number(n,0,1e10));
  }
  const cleanItem=(o,depth=0)=>{
    check(depth<40&&Object.hasOwn(names,o.type)&&typeof o.type==='string'&&color(o.fill)&&color(o.stroke));
    if (!depth) check(ids.has(o.layer));
    const a=create(o.type,o.layer,{name:String(o.name).slice(0,180),fill:o.fill,stroke:o.stroke,flipX:!!o.flipX,flipY:!!o.flipY,showArea:!!o.showArea,showDimensions:!!o.showDimensions});
    for (const key of ['x','y','w','h','angle','opacity','strokeWidth','size','offset','area','baseW','baseH']) {
      if(o[key]!==undefined) a[key]=number(o[key],-1e10,1e10);
    }
    check(a.w>=0 && a.h>=0 && a.opacity>=0 && a.opacity<=1 && a.strokeWidth>=0);
    if(o.sides){
      a.sides={};
      for(const [side,unit] of Object.entries(o.sides)){
        check(Object.hasOwn(sideNames,side)&&typeof unit==='string'&&(unit==='auto'||Object.hasOwn(units,unit)));
        a.sides[side]=unit;
      }
      a.showDimensions=Object.keys(a.sides).length>0;
    }
    for(const key of ['unit','areaUnit'])if(o[key]){check(typeof o[key]==='string'&&Object.hasOwn(units,o[key]));a[key]=o[key];}
    if(o.dimSize!=null)a.dimSize=number(o.dimSize,.000001,1e8);
    if(Number.isSafeInteger(o.slot)&&o.slot>=0)a.slot=o.slot;
    if(o.inkOnly)a.inkOnly=true;
    if(o.lineAxis==='x'||o.lineAxis==='y')a.lineAxis=o.lineAxis;
    if(o.setId&&idOK(o.setId)){a.setId=o.setId;a.setName=String(o.setName).slice(0,180);}
    if(o.evenodd)a.evenodd=true;
    for(const key of ['fillOpacity','strokeOpacity'])if(o[key]!=null)a[key]=number(o[key],0,1);
    if(o.cap){check(['butt','round','square'].includes(o.cap));a.cap=o.cap;}
    if(o.join){check(['round','miter','bevel'].includes(o.join));a.join=o.join;}
    if(o.dash){check(Array.isArray(o.dash)&&o.dash.length<=128);a.dash=o.dash.map(n=>number(n,0,1e10));}
    for(const key of ['rx','ry'])if(o[key]!=null)a[key]=number(o[key],0,1e10);
    if(o.type==='text'){
      a.text=String(o.text).slice(0,500);a.bold=!!o.bold;
      if(o.anchor){check(['start','middle','end'].includes(o.anchor));a.anchor=o.anchor;}
      if(o.fontFamily){check(validFamily(o.fontFamily));a.fontFamily=o.fontFamily;}
      if(o.sourceSize!=null)a.sourceSize=number(o.sourceSize,1e-10,1e10);
      if(o.tracking!=null)a.tracking=number(o.tracking,-1000,1000);
    }
    if(o.type==='symbol'){check(Object.hasOwn(symbols,o.symbol));a.symbol=String(o.symbol);}
    if(o.type==='path'&&o.d){
      check(validPath(o.d)&&Array.isArray(o.view)&&o.view.length===4&&o.view.every(Number.isFinite)&&o.view[2]>0&&o.view[3]>0);
      pathCommands(o.d);a.d=o.d;a.view=o.view;
    }else if (['path','polygon'].includes(o.type)) {
      check(Array.isArray(o.points)&&o.points.length>1);
      a.points=o.points.map(p=>[number(p[0]),number(p[1])]);
    }
    if(o.type==='art') {
      check(Array.isArray(o.view)&&o.view.length===4&&o.view.every(Number.isFinite)&&o.view[2]>0&&o.view[3]>0);
      check(o.view.every(n=>Math.abs(n)<1e15)&&o.view[2]>=1e-12&&o.view[3]>=1e-12);
      a.view=o.view;
      a.markup=sanitize(parseXml('<svg '+nsHeader+'>'+o.markup+'</svg>')).markup;
    }
    if(o.type==='group') {
      check(Array.isArray(o.children)&&a.baseW>0&&a.baseH>0);
      a.children=o.children.map(child=>cleanItem(child,depth+1));
    }
    return a;
  };
  doc.objects=data.objects.map(o=>cleanItem(o));
  return doc;
}

export function download(data,type,name) {
  const url=URL.createObjectURL(data instanceof Blob?data:new Blob([data],{type}));
  const a=document.createElement('a');
  a.href=url;
  a.download=name.replace(/[\\/:*?"<>|]/g,'_');
  document.body.append(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),20000);
}
export async function makePNG({svg,width,height},name) {
  const img=new Image(),url=URL.createObjectURL(new Blob([svg],{type:'image/svg+xml'}));
  try {
    img.src=url;await img.decode();
    const canvas=document.createElement('canvas'),k=4096/Math.max(width,height);
    canvas.width=Math.max(1,Math.round(width*k));canvas.height=Math.max(1,Math.round(height*k));
    const ctx=canvas.getContext('2d');
    ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height);
    const blob=await new Promise(resolve=>canvas.toBlob(resolve));
    if (!blob) throw Error('Image export failed.');
    download(blob,'image/png',name+'.png');
  } finally {URL.revokeObjectURL(url);}
}
export function printPlan({svg,mmW,mmH}) {
  const div=document.createElement('div');
  div.id='print';div.style.display='none';
  div.innerHTML='<style>@page{size:'+mmW+'mm '+mmH+'mm;margin:0}</style>'+svg;
  document.body.append(div);
  window.addEventListener('afterprint',()=>div.remove(),{once:true});
  window.print();
}

let dbPromise;
export async function store(op,value) {
  if (!dbPromise) dbPromise=new Promise((resolve,reject)=>{
    const req=indexedDB.open('svgfloor-plans',1);
    req.onupgradeneeded=()=>req.result.createObjectStore('plans',{keyPath:'id'});
    req.onsuccess=()=>resolve(req.result);
    req.onerror=()=>reject(req.error);
  });
  const db=await dbPromise;
  return new Promise((resolve,reject)=>{
    const tx=db.transaction('plans',['get','getAll'].includes(op)?'readonly':'readwrite');
    const req=tx.objectStore('plans')[op](value);
    tx.oncomplete=()=>resolve(req.result);
    tx.onabort=()=>reject(tx.error);
    tx.onerror=()=>reject(tx.error);
  });
}

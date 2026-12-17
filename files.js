import {blank,create,uid,names,units,number,esc} from './geometry.js';
import {symbols} from './symbols.js';
import {ns,nsHeader} from './render.js';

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
function sanitize(svg) {
  const rules=styleRules(svg);
  let stripped=false;
  function clean(el,depth=0) {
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
    for (const child of el.childNodes) {
      if (child.nodeType===1) markup+=clean(child,depth+1);
      else if (['text','tspan'].includes(tag) && child.nodeType===3) markup+=esc(child.textContent);
    }
    return markup+'</'+out+'>';
  }
  const markup=clean(svg);
  if (!/<(rect|circle|ellipse|line|path|polyline|polygon|text|use)\b/.test(markup)) throw Error('No supported vector shapes found. Convert any images to paths first.');
  return {markup,stripped};
}
function physical(str) {
  const m=str?.trim().match(/^([+.\deE-]+)\s*(mm|cm|in|pt|px|pc|m)?$/i);
  if(!m || !isFinite(+m[1]) || +m[1]<=0) return 0;
  return +m[1]*({mm:1,cm:10,m:1000,in:25.4,pt:25.4/72,pc:25.4/6,px:25.4/96})[m[2]?.toLowerCase()||'px'];
}
export function readSVG(raw,scale) {
  const el=parseXml(raw),safe=sanitize(el);
  const w=physical(el.getAttribute('width')),h=physical(el.getAttribute('height'));
  let v=el.getAttribute('viewBox')?.trim().split(/[ ,\s]+/).map(Number);
  if (!v || v.length!==4 || !v.every(Number.isFinite) || !(v[2]>0 && v[3]>0)) v=[0,0,(w||210)*96/25.4,(h||148)*96/25.4];
  const s=+el.getAttribute('data-floor-scale');
  if (s>=1&&s<=100000) scale=s;
  const width=(w|| (h?h*v[2]/v[3]:v[2]*25.4/96))*scale/1000;
  const height=h?h*scale/1000:width*v[3]/v[2];
  return {...safe,view:v,width,height,scale};
}
function measureMarkup(markup) {
  const svg=document.createElementNS(ns,'svg');
  svg.style.cssText='position:fixed;left:-200vw;opacity:0;pointer-events:none';
  svg.innerHTML=markup;
  document.body.append(svg);
  try {return svg.getBBox();} finally {svg.remove();}
}
export function separateArt(o) {
  const root=parseXml('<svg '+nsHeader+'>'+o.markup+'</svg>');
  let parent=root,parts=[];
  do {
    parts=Array.from(parent.children).filter(el=>drawable.has(el.localName));
    if (parts.length!==1 || !['g','svg'].includes(parts[0].localName)) break;
    parent=parts[0];
  } while (true);
  if (parts.length<2) throw Error('This vector has no more groups to separate.');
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
    const b=measureMarkup(markup);
    if (!b.width&&!b.height) continue;
    const bw=b.width||.001,bh=b.height||.001;
    objects.push(create('art',o.layer,{markup,name:part.id?.replace(/^sf_local_/,'')||'SVG '+part.localName,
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
  const ids=new Set();
  doc.layers=data.layers.map(l=>{
    check(idOK(l.id)&&!ids.has(l.id)&&color(l.color));ids.add(l.id);
    return {id:l.id,name:String(l.name).slice(0,80),color:l.color,locked:!!l.locked,hidden:!!l.hidden};
  });
  const cleanItem=(o,depth=0)=>{
    check(depth<40&&Object.hasOwn(names,o.type)&&typeof o.type==='string'&&color(o.fill)&&color(o.stroke));
    if (!depth) check(ids.has(o.layer));
    const a=create(o.type,o.layer,{name:String(o.name).slice(0,100),fill:o.fill,stroke:o.stroke,flipX:!!o.flipX,flipY:!!o.flipY,showArea:!!o.showArea});
    for (const key of ['x','y','w','h','angle','opacity','strokeWidth','size','offset','area','baseW','baseH']) {
      if(o[key]!==undefined) a[key]=number(o[key],-1e10,1e10);
    }
    check(a.w>=0 && a.h>=0 && a.opacity>=0 && a.opacity<=1 && a.strokeWidth>=0);
    if(o.type==='text'){a.text=String(o.text).slice(0,500);a.bold=!!o.bold;}
    if(o.type==='symbol'){check(Object.hasOwn(symbols,o.symbol));a.symbol=String(o.symbol);}
    if (['path','polygon'].includes(o.type)) {
      check(Array.isArray(o.points)&&o.points.length>1);
      a.points=o.points.map(p=>[number(p[0]),number(p[1])]);
    }
    if(o.type==='art') {
      check(Array.isArray(o.view)&&o.view.length===4&&o.view.every(Number.isFinite)&&o.view[2]>0&&o.view[3]>0);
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

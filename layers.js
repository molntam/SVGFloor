import {uid,palette,esc} from './geometry.js?v=f175c62924';

export function ancestry(layers,layer) {
  const parents=[];
  while(layer?.parent) {
    layer=layers.find(l=>l.id===layer.parent);
    if(!layer||parents.includes(layer)||parents.length>=100)throw Error('Invalid layer hierarchy.');
    parents.push(layer);
  }
  return parents;
}
export function usable(layers,l) {
  return !!l && ![l,...ancestry(layers,l)].some(a=>a.hidden||a.locked);
}
export function subtree(layers,l) {
  return layers.filter(a=>a===l||ancestry(layers,a).includes(l));
}
export function moveLayer(layers,l,delta) {
  const siblings=layers.filter(a=>a.parent===l.parent),target=siblings[siblings.indexOf(l)+delta];
  if(!target)return layers;
  const branch=subtree(layers,l),other=subtree(layers,target),out=layers.filter(a=>!branch.includes(a));
  const i=delta<0?out.indexOf(target):out.indexOf(other.at(-1))+1;
  out.splice(i,0,...branch);
  return out;
}
export function paintTree(doc,leaf,branch) {
  const objects=new Map(),children=new Map();
  for(const a of doc.objects){
    if(!objects.has(a.layer))objects.set(a.layer,[]);
    objects.get(a.layer).push(a);
  }
  for(const l of [...doc.layers].reverse()){
    if(!children.has(l.parent))children.set(l.parent,[]);
    children.get(l.parent).push(l);
  }
  function visit(l){
    if(l.hidden)return [];
    const nested=children.get(l.id)||[],parts=[],own=objects.get(l.id)||[];
    const slots=Array.from({length:nested.length+1},()=>[]);
    for(const obj of own)slots[Math.min(obj.slot??nested.length,nested.length)].push(obj);
    slots.forEach((items,i)=>{
      for(const obj of items)parts.push(leaf(obj));
      if(nested[i])parts.push(...visit(nested[i]));
    });
    return [branch(l,parts)];
  }
  return (children.get(undefined)||[]).flatMap(visit);
}

const defs=new Set(['defs','mask','clipPath','symbol','linearGradient','radialGradient','pattern','marker']);
const container=n=>n.tag==='g'||n.tag==='svg';
function wrapper(n,layer=false) {
  const attrs=[...n.attrs].filter(([key])=>!layer||!['display','visibility'].includes(key));
  return '<'+n.tag+attrs.map(([k,v])=>' '+k+'="'+esc(v)+'"').join('')+'>';
}
function marked(n) {
  if(defs.has(n.tag))return false;
  n.hasLayers=n.children.map(marked).some(Boolean);
  return n.layer||n.hasLayers;
}
export function sourceScale(el,fallback) {
  const value=Number(el.getAttribute('data-floor-scale'));
  if(value>=1&&value<=100000)return value;
  for(const node of ['title','desc']){
    const text=el.querySelector(node)?.textContent||'';
    const match=text.match(/(?:^|\s|\()1\s*:\s*(\d+(?:[.,]\d+)?)(?![\d:])/);
    if(match){
      const n=Number(match[1].replace(',','.'));
      if(n>=1&&n<=100000)return n;
    }
  }
  return fallback;
}

// Keep ancestor transforms on the vector fragments, with visibility controlled by layer rows.
export function planLayers(root) {
  if(!marked(root)){
    let scope=root;
    for(;;){
      const content=scope.children.filter(n=>!defs.has(n.tag));
      if(content.length===1&&container(content[0])&&!content[0].name){scope=content[0];continue;}
      const named=content.filter(n=>container(n)&&n.name);
      if(!named.length)return [];
      for(const n of named)n.layer=true;
      marked(root);break;
    }
  }
  const layers=[],shared=[];
  function gather(n){
    for(const child of n.children) {
      if(defs.has(child.tag))shared.push(child.markup);
      else if(container(child))gather(child);
    }
  }
  gather(root);
  const resources=shared.length?'<defs>'+shared.join('')+'</defs>':'';
  function make(n,parent,name) {
    const l={id:uid(),name:(n.name||name||'Layer '+(layers.length+1)).slice(0,240),
      color:palette[layers.length%palette.length],hidden:n.attrs.get('display')==='none'||['hidden','collapse'].includes(n.attrs.get('visibility')),
      locked:!!n.locked,parts:[],children:[]};
    if(parent){l.parent=parent.id;parent.children.push(l);}
    layers.push(l);
    return l;
  }
  let serial=0;
  function collect(n,owner,head,tail,depth) {
    if(depth>100)throw Error('Too many nested layers.');
    const current=n.layer?make(n,owner):owner;
    const start=head+wrapper(n,n.layer),end='</'+n.tag+'>'+tail;
    let pending=[];
    function flush(){
      if(!pending.length)return;
      const label=pending.length===1&&container(pending[0])&&pending[0].name;
      const target=current||make({attrs:new Map()},null,label||'Artwork '+(++serial));
      for(const child of pending){child.layerId=target.id;child.slot=target.children.length;}
      const batch=pending.length>250?200:1;
      for(let i=0;i<pending.length;i+=batch){
        const nodes=pending.slice(i,i+batch),body=nodes.map(c=>c.markup).join('');
        const label=nodes.length===1?(nodes[0].name||'SVG '+nodes[0].tag):'Linework '+(i+1)+'–'+(i+nodes.length);
        const markup=start+body+end;
        target.parts.push({name:label.slice(0,180),slot:target.children.length,
          markup:(resources&&/url\(#|href="#/.test(markup)?resources:'')+markup});
      }
      pending=[];
    }
    for(const child of n.children){
      if(defs.has(child.tag))continue;
      if(child.layer||child.hasLayers){
        flush();collect(child,current,start,end,depth+1);
      }else pending.push(child);
    }
    flush();
  }
  collect(root,null,'','',0);
  const result=[];
  function append(l){
    const {children,...rest}=l;
    result.push(rest);
    children.reverse().forEach(append);
  }
  layers.filter(l=>!l.parent).reverse().forEach(append);
  if(result.reduce((sum,l)=>sum+l.parts.reduce((n,p)=>n+p.markup.length,0),0)>40000000)
    throw Error('This SVG has too many shared definitions. Import as a single vector instead.');
  return result;
}

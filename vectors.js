import {add,sub,center,rotate,create,uid,bounds,lineBetween,pointsShape} from './geometry.js?v=f175c62924';

export function pathCommands(d) {
  const tokens=d.match(/[a-z]|[-+]?(?:\d*\.\d+|\d+\.?\d*)(?:[eE][+-]?\d+)?/gi)||[];
  const result=[];
  let i=0,cmd='',x=0,y=0,mx=0,my=0;
  while(i<tokens.length){
    if(/^[a-z]$/i.test(tokens[i]))cmd=tokens[i++];
    const key=cmd.toUpperCase(),rel=key!==cmd;
    if(key==='Z'){result.push(['Z']);x=mx;y=my;cmd='';continue;}
    const size={M:2,L:2,H:1,V:1,C:6}[key];
    if(!size||i+size>tokens.length)throw Error('Unsupported path segment.');
    const n=tokens.slice(i,i+size).map(Number);i+=size;
    if(!n.every(Number.isFinite))throw Error('Invalid path coordinate.');
    if(rel)n.forEach((v,j)=>n[j]=v+(key==='V'||j%2?y:x));
    if(key==='V')n.unshift(x);
    if(key==='H')n.push(y);
    x=n.at(-2);y=n.at(-1);
    if(key==='M'){mx=x;my=y;cmd=rel?'l':'L';}
    result.push([key==='H'||key==='V'?'L':key,...n]);
  }
  if(result[0]?.[0]!=='M')throw Error('A path must begin with a move.');
  return result;
}
function extrema(a,b,c,d){
  const A=-a+3*b-3*c+d,B=2*(a-2*b+c),C=b-a;
  const root=Math.sqrt(B*B-4*A*C);
  const ts=Math.abs(A)<1e-12?[-C/B]:[(-B+root)/(2*A),(-B-root)/(2*A)];
  return ts.filter(t=>t>0&&t<1).map(t=>a*(1-t)**3+3*b*t*(1-t)**2+3*c*t*t*(1-t)+d*t**3);
}
export function pathBounds(commands) {
  let x=0,y=0,mx=0,my=0,left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity;
  for(const c of commands){
    if(c[0]==='Z'){x=mx;y=my;continue;}
    if(c[0]==='C'){
      const xs=extrema(x,c[1],c[3],c[5]),ys=extrema(y,c[2],c[4],c[6]);
      left=Math.min(left,...xs);right=Math.max(right,...xs);
      top=Math.min(top,...ys);bottom=Math.max(bottom,...ys);
    }
    x=c.at(-2);y=c.at(-1);
    if(c[0]==='M'){mx=x;my=y;}
    left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);
  }
  return {x:left,y:top,w:right-left,h:bottom-top};
}
const anchorRatio=o=>o.anchor==='start'?0:o.anchor==='end'?1:.5;
export function labelAnchor(o) {
  const offset={x:o.w*(anchorRatio(o)-.5),y:o.size*(o.area!=null?-.3:.35)};
  return add(center(o),rotate(offset,{x:0,y:0},o.angle));
}
let context;
export function textWidth(o) {
  const str=o.text.replace(/\s+/g,' ');
  let width=str.length*.58;
  if(typeof document!=='undefined'){
    context??=document.createElement('canvas').getContext('2d');
    context.font=(o.bold?'700 ':'400 ')+'100px '+(o.fontFamily||'Arial, Helvetica, sans-serif');
    width=context.measureText(str).width/100;
  }
  return Math.max(.02,width+str.length*(o.tracking||0))*o.size;
}
export function editLabel(o,changes,anchor=labelAnchor(o),measure=textWidth){
  Object.assign(o,changes);
  o.name=o.text.slice(0,120);
  o.w=Math.max(measure(o),o.area!=null?2.4:0);
  o.h=o.size*(o.area!=null?2.35:1.25);
  const delta=sub(anchor,labelAnchor(o));
  o.x+=delta.x;o.y+=delta.y;
  return o;
}
function requireValue(ok){
  if(!ok)throw Error('Keep as SVG artwork to preserve this effect.');
}
function numeric(value) {
  const n=Number(String(value).replace(/px$/,''));
  requireValue(Number.isFinite(n)&&Math.abs(n)<1e10);
  return n;
}
function transform(m,value){
  let [a,b,c,d,e,f]=m;
  const rest=(value||'').replace(/([a-z]+)\s*\(([^()]*)\)/gi,(_,op,raw)=>{
    const args=raw.trim().split(/[ ,\s]+/).map(numeric),[x,y=0,z=0]=args;
    let u=1,v=0,w=0,t=1,p=0,q=0;
    if(op==='translate'){p=x;q=y;}
    else if(op==='scale'){u=x;t=args[1]??x;}
    else if(op==='rotate'){
      const r=x*Math.PI/180;
      u=t=Math.cos(r);v=Math.sin(r);w=-v;p=y*(1-u)+v*z;q=z*(1-u)-v*y;
    }else if(op==='matrix'&&args.length===6)[u,v,w,t,p,q]=args;
    else requireValue(false);
    [a,b,c,d,e,f]=[a*u+c*v,b*u+d*v,a*w+c*t,b*w+d*t,a*p+c*q+e,b*p+d*q+f];
    return '';
  });
  requireValue(!rest.replace(/[ ,\s]/g,''));
  return [a,b,c,d,e,f];
}
const color=v=>{
  if(v==='none')return v;
  if(/^#[a-f0-9]{3}$/i.test(v))return '#'+[...v.slice(1)].map(c=>c+c).join('');
  if(v==='black'||v==='white')return v==='black'?'#000000':'#ffffff';
  requireValue(/^#[a-f0-9]{6}$/i.test(v));
  return v;
};
const simple=new Set('id transform x y x1 y1 x2 y2 width height cx cy rx ry r points d fill fill-rule fill-opacity stroke stroke-width stroke-linecap stroke-linejoin stroke-dasharray stroke-opacity opacity font-size font-weight font-family letter-spacing text-anchor display visibility'.split(' '));
export const validFamily=value=>typeof value==='string'&&/^[\p{L}\p{N}\s._,'"+-]{1,160}$/u.test(value);
export const validPath=value=>typeof value==='string'&&/^[Mm][MmLlHhVvCcZzEe0-9.,+\s-]*$/.test(value);
export function editableSVG(root,layered) {
  const objects=[];
  const walk=(n,owner,m,parent,group)=>{
    if(n.layerId)owner={layer:n.layerId,slot:n.slot};
    const attrs=Object.fromEntries(n.attrs);
    requireValue(Object.keys(attrs).every(k=>simple.has(k)));
    if(!n.layer)requireValue(!attrs.display&&!attrs.visibility);
    const mat=transform(m,attrs.transform),style={...parent,...attrs};
    if(n.tag==='g'){
      requireValue(attrs.opacity==null||+attrs.opacity===1);
      const bundle=n!==root&&!n.layer&&!n.hasLayers&&n.name&&!group?{setId:uid(),setName:n.name.slice(0,180)}:group;
      for(const child of n.children)walk(child,owner,mat,style,bundle);
      return;
    }
    requireValue(!n.children.length&&(!layered||owner));
    const [a,b,c,d,e,f]=mat,k=Math.hypot(a,b),ky=Math.hypot(c,d);
    requireValue(k>0&&ky>0&&a*d-b*c>0&&Math.abs(a*c+b*d)<1e-8*k*ky);
    requireValue(n.tag==='path'||Math.abs(k-ky)<1e-7*k);
    const map=(x,y)=>({x:a*x+c*y+e,y:b*x+d*y+f});
    const angle=Math.atan2(b,a)*180/Math.PI;
    const value=(key,defaultValue=0)=>numeric(attrs[key]??defaultValue);
    const stroke=color(style.stroke||'none'),fill=n.tag==='line'?'none':color(style.fill||'#000000');
    const props={...owner,...group,angle,fill,stroke,strokeWidth:stroke==='none'?0:k*numeric(style['stroke-width']??1),
      opacity:value('opacity',1)};
    if(n.name)props.name=n.name.slice(0,180);
    if(style['fill-rule']==='evenodd')props.evenodd=true;
    if(style['fill-opacity'])props.fillOpacity=numeric(style['fill-opacity']);
    if(style['stroke-opacity'])props.strokeOpacity=numeric(style['stroke-opacity']);
    if(style['stroke-linecap']){
      requireValue(['butt','round','square'].includes(style['stroke-linecap']));
      props.cap=style['stroke-linecap'];
    }
    if(stroke!=='none'){
      props.join=style['stroke-linejoin']||'miter';
      requireValue(['miter','round','bevel'].includes(props.join));
    }
    if(style['stroke-dasharray']&&style['stroke-dasharray']!=='none'){
      props.dash=style['stroke-dasharray'].split(/[,\s]+/).map(v=>numeric(v)*k);
      requireValue(props.dash.length<=128&&props.dash.every(v=>v>=0));
    }
    const frame=(x,y,width,height)=>{
      const p=map(x+width/2,y+height/2),w=k*width,h=ky*height;
      return {x:p.x-w/2,y:p.y-h/2,w,h};
    };
    let type=n.tag;
    if(type==='text'){
      requireValue(n.text&&n.text.length<=500&&stroke==='none');
      const fontFamily=style['font-family']||'Arial, Helvetica, sans-serif',size=k*numeric(style['font-size']??16);
      const anchor=style['text-anchor']||'start',weight=style['font-weight']||'400';
      requireValue(validFamily(fontFamily)&&['start','middle','end'].includes(anchor)&&size>0);
      requireValue(['normal','400','bold','700'].includes(weight));
      const tracking=style['letter-spacing']&&style['letter-spacing']!=='normal'?numeric(style['letter-spacing'])*k/size:0;
      const label=create('text',props.layer,{...props,anchor,size,sourceSize:size/k,tracking,fontFamily,bold:weight==='bold'||weight==='700',text:n.text});
      objects.push(editLabel(label,{},map(value('x'),value('y'))));
      return;
    }else if(type==='rect'){
      Object.assign(props,frame(value('x'),value('y'),value('width'),value('height')));
      if(attrs.rx||attrs.ry){
        props.rx=k*value('rx',attrs.ry);props.ry=ky*value('ry',attrs.rx);
      }
    }else if(type==='circle'||type==='ellipse'){
      type='ellipse';
      const rx=value('rx',attrs.r),ry=value('ry',attrs.r);
      Object.assign(props,frame(value('cx')-rx,value('cy')-ry,2*rx,2*ry));
    }else if(type==='line'){
      Object.assign(props,lineBetween(map(value('x1'),value('y1')),map(value('x2'),value('y2'))));
    }else if(type==='polygon'||type==='polyline'){
      const raw=attrs.points.trim().split(/[ ,\s]+/).map(numeric),points=[];
      requireValue(raw.length>=4&&raw.length%2===0);
      for(let i=0;i<raw.length;i+=2)points.push(map(raw[i],raw[i+1]));
      if(type==='polyline')type='path';
      Object.assign(props,pointsShape(points));
    }else if(type==='path'){
      requireValue(validPath(attrs.d));
      const commands=pathCommands(attrs.d),bounds=pathBounds(commands);
      const {x,y,w,h}=bounds;
      if(commands.length===2&&commands[1][0]==='L'&&(w||h)&&fill==='none'){
        type='line';
        Object.assign(props,lineBetween(...commands.map(([,x,y])=>map(x,y))));
      }else{
        const bw=w||1e-6,bh=h||1e-6;
        Object.assign(props,frame(x,y,bw,bh),{d:attrs.d,view:[x,y,bw,bh]});
        if(!h||!w)props.lineAxis=w?'x':'y';
      }
    }else requireValue(false);
    requireValue(props.w>=0&&props.h>=0);
    objects.push(create(type,props.layer,props));
  };
  try{walk(root,null,[1,0,0,1,0,0],{},null);}
  catch{return null;}
  return objects.length?objects:null;
}
export function sourceSheet(frame,objects) {
  const b=bounds(objects,true);
  return {...frame,bleed:[Math.max(0,frame.x-b.x),Math.max(0,frame.y-b.y),
    Math.max(0,b.x+b.w-frame.x-frame.w),Math.max(0,b.y+b.h-frame.y-frame.h)]};
}
export function placeEditable(art,frame,name) {
  const [vx,vy,vw,vh]=art.view,k=frame.w/vw;
  if(Math.abs(frame.h/vh/k-1)>.00001)throw Error('Use SVG artwork for non-uniform page scaling.');
  const layers=art.layers.length?art.layers.map(({parts,...l})=>l):[{id:uid(),name,color:'#4481ed'}];
  const objects=art.editable.map(item=>{
    const o={...item,id:uid(),layer:item.layer||layers[0].id};
    o.x=frame.x+(o.x-vx)*k;o.y=frame.y+(o.y-vy)*k;
    for(const key of ['w','h','size','strokeWidth','rx','ry'])if(o[key]!=null)o[key]*=k;
    if(o.dash)o.dash=o.dash.map(v=>v*k);
    return o;
  });
  return {layers,objects};
}

export function pointCommands(o){
  if(o.d)return pathCommands(o.d);
  return o.points.map(([x,y],i)=>[i?'L':'M',x*o.w,y*o.h]);
}
export function canvasPoint(o,x,y){
  if(o.d){
    const [vx,vy,vw,vh]=o.view;
    x=(x-vx)*o.w/vw;y=(y-vy)*o.h/vh;
  }
  return rotate({x:o.x+x,y:o.y+y},center(o),o.angle);
}
export function movePoint(o,index,key,point){
  const commands=pointCommands(o),local=sub(rotate(point,center(o),-o.angle),o);
  const [vx,vy,vw,vh]=o.view||[0,0,1,1],sx=o.d?o.w/vw:1,sy=o.d?o.h/vh:1;
  commands[index][key]=vx+local.x/sx;
  commands[index][key+1]=vy+local.y/sy;
  const b=pathBounds(commands);
  const w=(b.w||1e-6)*sx,h=(b.h||1e-6)*sy;
  const c=rotate({x:o.x+(b.x-vx)*sx+w/2,y:o.y+(b.y-vy)*sy+h/2},center(o),o.angle);
  const frame={x:c.x-w/2,y:c.y-h/2,w,h};
  if(!o.d)return {...frame,points:commands.map(([,x,y])=>[(x-b.x)/w,(y-b.y)/h])};
  return {...frame,view:[b.x,b.y,w/sx,h/sy],d:commands.map(c=>c.join(' ')).join(' '),
    lineAxis:b.w&&b.h?undefined:b.h?'y':'x'};
}

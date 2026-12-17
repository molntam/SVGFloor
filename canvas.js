import {pointCommands,canvasPoint,movePoint} from './vectors.js?v=c90b63f30e';
import {RulerGuides,snapGuides} from './guides.js?v=6f8619a932';
import {icon} from './icons.js?v=f067f74fa7';
import {$} from './ui.js?v=4838da515b';
import {angle,asUnit,add,sub,bounds,box,center,clamp,corners,create,distance,fitStep,isLinear,label,lineBetween,lineEnds,midpoint,normalize,pointsShape,rotate,round,units,vector} from './geometry.js?v=f175c62924';
import {drawing,gridMarkup,paintRuler,shape,transform,visible} from './render.js?v=969d917768';
import {furniture} from './symbols.js?v=fcb2d2accc';

const blue='#315eea';
const same=(a,b)=>a.x===b.x&&a.y===b.y;
const outline=(b,more='')=>`<rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" fill="none" stroke="${blue}" stroke-width="1.4" vector-effect="non-scaling-stroke" ${more}/>`;
const segment=(a,b,color=blue)=>`<path d="M${a.x} ${a.y}L${b.x} ${b.y}" fill="none" stroke="${color}" stroke-width="1.4" vector-effect="non-scaling-stroke"/>`;
const screen=()=>({w:$('#stage').clientWidth,h:$('#stage').clientHeight});
const constrain=(a,p,step=45)=>add(a,vector(distance(a,p),Math.round(angle(a,p)/step)*step));
const coords=(o)=>isLinear(o)?[...lineEnds(o),center(o)]:[...corners(o),center(o)];
export class Board {
  constructor(app) {
    this.app=app;this.el=$('#stage');this.v={x:0,y:0,z:1};this.fitted=true;
    this.drag=null;this.points=[];this.touches=new Map();this.guides=[];
    this.rulers=new RulerGuides(this);
    this.el.addEventListener('pointerdown',e=>this.down(e));
    this.el.addEventListener('pointermove',e=>this.move(e));
    this.el.addEventListener('pointerup',e=>this.up(e));
    this.el.addEventListener('pointercancel',e=>{this.touches.delete(e.pointerId);this.pinch=null;this.cancel();});
    this.el.addEventListener('pointerleave',()=>{if(!this.drag){this.preview=null;this.guides=[];this.overlay();}});
    this.el.addEventListener('contextmenu',e=>{
      e.preventDefault();
      if(this.points.length){this.endPath();return;}
      this.app.context(e,e.target.closest('[data-id]')?.dataset.id);
    });
    this.el.addEventListener('dblclick',e=>{
      if(this.app.tool==='path') {this.endPath();return;}
      const target=document.elementFromPoint(e.clientX,e.clientY)||e.target;
      const o=this.objectAt({target})||this.objectAt(e);
      if (this.app.tool==='select'&&o&&this.app.editable(o)){
        const side=target.closest('[data-side]')?.dataset.side;
        if(side)this.app.unitMenu(o,side,e);
        else if(['path','polygon'].includes(o.type)){this.app.select([o.id]);this.app.run('editPoints');}
        else this.app.exact(o.type,o,o);
      }
    });
    this.el.addEventListener('wheel',e=>{
      e.preventDefault();
      const p=this.local(e);
      this.zoom(this.v.z*Math.exp(-clamp(e.deltaY*(e.deltaMode===1?16:1),-300,300)*(e.ctrlKey?.008:.0016)),p);
    },{passive:false});
    new ResizeObserver(()=>{if(this.fitted)this.fit();else this.updateView();}).observe(this.el);
  }
  get d(){return this.app.d;}
  get k(){return 10000*this.v.z/this.d.scale;}
  local(e){const r=this.el.getBoundingClientRect();return {x:e.clientX-r.left,y:e.clientY-r.top};}
  toWorld(t){return {x:(t.x-this.v.x)/this.k,y:(t.y-this.v.y)/this.k};}
  toScreen(t){return add(this.v,{x:t.x*this.k,y:t.y*this.k});}
  middle(){const {w,h}=screen();return {x:w/2,y:h/2};}
  objectAt(e) {const id=e.target.closest('[data-id]')?.dataset.id;return id&&this.d.objects.find(o=>o.id===id);}
  fit(){
    const a=visible(this.d), b=bounds(a,true),{w,h}=screen(),small=innerWidth<=700;
    const left=small?20:Math.min(104,w*.125),right=small?20:Math.min(51,w*.065);
    const top=small?87:Math.min(h*.07,52),bottom=small?86:Math.min(h*.115,89);
    const k=clamp(Math.min((w-left-right)/(b.w||1),(h-top-bottom)/(b.h||1)),.0001,20000);
    this.v={x:(w+left-right)/2-center(b).x*k,y:(h+top-bottom)/2-center(b).y*k,z:k*this.d.scale/10000};
    this.fitted=true;this.updateView();
  }
  focusObject(o){
    const c=center(o),p=this.middle(),b=bounds([o]),{w,h}=screen();
    const k=clamp(Math.min(w*.62/(b.w||1),h*.55/(b.h||1),32/(o.size||.25)),.0001,20000);
    this.v={x:p.x-c.x*k,y:p.y-c.y*k,z:k*this.d.scale/10000};
    this.fitted=false;this.updateView();
  }
  zoom(z,p=this.middle()) {
    const world=this.toWorld(p);
    this.v.z=clamp(z,this.d.scale*1e-8,2*this.d.scale);
    this.v.x=p.x-world.x*this.k;this.v.y=p.y-world.y*this.k;
    this.fitted=false;this.updateView();
  }
  reScale(before) {
    const m=this.middle(), ratio=before/this.d.scale;
    this.v.x=m.x+(this.v.x-m.x)*ratio;this.v.y=m.y+(this.v.y-m.y)*ratio;this.fitted=false;
    this.updateView();
  }
  updateView(){
    const {x,y,z}=this.v,k=this.k,d=this.d,unit=d.unit;
    const tr=`translate(${x} ${y}) scale(${k})`;
    $('#drawing').setAttribute('transform',tr);
    $('#overlay').setAttribute('transform',tr);
    const markup=gridMarkup(d,this.v,k);
    $('#gridDef').innerHTML=markup;
    $('#paper').setAttribute('fill',markup?'url(#grid)':'transparent');
    paintRuler($('#rulerX'),false,x,k,unit);paintRuler($('#rulerY'),true,y,k,unit);
    $('#origin').textContent=unit;
    $('#zoomValue').innerHTML=round(100*z,z<.1?2:0)+'%'+icon('ChevronDown',13);
    $('#scaleValue').innerHTML='1:'+d.scale+icon('ChevronDown',13);
    const step=fitStep(43/k*units[unit])/units[unit];
    $('#scaleBar').textContent=asUnit(step,unit)+' '+unit;
    $('#scaleBar').style.width=step*k+'px';
    this.rulers.render();this.overlay();
  }
  render(edited){
    const node=edited&&$('#drawing [data-id="'+edited.id+'"]');
    if(node){
      node.setAttribute('transform',transform(edited));
      node.setAttribute('opacity',edited.opacity);
      node.innerHTML=shape(edited,this.d.unit,true);
    }else $('#drawing').innerHTML=drawing(this.d,true);
    this.overlay();this.cursor();
  }
  cursor(){
    const tool=this.app.tool;
    this.rulers.render();
    this.el.style.cursor=this.drag?.kind==='pan'?'grabbing':this.space||tool==='hand'?'grab':tool==='select'?'default':tool==='text'?'text':'crosshair';
  }
  snap(p,noSnap=false,exclude=[],offsets=[{x:0,y:0}]) {
    const doc=this.d;
    this.guides=[];
    if(noSnap)return p;
    const out={...p};
    if(doc.snapGrid) for(const key of ['x','y']) out[key]=round(Math.round(p[key]/doc.grid)*doc.grid);
    if(doc.snapObjects){
      const limit=Math.min(7/this.k,doc.snapGrid?doc.grid*.48:Infinity),best={x:limit,y:limit};
      const targets=this.targets||visible(doc).filter(o=>!exclude.includes(o.id)).flatMap(coords);
      for(const q of targets) for(const a of offsets) for(const key of ['x','y']){
        const delta=Math.abs(q[key]-a[key]-p[key]);
        if(delta<best[key]){
          best[key]=delta;out[key]=q[key]-a[key];
          this.guides[key]={from:q,to:add(out,a)};
        }
      }
    }
    return snapGuides(doc,p,out,offsets,this.k);
  }
  handle(p,id,cursor='move',roundHandle=false) {
    const n=(matchMedia('(pointer:coarse)').matches?6:4)/this.k;
    return `<g data-handle="${id}" style="cursor:${cursor};pointer-events:fill">
      <circle cx="${p.x}" cy="${p.y}" r="${n*2}" fill="transparent" stroke="none" stroke-width="0"/>
      <rect x="${p.x-n}" y="${p.y-n}" width="${n*2}" height="${n*2}" rx="${roundHandle?n:1/this.k}" fill="white" stroke="${blue}" stroke-width="1.5" vector-effect="non-scaling-stroke"/></g>`;
  }
  pointHandles(o){
    const {w,h}=screen(),controls=[],nodes=[];
    let last;
    for(const [i,cmd] of pointCommands(o).entries()){
      if(cmd[0]==='Z')continue;
      const end=canvasPoint(o,cmd.at(-2),cmd.at(-1));
      for(let j=1;j<cmd.length;j+=2){
        const p=canvasPoint(o,cmd[j],cmd[j+1]),v=this.toScreen(p);
        if(v.x<-12||v.y<-12||v.x>w+12||v.y>h+12)continue;
        if(j===cmd.length-2)nodes.push(this.handle(p,'point:'+i+':'+j));
        else controls.push(segment(j===1?last:end,p)+this.handle(p,'point:'+i+':'+j,'move',true));
      }
      last=end;
    }
    return controls.join('')+nodes.join('');
  }
  overlay(){
    const k=this.k,selected=this.app.chosen,drag=this.drag;
    let html='';
    const editable=this.app.tool==='select'&&!this.space;
    if(editable && selected.length===1){
      const o=selected[0];
      if(o.id===this.pointId)html+=this.pointHandles(o);
      else if(isLinear(o)){
        const [a,b]=lineEnds(o);
        html+=segment(a,b)+this.handle(a,'a')+this.handle(b,'b');
        if(o.type==='dimension') html+=this.handle(add(center(o),vector(o.offset||0,o.angle+90)),'offset','move',true);
      } else {
        const c=center(o),ps=corners(o),top=o.showDimensions?ps[1]:midpoint(ps[0],ps[1]);
        const rot=add(top,vector(25/k,o.angle-(o.showDimensions?42:90)));
        html+=outline(o,`transform="rotate(${o.angle} ${c.x} ${c.y})"`);
        html+=segment(top,rot)+this.handle(rot,'rotate','grab',true);
        ps.forEach((p,i)=>{
          const dir=['nwse','nesw'][i%2]+'-resize';
          html+=this.handle(p,['nw','ne','se','sw'][i],dir);
          if(o.type!=='group' && o.type!=='text' && distance(p,ps[(i+1)%4])*k>42)
            html+=this.handle(midpoint(p,ps[(i+1)%4]),['n','e','s','w'][i],i%2?'ew-resize':'ns-resize');
        });
      }
    } else if(editable && selected.length>1) {
      html+=outline(bounds(selected));
      for(const o of selected) html+=outline(bounds([o],true),'stroke-dasharray="4 3"');
    }
    if(drag?.kind==='marquee'&&drag.moved) html+=outline(box([drag.raw,drag.end])).replace('fill="none"','fill="#315eea14"');
    if(this.preview) html+=`<g opacity=".8" transform="${transform(this.preview)}">${shape(this.preview,this.d.unit)}</g>`;
    if(this.points.length){
      const pts=this.points.concat(this.hover||[]);
      html+=`<polyline points="${pts.map(p=>p.x+','+p.y).join(' ')}" fill="none" stroke="${blue}" stroke-width="${2/k}"/>`;
      this.points.forEach(p=>{html+=`<circle cx="${p.x}" cy="${p.y}" r="${3/k}" fill="white" stroke="${blue}" stroke-width="${1.5/k}"/>`;});
    }
    for (const key of ['x','y']) if(this.guides[key]) {
      const {from,to}=this.guides[key];
      html+=segment(from,to,'#ee6798').replace('stroke-width="1.4"','stroke-dasharray="4 3" stroke-width="1"');
    }
    $('#overlay').innerHTML=html;$('#overlay').style.pointerEvents='none';
  }
  info(p,text){
    const t=$('#readout'),{w,h}=screen();
    t.hidden=!text;t.textContent=text;
    t.style.left=clamp(p.x+15,3,w-t.offsetWidth-5)+'px';t.style.top=clamp(p.y+14,3,h-36)+'px';
  }
  clear(){
    this.drag=null;this.preview=null;this.guides=[];this.targets=null;
    $('#readout').hidden=true;this.cursor();this.overlay();
  }
  cancel(){
    if(this.drag?.before) this.drag.before.forEach(o=>Object.assign(this.d.objects.find(a=>a.id===o.id)||{},o));
    const redraw=!!this.drag?.before;
    this.pointId=null;this.points=[];this.hover=null;this.clear();if(redraw)this.render();
  }
  down(e) {
    if(e.button===2 || this.pinch) return;
    const p=this.local(e),raw=this.toWorld(p),app=this.app;
    if(app.tool==='text'&&e.button===0&&!this.space){
      const target=document.elementsFromPoint(e.clientX,e.clientY).find(n=>n.closest('[data-label]'));
      const label=target&&this.objectAt({target});
      if(label?.type==='text'&&app.editable(label)){
        e.preventDefault();app.use('select');app.exact('text',label,label);return;
      }
    }
    this.el.focus({preventScroll:true});this.el.setPointerCapture(e.pointerId);
    if(e.pointerType==='touch'){
      this.touches.set(e.pointerId,p);
      if(this.touches.size===2){
        this.cancel();
        const [a,b]=this.touches.values();
        this.pinch={distance:distance(a,b)||1,z:this.v.z,world:this.toWorld(midpoint(a,b))};return;
      }
    }
    const tool=app.tool, hit=this.objectAt(e),handle=e.target.closest('[data-handle]')?.dataset.handle;
    let drag={p,raw,start:raw,end:raw,id:e.pointerId};
    if(e.button===1||this.space||tool==='hand') Object.assign(drag,{kind:'pan',view:{...this.v}});
    else if(tool==='select'){
      if(handle&&app.chosen.length===1) Object.assign(drag,{kind:'handle',handle});
      else if(hit&&app.editable(hit)) {
        if(e.shiftKey && app.ids.includes(hit.id)){app.select(app.ids.filter(i=>i!==hit.id));return;}
        if(!app.ids.includes(hit.id))app.select(e.shiftKey?[...app.ids,hit.id]:[hit.id]);
        drag.kind='move';drag.alt=e.altKey;
      } else {
        if(!e.shiftKey)app.select([]);
        Object.assign(drag,{kind:'marquee',existing:app.ids});
      }
      if(['handle','move'].includes(drag.kind)){
        drag.before=structuredClone(app.chosen);
        const ids=new Set(app.ids);
        this.targets=visible(this.d).filter(o=>!ids.has(o.id)).flatMap(coords);
        drag.b=bounds(drag.before);
      }
    } else {
      this.targets=tool==='calibrate'?[]:visible(this.d).flatMap(coords);
      drag.start=tool==='calibrate'?raw:this.snap(raw,e.altKey);
      drag.kind='draw';drag.tool=tool;
    }
    this.drag=drag;this.cursor();
  }
  move(e){
    const p=this.local(e),raw=this.toWorld(p),app=this.app,drag=this.drag;
    if(this.touches.has(e.pointerId))this.touches.set(e.pointerId,p);
    if(this.pinch){
      if(this.touches.size===2) {
        const [a,b]=this.touches.values(),mid=midpoint(a,b);
        this.v.z=clamp(this.pinch.z*distance(a,b)/this.pinch.distance,this.d.scale*1e-8,2*this.d.scale);
        this.v.x=mid.x-this.pinch.world.x*this.k;this.v.y=mid.y-this.pinch.world.y*this.k;
        this.fitted=false;this.updateView();
      }
      return;
    }
    if(!drag) {
      if(app.tool==='furniture'&&app.symbol){
        const q=this.snap(raw,e.altKey);
        this.preview=furniture(app.symbol,app.active,0,0);
        this.preview.x=q.x-this.preview.w/2;this.preview.y=q.y-this.preview.h/2;this.overlay();
      } else if(this.points.length){
        this.hover=app.tool==='calibrate'?raw:this.snap(raw,e.altKey);
        if(e.shiftKey)this.hover=constrain(this.points.at(-1),this.hover);
        this.info(p,label(distance(this.hover,this.points.at(-1)),this.d.unit));this.overlay();
      }
      return;
    }
    if(drag.id!==e.pointerId)return;
    if(!drag.moved && distance(p,drag.p)<3)return;
    drag.moved=true;drag.end=raw;
    if(drag.kind==='pan'){
      Object.assign(this.v,add(drag.view,sub(p,drag.p)));this.fitted=false;this.updateView();return;
    }
    if(drag.kind==='move'){
      let delta=sub(raw,drag.start);
      const b=drag.b,anchor={x:b.x,y:b.y};
      const offsets=coords(b).map(p=>sub(p,anchor));
      const q=this.snap(add(anchor,delta),e.altKey,app.ids,offsets);
      delta=sub(q,anchor);
      if(e.shiftKey)delta[Math.abs(delta.x)>Math.abs(delta.y)?'y':'x']=0;
      app.chosen.forEach((o,i)=>{
        const pt=add(drag.before[i],delta);
        Object.assign(o,pt);
        $('#drawing [data-id="'+o.id+'"]')?.setAttribute('transform',transform(o));
      });
      this.info(p,'X '+asUnit(q.x,this.d.unit)+'   Y '+asUnit(q.y,this.d.unit)+' '+this.d.unit);
    }
    if(drag.kind==='handle'){
      this.resize(drag,raw,e);
      const o=app.chosen[0];
      const node=$('#drawing [data-id="'+o.id+'"]');
      node.setAttribute('transform',transform(o));node.innerHTML=shape(o,this.d.unit,true);
      this.info(p,drag.handle==='rotate'?round(o.angle,1)+'°':this.sizeText(o));
    }
    if(drag.kind==='draw'&&!['text','path','furniture'].includes(drag.tool)){
      let a=this.points[0]||drag.start,b=drag.tool==='calibrate'?raw:this.snap(raw,e.altKey);
      const type=drag.tool==='calibrate'?'dimension':drag.tool;
      if(['line','wall','dimension'].includes(type)) {
        if(e.shiftKey)b=constrain(a,b);
        this.preview=create(type,app.active,{...lineBetween(a,b),offset:0,...(type==='dimension'?this.dimensionStyle():{})});
      } else {
        if(e.shiftKey){
          const d=Math.max(Math.abs(b.x-a.x),Math.abs(b.y-a.y));
          b={x:a.x+(b.x<a.x?-d:d),y:a.y+(b.y<a.y?-d:d)};
        }
        this.preview=create(type,app.active,box([a,b]));
      }
      this.info(p,this.sizeText(this.preview));
    }
    this.overlay();
  }
  dimensionStyle(){
    const size=round(clamp(13/this.k,.012,25),4);
    return {size,strokeWidth:round(size/14,5)};
  }
  sizeText(o){return isLinear(o)?label(o.w,this.d.unit):label(o.w,this.d.unit)+' × '+label(o.h,this.d.unit);}
  resize(d,raw,e){
    const o=this.app.chosen[0],a=d.before[0],h=d.handle,c=center(a);
    if(h==='rotate'){
      let value=normalize(a.angle+angle(c,raw)-angle(c,d.raw));
      if(e.shiftKey)value=Math.round(value/15)*15;
      o.angle=round(value,2);return;
    }
    let p=this.snap(raw,e.altKey,this.app.ids);
    if(h.startsWith('point:')){
      const [,index,key]=h.split(':');
      Object.assign(o,movePoint(a,+index,+key,p));return;
    }
    if(h==='offset'){o.offset=rotate(p,c,-a.angle).y-c.y;return;}
    if(isLinear(a)){
      const [start,end]=lineEnds(a),fixed=h==='a'?end:start;
      if(e.shiftKey)p=constrain(fixed,p);
      if(distance(p,fixed)>.0001)Object.assign(o,h==='a'?lineBetween(p,fixed):lineBetween(fixed,p));
      return;
    }
    const local=rotate(p,c,-a.angle),min=.0001;
    let x=a.x,y=a.y,r=x+a.w,b=y+a.h;
    if(h.includes('w'))x=Math.min(local.x,r-min);
    if(h.includes('e'))r=Math.max(local.x,x+min);
    if(h.includes('n'))y=Math.min(local.y,b-min);
    if(h.includes('s'))b=Math.max(local.y,y+min);
    if((e.shiftKey||['text','group'].includes(o.type))&&h.length===2&&a.w&&a.h) {
      const factor=Math.max((r-x)/a.w,(b-y)/a.h);
      if(h.includes('w'))x=r-a.w*factor;else r=x+a.w*factor;
      if(h.includes('n'))y=b-a.h*factor;else b=y+a.h*factor;
      if(o.type==='text')o.size=a.size*factor;
    }
    const nc=rotate({x:(x+r)/2,y:(y+b)/2},c,a.angle);
    Object.assign(o,{x:nc.x-(r-x)/2,y:nc.y-(b-y)/2,w:r-x,h:b-y});
  }
  up(e){
    this.touches.delete(e.pointerId);
    if(this.pinch) {if(!this.touches.size)this.pinch=null;return;}
    const d=this.drag,app=this.app,preview=this.preview;
    if(!d||e.pointerId!==d.id)return;
    this.clear();
    if(d.kind==='marquee'&&d.moved){
      const b=box([d.raw,d.end]);
      const inside=o=>corners(o).every(p=>p.x>=b.x&&p.x<=b.x+b.w&&p.y>=b.y&&p.y<=b.y+b.h);
      app.select([...new Set(d.existing.concat(this.d.objects.filter(o=>app.editable(o)&&inside(o)).map(o=>o.id)))]);
    } else if(['move','handle'].includes(d.kind)&&d.moved){
      if(d.kind==='move'&&d.alt) app.leaveCopies(d.before);
      app.changed(false,app.ids.length===1&&!d.alt?app.chosen[0]:undefined);
    } else if(d.kind==='draw') {
      const a=d.start,t=d.tool;
      if(t==='path'){
        if(this.points.length>=3&&distance(this.points[0],a)*this.k<10){this.endPath(true);return;}
        const next=e.shiftKey&&this.points.length?constrain(this.points.at(-1),a):a;
        if(!this.points.length||!same(this.points.at(-1),next))this.points.push(next);
        this.hover=null;this.overlay();return;
      }
      if(t==='furniture'){
        const o=furniture(app.symbol,app.active,0,0);
        o.x=a.x-o.w/2;o.y=a.y-o.h/2;app.add(o);return;
      }
      if(t==='dimension'||t==='calibrate'){
        let shape=preview;
        if(!d.moved){
          if(!this.points.length){this.points=[a];this.overlay();return;}
          shape=create('dimension',app.active,{...lineBetween(this.points[0],e.shiftKey?constrain(this.points[0],a):a),offset:0,...this.dimensionStyle()});
        }
        this.points=[];this.hover=null;this.overlay();
        if(!shape?.w)return;
        if(t==='calibrate')app.calibrated(shape.w);
        else app.add(shape);
        return;
      }
      if(!d.moved||t==='text')app.exact(t,a);
      else if(preview?.w && (isLinear(preview)||preview.h))app.add(preview);
      else app.notice('Drag farther, or click once to type exact dimensions.');
    }
  }
  endPath(closed=false){
    if(this.points.length>=2){
      const o=create(closed?'polygon':'path',this.app.active,pointsShape(this.points));
      this.points=[];this.hover=null;this.app.add(o);
    }else{this.cancel();this.app.use('select');}
  }
}

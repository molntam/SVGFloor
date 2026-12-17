import {uid,asUnit,length,round,esc} from './geometry.js?v=f175c62924';
import {$,field,action,menu} from './ui.js?v=4838da515b';

export function initGuides(d) {
  d.guides??=[];
  d.showGuides??=true;d.snapGuides??=true;d.lockGuides??=false;
  return d;
}
export function snapGuides(d,raw,out,offsets,k) {
  if(!d.showGuides||!d.snapGuides||!d.guides?.length)return out;
  const best={x:7/k,y:7/k};
  for(const {axis,pos} of d.guides){
    for(const delta of offsets){
      const offset=pos-delta[axis],distance=Math.abs(raw[axis]-offset);
      if(distance<best[axis]){out[axis]=offset;best[axis]=distance;}
    }
  }
  return out;
}
const orientation=axis=>axis==='x'?'Vertical':'Horizontal';
export class RulerGuides {
  constructor(board){
    this.board=board;this.el=$('#blueGuides');
    const activate=(e,axis)=>{
      if(e.button!==0||this.drag||board.drag)return;
      const guide=this.lookup(e);
      if(!axis&&(!guide||board.app.tool!=='select'||board.space))return;
      if(e.altKey&&guide)return;
      e.stopPropagation();e.preventDefault();
      if(this.d.lockGuides){board.app.notice('Unlock guides in Plan settings to move them.');return;}
      this.selected=guide?.id;
      board.app.select([]);
      board.el.focus({preventScroll:true});
      const pointerTarget=axis?e.currentTarget:board.el;
      pointerTarget.setPointerCapture(e.pointerId);
      this.drag={id:e.pointerId,guide,axis:axis||guide.axis,origin:board.local(e)};
      this.render();
    };
    for(const [id,axis] of [['#rulerX','y'],['#rulerY','x']]){
      const ruler=$(id);
      ruler.title='Drag to add a '+orientation(axis).toLowerCase()+' guide';
      ruler.addEventListener('pointerdown',e=>activate(e,axis));
      ruler.addEventListener('contextmenu',e=>{e.preventDefault();this.options({x:e.clientX,y:e.clientY});});
    }
    board.el.addEventListener('pointerdown',e=>{
      if(!this.lookup(e)){this.deselect();return;}
      activate(e);
    },true);
    board.el.addEventListener('contextmenu',e=>{
      const g=this.lookup(e);
      if(!g)return;
      e.preventDefault();e.stopImmediatePropagation();this.selected=g.id;this.render();
      this.options({x:e.clientX,y:e.clientY},g);
    },true);
    window.addEventListener('pointermove',e=>this.move(e),true);
    window.addEventListener('pointerup',e=>this.end(e),true);
    window.addEventListener('pointercancel',e=>{if(this.drag?.id===e.pointerId)this.cancel();},true);
    window.addEventListener('blur',()=>this.cancel());
  }
  get d(){return this.board.d;}
  lookup(e){const id=e.target.closest('[data-guide]')?.dataset.guide;return id&&this.d.guides.find(g=>g.id===id);}
  deselect(){if(this.selected){this.selected=null;this.render();}}
  cancel(){if(this.drag){this.drag=null;$('#readout').hidden=true;this.render();}}
  move(e){
    const t=this.drag;if(!t||t.id!==e.pointerId)return;
    e.stopPropagation();
    const p=this.board.local(e),v=this.board.toWorld(p),axis=t.axis;
    if(!t.moved&&Math.hypot(p.x-t.origin.x,p.y-t.origin.y)<3)return;
    t.moved=true;t.pos=round(v[axis],5);
    if(e.shiftKey)t.pos=round(Math.round(t.pos/this.d.grid)*this.d.grid);
    t.remove=p[axis]<0||p[axis]>(axis==='x'?this.board.el.clientWidth:this.board.el.clientHeight);
    const msg=t.remove?(t.guide?'Remove guide':'Cancel guide'):axis.toUpperCase()+'  '+asUnit(t.pos,this.d.unit)+' '+this.d.unit;
    this.board.info(p,msg);this.render();
  }
  end(e){
    const t=this.drag;if(!t||t.id!==e.pointerId)return;
    if(t.moved)this.move(e);
    e.stopPropagation();
    this.drag=null;$('#readout').hidden=true;
    if(t.moved){
      if(t.remove){if(t.guide)this.remove(t.guide.id);else this.render();return;}
      this.commit(t.axis,t.pos,t.guide);
    }else if(t.guide){
      const last=this.lastClick,time=performance.now();
      if(last?.id===t.guide.id&&time-last.time<450){this.edit(t.axis,t.guide);this.lastClick=null;}
      else {this.lastClick={id:t.guide.id,time};this.render();}
    }else this.edit(t.axis);
  }
  commit(axis,pos,g){
    if(g)g.pos=pos;
    else{g={id:uid(),axis,pos};this.d.guides.push(g);}
    this.d.showGuides=true;this.selected=g.id;
    this.board.app.changed();
  }
  remove(id){
    if(this.d.lockGuides)return;
    this.d.guides=this.d.guides.filter(g=>g.id!==id);
    this.selected=null;this.board.app.changed();
  }
  edit(axis,g){
    const app=this.board.app,d=this.d;
    if(d.lockGuides){app.notice('Unlock guides first.');return;}
    const current=g?.pos??this.board.toWorld(this.board.middle())[axis];
    const label=orientation(axis)+' guide';
    const html='<label>'+axis.toUpperCase()+' position'+field('pos',asUnit(current,d.unit),d.unit,'','Guide position')+'</label>'+
      '<p class="small gap">Measured from the ruler origin. Hold Shift while dragging to align to the grid.</p>'+
      (g?action('deleteGuide:'+g.id,'Delete guide','Trash2','danger'):'');
    app.dialog(label,'Ruler',html,g?'Apply':'Add guide',data=>this.commit(axis,length(data.pos,d.unit,true),g));
  }
  options(at,g){
    const d=this.d,items=[];
    if(!d.lockGuides){
      if(g)items.push(['editGuide:'+g.id,'Edit position','Pencil'],['deleteGuide:'+g.id,'Delete guide','Trash2'],null);
      items.push(['newGuide:x','Vertical guide','MoveVertical'],['newGuide:y','Horizontal guide','MoveHorizontal'],null);
    }
    items.push(['guideToggle:showGuides',d.showGuides?'Hide guides':'Show guides',d.showGuides?'EyeOff':'Eye','Ctrl + ;'],
      ['guideToggle:snapGuides','Snap to guides','Magnet','',d.snapGuides],
      ['guideToggle:lockGuides',d.lockGuides?'Unlock guides':'Lock guides',d.lockGuides?'LockOpen':'Lock']);
    if(!d.lockGuides&&d.guides.length)items.push(null,['clearGuides','Clear guides','Trash2']);
    this.board.app.pop(at,menu(items));
  }
  render(){
    const d=this.d,t=this.drag,k=this.board.k,v=this.board.v;
    const groups=d.showGuides?[...(d.guides||[])]:[];
    if(t?.moved&&!t.remove&&!t.guide)groups.push({axis:t.axis,pos:t.pos,id:'draft'});
    const hit=this.board.app.tool==='select'&&!d.lockGuides&&!this.board.space;
    this.el.innerHTML=groups.map(g=>{
      const moving=t?.guide===g&&t.moved;
      if(moving&&t.remove)return '';
      const x=g.axis==='x',p=v[g.axis]+(moving?t.pos:g.pos)*k;
      const path=x?'M'+p+' 0V'+this.board.el.clientHeight:'M0 '+p+'H'+this.board.el.clientWidth;
      const selected=this.selected===g.id||moving||g.id==='draft';
      return `<g data-guide="${esc(g.id)}" style="cursor:${x?'ew':'ns'}-resize">
        <path d="${path}" fill="none" stroke="${selected?'#026fe8':'#00a8ff'}" stroke-width="${selected?1.7:1.15}" pointer-events="none"/>
        ${hit?'<path d="'+path+'" stroke="transparent" stroke-width="8" fill="none" pointer-events="stroke"/>':''}</g>`;
    }).join('');
  }
}

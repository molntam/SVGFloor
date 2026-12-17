import {editLabel,placeEditable,sourceSheet,validFamily} from './vectors.js?v=c90b63f30e';
import {initGuides} from './guides.js?v=6f8619a932';
import {ancestry,subtree,moveLayer,usable} from './layers.js?v=d18f1eec68';
import {icon} from './icons.js?v=f067f74fa7';
import {blank,names,uid,create,palette,add,sub,bounds,center,number,esc,length,round,asUnit,label,isLinear,lineEnds,lineBetween,vector,rotate,unitNames,scales,normalize,paperSize,sides,sideNames,sideKeys,toggleSide} from './geometry.js?v=f175c62924';
import {demo} from './symbols.js?v=fcb2d2accc';
import {exportSvg} from './render.js?v=969d917768';
import {download,store,readProject,readSVG,importLayers,separateArt,makePNG,printPlan} from './files.js?v=be400f0802';
import {Board} from './canvas.js?v=7ac20453df';
import {$,tools,initUI,btn,action,menu,title,field,input,row,inspector,layerList,library,shortcuts,sideButtons,unitSelect} from './ui.js?v=4838da515b';

const modal=$('#modal'),flyout=$('#flyout'),tip=$('#tip');
const unitsList=u=>'<select name="unit">'+Object.entries(unitNames).map(([v,n])=>`<option value="${v}" ${v===u?'selected':''}>${n}</option>`).join('')+'</select>';
const scaleList=s=>`<input name="scale" list="scales" value="1:${s}" required><datalist id="scales">${scales.map(n=>'<option value="1:'+n+'"></option>').join('')}</datalist>`;
const scaleNumber=s=>number(String(s).replace(/^\s*1\s*:\s*/,''),1,100000);
const keys={v:'select',h:'hand',m:'rect',r:'rotate',l:'ellipse',w:'wall',p:'path',t:'text',d:'dimension',f:'furniture','\\':'line'};
const copyObject=o=>({...structuredClone(o),id:uid(),...(o.children?{children:o.children.map(copyObject)}:{})});
const touch=()=>innerWidth<=920;
let noticeTimer,tipTimer;

class Editor {
  constructor(d) {
    this.saveVersion=0;this.d=initGuides(d);this.ids=[];this.tool='select';this.expanded=new Set();this.clipboard=[];
    this.undo=[];this.redo=[];this.board=new Board(this);
    this.bind();this.load(d);
  }
  get chosen(){
    if(!this.ids.length)return [];
    const ids=new Set(this.ids);
    return this.d.objects.filter(o=>ids.has(o.id));
  }
  editable(o){const l=this.d.layers.find(l=>l.id===o.layer);return usable(this.d.layers,l);}
  load(d){
    this.board.rulers.cancel();this.board.rulers.selected=null;this.board.cancel();this.d=initGuides(d);this.active=(d.layers.find(l=>l.name==='Furniture'&&usable(d.layers,l))||d.layers.find(l=>usable(d.layers,l))||d.layers[0]).id;
    this.ids=[];this.layerPages={};this.expanded.clear();d.layers.forEach(l=>{if(l.parent)this.expanded.add(l.parent);});this.undo=[];this.redo=[];this.snapshot=JSON.stringify(d);
    this.use('select');this.board.fit();this.refresh();this.persist();
  }
  async persist(explicit=false) {
    const doc=this.d,version=this.snapshot,token=++this.saveVersion;
    $('#saved').innerHTML=icon('HardDrive',16)+'<span>Saving…</span>';
    try{
      await store('put',{id:doc.id,name:doc.name,updated:Date.now(),content:version});
      if (token!==this.saveVersion)return;
      localStorage.setItem('svgfloor.current',doc.id);
      $('#saved').innerHTML=icon('CircleCheck',16)+'<span>Saved locally</span>';
      if(explicit)this.notice('Saved in this browser');
    }catch{
      $('#saved').innerHTML=icon('Info',16)+'<span>Not saved</span>';
      this.notice('Browser storage unavailable. Download a project file to keep your work.');
      if(explicit)this.projectFile();
    }
  }
  changed(keepFields=false,edited){
    const next=JSON.stringify(this.d);
    if(this.snapshot!==next){
      this.undo.push(this.snapshot);
      while(this.undo.length>80||this.undo.length>1&&this.undo.length*next.length>24000000)this.undo.shift();
      this.redo=[];this.snapshot=next;this.persist();
    }
    this.refresh(keepFields,edited);
  }
  history(back){
    const from=back?this.undo:this.redo,to=back?this.redo:this.undo;
    if(!from.length)return;
    this.board.cancel();to.push(this.snapshot);
    const prev=this.d.scale;
    this.snapshot=from.pop();this.d=JSON.parse(this.snapshot);
    this.board.reScale(prev);this.persist();this.refresh();
  }
  refresh(keepFields=false,edited){
    this.ids=this.chosen.filter(o=>this.editable(o)).map(o=>o.id);
    if(this.ids[0]!==this.board.pointId||this.ids.length!==1)this.board.pointId=null;
    if(!this.d.layers.some(l=>l.id===this.active))this.active=this.d.layers[0].id;
    $('#projectName').textContent=this.d.name;
    document.title=this.d.name+' · SVGFloor';
    $('[data-cmd="undo"]').disabled=!this.undo.length;
    $('[data-cmd="redo"]').disabled=!this.redo.length;
    this.board.render(edited);this.board.updateView();
    if(keepFields)this.syncFields();else this.sidebar();
  }
  syncFields(){
    const next=document.createElement('div');
    next.innerHTML=inspector(this.d,this.chosen,this.board.pointId);
    const current=$('#properties');
    const inputs=current.querySelectorAll('input');
    next.querySelectorAll('input').forEach((el,i)=>{
      if(inputs[i]){inputs[i].value=el.value;inputs[i].defaultValue=el.value;}
    });
    if(next.querySelector('.meta'))current.querySelector('.meta').innerHTML=next.querySelector('.meta').innerHTML;
    $('#layers').innerHTML=layerList(this.d,this.active,this.expanded,this.ids,this.layerPages);
  }
  sidebar(){
    $('#properties').innerHTML=inspector(this.d,this.chosen,this.board.pointId);
    $('#layers').innerHTML=layerList(this.d,this.active,this.expanded,this.ids,this.layerPages);
  }
  select(ids){
    if(this.board.pointId!==ids[0]||ids.length!==1)this.board.pointId=null;
    if(ids.length)this.board.rulers.deselect();
    this.ids=ids;
    if(this.chosen.length){
      this.active=this.chosen.at(-1).layer;
      ancestry(this.d.layers,this.d.layers.find(l=>l.id===this.active)).forEach(l=>this.expanded.add(l.id));
    }
    this.sidebar();this.board.overlay();
  }
  use(tool){
    this.board.rulers.deselect();this.board.cancel();this.tool=tool;
    if(tool!=='calibrate'&&tool!=='hand'&&tool!=='select')this.select([]);
    const hint={rect:'Click to enter dimensions or drag to draw',ellipse:'Click to enter dimensions or drag to draw',line:'Click for length and angle or drag to draw',wall:'Click to set wall length and thickness or drag to draw',text:'Click a label to edit it or click empty space to add text',path:'Click to add points · Close at the first point or press Enter',dimension:'Pick two points or drag to measure',calibrate:'Mark two points a known distance apart',furniture:'Click to place · Esc to cancel',hand:'Drag to pan · V to select'}[tool];
    $('#hint').textContent=hint||'';$('#hint').hidden=!hint;
    document.querySelectorAll('.tool').forEach(t=>{
      const active=t.dataset.cmd==='tool:'+tool;
      t.classList.toggle('active',active);t.setAttribute('aria-pressed',active);
    });
    this.board.cursor();this.board.overlay();this.closeMenu();
    if(touch())$('#panel').classList.remove('open');
  }
  available(){
    const l=this.d.layers.find(l=>l.id===this.active);
    if (!usable(this.d.layers,l)){this.notice('Select an unlocked, visible layer to draw.');return false;}
    return true;
  }
  add(o){
    if(!this.available())return;
    this.d.objects.push(o);
    this.use('select');this.ids=[o.id];this.changed();
  }
  leaveCopies(before){
    this.d.objects.push(...before.map(copyObject));
  }
  notice(text){
    clearTimeout(noticeTimer);
    $('#notice').textContent=text;$('#notice').hidden=false;
    noticeTimer=setTimeout(()=>$('#notice').hidden=true,3500);
  }
  closeMenu(){flyout.hidden=true;flyout.innerHTML='';}
  pop(anchor,html,side=false){
    flyout.innerHTML=html;flyout.hidden=false;flyout.scrollTop=0;
    const r=anchor.getBoundingClientRect?anchor.getBoundingClientRect():{left:anchor.x,right:anchor.x,top:anchor.y,bottom:anchor.y};
    const w=flyout.offsetWidth,h=flyout.offsetHeight;
    let x=side?r.right+10:r.left,y=side?r.top:r.bottom+6;
    if(y+h>innerHeight-8)y=side||r.top<h?innerHeight-h-8:r.top-h-6;
    if(x+w>innerWidth-8)x=Math.max(8,Math.min(innerWidth-w-8,r.right-w));
    flyout.style.left=Math.max(8,x)+'px';flyout.style.top=Math.max(8,y)+'px';
  }
  dialog(name,ico,html,confirm,submit){
    this.closeMenu();
    if(modal.open)modal.close();
    modal.innerHTML='<form>'+title(name,ico,btn('close','X','Close'))+html+
      '<div class="error" role="alert" hidden></div>'+(confirm?'<div class="actions">'+action('close','Cancel','','')+'<button type="submit" class="primary">'+esc(confirm)+'</button></div>':'')+'</form>';
    modal.showModal();
    const form=modal.querySelector('form');
    form.onsubmit=e=>{
      e.preventDefault();
      try{
        const data=Object.fromEntries(new FormData(form));
        if(submit)submit(data);
        modal.close();
      }catch(err){
        const error=modal.querySelector('.error');error.textContent=err.message;error.hidden=false;
      }
    };
    const hideRedundantUnit=el=>{
      const suffix=el.nextElementSibling;
      if(suffix&&/^(m|mm|cm|in|ft)$/.test(suffix.textContent))suffix.hidden=/[a-z"′″']/i.test(el.value);
    };
    form.addEventListener('input',e=>hideRedundantUnit(e.target));
    const f=form.querySelector('input:not([type=hidden]):not([type=checkbox])');
    if(f){f.focus();f.select();}
    return form;
  }
  exact(type,point,old){
    const u=this.d.unit,linear=['line','wall','dimension'].includes(type),text=type==='text';
    if(old&&!['rect','ellipse','text','line','wall','dimension'].includes(type)){
      this.select([old.id]);
      if(touch())$('#panel').classList.add('open');
      $('#properties input')?.focus();return;
    }
    const a=old&&linear?lineEnds(old)[0]:point;
    const measure=(key,caption,n)=>'<label>'+caption+field(key,asUnit(n,u),u,'',caption)+'</label>';
    let html=text?'<label>Text'+input('text',old?.text||'',500)+'</label><div class="gap">'+measure('size','Text height',old?.size||.26)+'</div>':
      '<div class="grid2">'+measure('w',linear?'Length':'Width',old?.w||2)+
      (linear?'<label>Angle'+field('angle',old?.angle!==undefined?round(old.angle,4):0,'°')+'</label>':measure('h','Height',old?.h||1))+'</div>';
    if(type==='rect'||type==='ellipse')html+='<label class="dimOption"><input type="checkbox" name="showDimensions">Show dimensions on plan</label>';
    if(type==='dimension')html+='<label class="gap">Measurement unit'+unitSelect('unit',old?.unit,u)+'</label>';
    if(type==='wall')html+='<div class="gap">'+measure('strokeWidth','Thickness',old?.strokeWidth||.16)+'</div>';
    html+='<div class="small gap">Scale 1:'+this.d.scale+' · Use '+u+' or type a unit like 80 cm.</div><div class="small" id="onPaper"></div>';
    const form=this.dialog((old?'Edit ':'')+names[type],text?'Type':linear?'Ruler':type==='ellipse'?'Circle':'Square',html,old?'Apply':'Create',data=>{
      let values={};
      if(text){
        const size=old&&data.size===String(asUnit(old.size,u))?old.size:length(data.size,u);
        if(!data.text.trim())throw Error('Enter some text.');
        if(old){
          editLabel(old,{text:data.text,size});
          this.changed(false,old);return;
        }
        const w=Math.max(.2,data.text.length*size*.61),h=size*1.25;
        values={text:data.text.trim(),size,w,h,name:data.text.trim().slice(0,40),x:a.x,y:a.y-h/2};
      }else{
        const w=length(data.w,u);
        if(linear){
          values=lineBetween(a,add(a,vector(w,number(data.angle))));
          if(type==='wall')values.strokeWidth=length(data.strokeWidth,u);
          if(type==='dimension')values.unit=data.unit==='auto'?undefined:data.unit;
        }else values={x:a.x,y:a.y,w,h:length(data.h,u),showDimensions:!!data.showDimensions,size:old?.size||this.board.dimensionStyle().size};
      }
      if(type==='rect'||type==='ellipse')values.sides=data.showDimensions?(old?.showDimensions?{...sides(old)}:{top:'auto',left:'auto'}):{};
      if(old){Object.assign(old,values);this.changed(false,old);}
      else this.add(create(type,this.active,values));
    });
    if(form.elements.showDimensions)form.elements.showDimensions.checked=!!old?.showDimensions;
    if(!text){
      form.oninput=()=>{
        let str='';
        try{
          const data=Object.fromEntries(new FormData(form));
          str='On paper  '+paperSize(length(data.w,u),this.d.scale)+' mm'+(linear?'':' × '+paperSize(length(data.h,u),this.d.scale)+' mm');
        }catch{}
        $('#onPaper').textContent=str;
      };
      form.oninput();
    }
  }
  setScale(n){
    const old=this.d.scale;this.d.scale=n;
    this.board.reScale(old);this.changed();
    if(this.d.objects.length)this.notice('Scale 1:'+n+' · Real dimensions preserved');
  }
  updateProperty(key,val){
    const chosen=this.chosen,o=chosen[0],u=this.d.unit;
    if(key==='grid'){
      const g=length(val,u);
      if(g<.00001)throw Error('Use grid spacing of at least 0.01 mm.');
      this.d.grid=g;
    }else if(o){
      if(o.type==='text'&&['text','size','fontFamily','anchor','tracking'].includes(key)){
        if(key==='text'&&!val.trim())throw Error('Enter some text.');
        if(key==='size')val=length(val,u);
        if(key==='fontFamily'&&!validFamily(val))throw Error('Invalid font.');
        if(key==='anchor'&&!['start','middle','end'].includes(val))return;
        if(key==='tracking')val=number(val,-1000,1000)/1000;
        editLabel(o,{[key]:val});this.changed(false,o);return;
      }
      if(key==='rx'&&o.type==='rect'){
        const radius=length(val,u,true);
        if(radius<0)throw Error('Use a positive radius or zero.');
        o.rx=o.ry=radius;
        this.changed();return;
      }
      if(key.startsWith('side-')||key==='unit'||key==='areaUnit'){
        if(val!=='auto'&&!Object.hasOwn(unitNames,val))return;
        if(key.startsWith('side-'))o.sides={...sides(o),[key.slice(5)]:val};
        else if(val==='auto')delete o[key];
        else o[key]=val;
        this.changed();return;
      }
      if(['x','y','w','h','angle','size','offset','strokeWidth','dimSize'].includes(key)){
        const n=key==='angle'?number(val):length(val,u,['x','y','offset','strokeWidth'].includes(key));
        if(key==='strokeWidth'&&n<0)throw Error('Stroke width cannot be negative.');
        if(isLinear(o)&&['x','y','angle','w'].includes(key)){
          const start=lineEnds(o)[0];
          if (['x','y'].includes(key))start[key]=n;
          Object.assign(o,lineBetween(start,add(start,vector(key==='w'?n:o.w,key==='angle'?n:o.angle))));
        }else{
          if(['w','h'].includes(key)&&o.type==='group') {
            const other=key==='w'?'h':'w';o[other]*=n/o[key];
          }
          o[key]=n;
        }
      } else if(['fill','stroke'].includes(key)){
        const c=val.trim().toLowerCase();
        if(!/^(#[0-9a-f]{6}|none)$/.test(c))throw Error('Use a hex color or None.');
        o[key]=c;
      } else if(key==='dash'){
        const parts=val.trim()?val.trim().split(/\s+/).map(item=>length(item,u)):[];
        if(parts.length>128)throw Error('Use at most 128 dash lengths.');
        o.dash=parts;
      } else if(['opacity','fillOpacity','strokeOpacity'].includes(key))o[key]=number(val,0,100)/100;
      else if(key==='area')o.area=number(val,0,1e10);
    }
    this.changed(true,o);
  }
  calibrated(measured){
    const o=this.chosen[0],u=this.d.unit;
    this.use('select');
    if(o?.type!=='art')return;
    this.dialog('Calibrate SVG','Ruler','<p>Measured '+label(measured,u)+'. Enter the real distance to resize the entire imported drawing proportionally.</p><label>Known distance'+field('known',asUnit(measured,u),u)+'</label>','Calibrate',data=>{
      const k=length(data.known,u)/measured;
      o.w*=k;o.h*=k;this.changed();this.board.fit();
    });
  }
  group(){
    const chosen=this.chosen;
    if(chosen.length<2||!this.available())return;
    const b=bounds(chosen,true);
    const g=create('group',this.active,{...b,baseW:b.w||1,baseH:b.h||1,strokeWidth:0,
      children:chosen.map(o=>({...o,x:o.x-b.x,y:o.y-b.y}))});
    this.d.objects=this.d.objects.filter(o=>!this.ids.includes(o.id));this.add(g);
  }
  ungroup(){
    const o=this.chosen[0];if(!o||this.ids.length!==1)return;
    let parts;
    if(o.type==='art'){
      if(normalize(o.angle)!==0) throw Error('Reset the SVG rotation to 0° before ungrouping.');
      parts=separateArt(o);
    }else if(o.type==='group'){
      const k=o.w/o.baseW;
      parts=o.children.map(child=>{
        const c=center(child),pt=rotate({x:o.x+c.x*k,y:o.y+c.y*k},center(o),o.angle);
        const w=child.w*k,h=child.h*k;
        const out={...child,layer:o.layer,x:pt.x-w/2,y:pt.y-h/2,w,h,angle:child.angle+o.angle,opacity:child.opacity*o.opacity,strokeWidth:child.strokeWidth*k};
        if(child.size)out.size=child.size*k;
        if(child.dash)out.dash=child.dash.map(v=>v*k);
        if(child.rx)out.rx=child.rx*k;
        if(child.ry)out.ry=child.ry*k;
        if(child.dimSize)out.dimSize=child.dimSize*k;
        if(child.offset)out.offset=child.offset*k;
        return out;
      });
    }else return;
    this.d.objects.splice(this.d.objects.indexOf(o),1,...parts);this.ids=parts.map(p=>p.id);this.changed();
  }
  align(index){
    const b=bounds(this.chosen),axis=index<3?'x':'y',size=index<3?'w':'h',f=(index%3)/2;
    this.chosen.forEach(o=>{const a=bounds([o]);o[axis]+=b[axis]-a[axis]+(b[size]-a[size])*f;});
    this.changed();
  }
  paste(items,at){
    if(!items.length||!this.available())return;
    const offset=at?sub(at,center(bounds(items))):{x:this.d.grid,y:this.d.grid};
    const added=items.map(o=>({...copyObject(o),...add(o,offset),layer:this.editable(o)?o.layer:this.active}));
    this.d.objects.push(...added);this.ids=added.map(o=>o.id);this.use('select');this.changed();
  }
  projectFile(){
    download(this.snapshot,'application/json',this.d.name+'.svgfloor');
  }
  findText(){
    const labels=this.d.objects.filter(o=>o.type==='text');
    const layers=new Map(this.d.layers.map(l=>[l.id,l]));
    const form=this.dialog('Find text','Search','<input type="search" aria-label="Find text" placeholder="Search text or layer name" autocomplete="off"><div class="findCount small gap"></div><div class="findResults"></div>');
    const input=form.querySelector('input'),results=form.querySelector('.findResults');
    const refresh=()=>{
      const q=input.value.trim().toLowerCase();
      const items=labels.filter(o=>(o.text+' '+layers.get(o.layer).name).toLowerCase().includes(q));
      form.querySelector('.findCount').textContent=items.length+' of '+labels.length+' labels';
      results.innerHTML=items.map(o=>{
        const enabled=this.editable(o);
        return '<button type="button" data-cmd="findLabel:'+o.id+'" '+(enabled?'':'disabled')+'><span>'+esc(o.text)+'</span><small>'+esc(layers.get(o.layer).name)+(enabled?'':' · Hidden or locked')+'</small></button>';
      }).join('');
      results.scrollTop=0;
    };
    form.onsubmit=e=>{e.preventDefault();results.querySelector('button:enabled')?.click();};
    input.addEventListener('input',refresh);refresh();
  }
  async openPlans(){
    let plans=[];
    try{plans=await store('getAll');}catch{this.notice('Local storage unavailable. Open a downloaded project.');}
    plans.sort((a,b)=>b.updated-a.updated);
    const list=plans.map(p=>`<div class="projectRow"><button type="button" data-cmd="openId:${p.id}"><b>${esc(p.name)}</b><span class="small">${new Date(p.updated).toLocaleString()}</span></button>${p.id===this.d.id?icon('Check',16):btn('deleteId:'+p.id,'Trash2','Delete saved plan')}</div>`).join('');
    this.dialog('Open project','FolderOpen','<p class="small">Plans saved in this browser</p>'+list+'<div class="split gap">'+action('new','New plan','FilePlus2')+action('openFile','Open file','FolderOpen')+'</div>');
  }
  chooseFile(onlySVG=false){
    modal.close();
    const f=$('#file');f.accept=onlySVG?'.svg,image/svg+xml':'.svgfloor,.json,.svg,image/svg+xml';f.value='';f.click();
  }
  async importFile(file){
    if(!file)return;
    try{
      if(file.size>50000000)throw Error('Choose a file smaller than 50 MB.');
      const text=await file.text();
      if(text.trimStart().startsWith('{')) {
        const d=readProject(text);
        this.load(d);this.notice('Opened as a new local project');return;
      }
      const art=readSVG(text,this.d.scale),u=this.d.unit,name=file.name.replace(/\.svg$/i,'').slice(0,80)||'Imported plan';
      const roots=art.layers.filter(l=>!l.parent).length,nested=art.layers.length-roots;
      const layerChoice=roots?'<label class="dimOption"><input type="checkbox" name="layers" checked>Preserve '+art.layers.length+' SVG layer'+(art.layers.length===1?'':'s')+(nested?' ('+nested+' nested)':'')+'</label>':'';
      const labels=art.editable?.filter(o=>o.type==='text').length;
      const native=art.editable?'<label class="dimOption"><input type="checkbox" name="editable" checked>Editable text and shapes'+(labels?' ('+labels+' labels)':'')+'</label>':'';
      const html='<p class="small">'+esc(file.name)+'</p><label>Import into<select name="mode"><option value="new">New plan</option><option value="place">Current plan</option></select></label>'+layerChoice+native+
        '<div class="grid2 gap"><label>Source scale'+scaleList(art.scale)+'</label><label>Real width'+field('w',asUnit(art.width,u),u)+'</label></div>'+
        '<div class="gap small" id="importSize"></div><p class="small gap">Check the scale or enter a known width before importing. For two-point calibration, import as one object.</p>'+esc(art.layerError)+''+
        (art.stripped?'<p class="small">Some unsupported elements were removed. Only vector content and local references are kept.</p>':'');
      const form=this.dialog('Import SVG','Upload',html,'Import',data=>{
        const s=scaleNumber(data.scale),sourceWidth=art.width*s/art.scale;
        const w=data.w===String(asUnit(sourceWidth,u))?sourceWidth:length(data.w,u),h=w*art.height/art.width;
        const fresh=data.mode==='new',doc=fresh?blank(name,s,u):this.d;
        const pt=fresh?{x:0,y:0}:this.board.toWorld(this.board.middle());
        const frame={x:fresh?0:pt.x-w/2,y:fresh?0:pt.y-h/2,w,h};
        let incoming;
        if(data.editable)incoming=placeEditable(art,frame,name);
        else if(data.layers)incoming=importLayers(art,frame);
        else{
          const l={id:uid(),name,color:palette[0]};
          incoming={layers:[l],objects:[create('art',l.id,{name,...frame,view:art.view,markup:art.markup,strokeWidth:0})]};
        }
        if(fresh){
          Object.assign(doc,incoming,{sourceInfo:art.sourceInfo,sheet:data.editable?sourceSheet(frame,incoming.objects):frame});
          this.load(doc);
        }else{
          doc.layers.unshift(...incoming.layers);doc.objects.push(...incoming.objects);
          this.use('select');this.ids=[];
          incoming.layers.forEach(l=>{if(l.parent)this.expanded.add(l.parent);});
          this.active=incoming.layers.find(l=>usable(doc.layers,l))?.id||this.active;
          this.changed();
        }
        if(data.editable)this.notice('Imported '+incoming.layers.length+' layers · '+labels+' editable labels');
        else if(!data.layers)this.select([incoming.objects[0].id]);
        else this.notice('Imported '+incoming.layers.length+' layers'+(nested?' including '+nested+' nested layers':''));
        this.board.fit();
      });
      const update=e=>{
        try{
          if(form.elements.editable&&form.elements.layers){
            form.elements.editable.disabled=!form.elements.layers.checked;
          }
          const width=form.elements.w;
          if(e?.target===form.elements.scale)width.value=asUnit(art.width*scaleNumber(form.elements.scale.value)/art.scale,u);
          const w=length(width.value,u);
          $('#importSize').textContent='Plan size  '+label(w,u)+' × '+label(w*art.height/art.width,u);
        }catch{$('#importSize').textContent='';}
      };
      form.oninput=update;update();
    }catch(err){this.notice(err.message);}
  }
  context(e,id){
    const o=this.d.objects.find(o=>o.id===id);
    if(o&&this.editable(o)&&(!this.ids.includes(id)||this.ids.length!==1&&e.target.closest('[data-side]')))this.select([id]);
    this.pastePoint=this.board.toWorld(this.board.local(e));
    const a=this.chosen;
    const items=a.length?[
      ['copy','Copy','Copy','Ctrl+C'],['cut','Cut','Scissors','Ctrl+X'],['duplicate','Duplicate','CopyPlus','Ctrl+D'],
      a.length===1&&['art','group'].includes(a[0].type)?['ungroup','Ungroup','Ungroup']:a.length>1?['group','Group','Group']:null,
      ['rotate','Rotate 90°','RotateCw','R'],['front','Bring to front','ArrowUpToLine'],['back','Send to back','ArrowDownToLine'],null,['delete','Delete','Trash2','Del']
    ]:[['selectAll','Select all','SquareDashed','Ctrl+A'],['fit','Fit to view','Maximize','0'],['import','Import SVG','Upload']];
    if(this.clipboard.length)items.unshift(['pasteHere','Paste here','Clipboard']);
    const side=e.target.closest('[data-side]')?.dataset.side;
    if(side&&o){this.unitMenu(o,side,e);return;}
    let panel='';
    if(a.length===1){
      if(['polygon','path'].includes(a[0].type))items.unshift(['editPoints',this.board.pointId?'Finish editing points':'Edit points','PenTool','A'],null);
      if(a[0].type==='text')items.unshift(['editText','Edit text','Type'],null);
      if(a[0].type==='dimension')items.unshift(['dimensionUnit','Measurement unit','Ruler'],null);
      else if(sideKeys(a[0]).length)panel='<div class="contextSides">'+sideButtons(a[0])+'</div><hr>';
    }
    this.pop({x:e.clientX,y:e.clientY},panel+menu(items));
  }
  unitMenu(o,side,at){
    this.select([o.id]);
    const current=(side?sides(o)[side]:o.unit)||'auto';
    const choices=[['auto','Use plan unit ('+this.d.unit+')'],...Object.entries(unitNames)].map(([key,name])=>
      ['measureUnit:'+key+':'+(side||''),name,null,null,key===current]);
    if(side)choices.push(null,['side:'+side,'Remove measurement','Trash2']);
    this.pop({x:at.clientX,y:at.clientY},menu(choices));
  }
  layerOptions(l,anchor){
    this.pop(anchor,menu([['renameLayer:'+l.id,'Rename layer','Pencil'],['raise:'+l.id,'Move layer up','ChevronUp'],['lower:'+l.id,'Move layer down','ChevronDown'],['deleteLayer:'+l.id,'Delete layer','Trash2']]));
  }
  async command(cmd,anchor){
    const pos=anchor?.getBoundingClientRect();
    const [key,arg,subkey]=cmd.split(':'),d=this.d,b=this.board,chosen=this.chosen,o=chosen[0],layers=d.layers,l=layers.find(l=>l.id===arg);
    const unselected=()=>{const ids=new Set(this.ids);return d.objects.filter(o=>!ids.has(o.id));};
    const at=anchor||$('#project');
    const popup=items=>this.pop(at,menu(items));
    const confirmRename=(name,label,fn)=>this.dialog(label,'Pencil','<label>Name'+input('name',name)+'</label>','Rename',data=>{
      if(!data.name.trim())throw Error('Enter a name.');fn(data.name.trim());this.changed();
    });
    this.closeMenu();
    switch(key){
      case 'close':modal.close();break;
      case 'findText':this.findText();break;
      case 'findLabel':{
        const label=d.objects.find(a=>a.id===arg);
        if(!label||!this.editable(label))break;
        modal.close();this.use('select');this.select([arg]);
        b.focusObject(label);$('#sections').scrollTop=0;this.exact('text',label,label);break;
      }
      case 'editPoints':if(chosen.length===1&&['path','polygon'].includes(o.type)){
        b.pointId=b.pointId===o.id?null:o.id;
        if(touch())$('#panel').classList.remove('open');
        if(b.pointId)this.notice('Drag a point to reshape · Alt ignores snapping · Esc to finish');
        this.sidebar();b.overlay();
      }break;
      case 'editText':if(o?.type==='text')this.exact('text',o,o);break;
      case 'set':this.select(d.objects.filter(a=>a.setId===arg&&this.editable(a)).map(a=>a.id));break;
      case 'layerPage':this.layerPages[arg]=Number(subkey);this.sidebar();break;
      case 'tool':
        if(!['select','hand'].includes(arg)&&!this.available())break;
        if(arg==='furniture')this.pop(anchor||$('[data-cmd="tool:furniture"]'),library(),innerWidth>700);
        else this.use(arg);
        break;
      case 'symbol':this.symbol=arg;this.use('furniture');break;
      case 'sidebar':$('#panel').classList.toggle('open');break;
      case 'projects':popup([['new','New plan','FilePlus2','Ctrl+Alt+N'],['open','Open project','FolderOpen','Ctrl+O'],['rename','Rename','Pencil'],['makeCopy','Make a copy','Copy'],null,['import','Import SVG','Upload','Ctrl+I'],['projectFile','Download project','FileDown'],['demo','Open sample plan','LayoutGrid'],null,['help','Keyboard shortcuts','Keyboard','?']]);break;
      case 'new':
        this.dialog('New plan','FilePlus2','<label>Project name'+input('name','Untitled plan')+'</label><div class="grid2 gap"><label>Scale'+scaleList(d.scale)+'</label><label>Units'+unitsList(d.unit)+'</label></div>','Create plan',data=>{
          if(!data.name.trim())throw Error('Enter a name.');
          this.load(blank(data.name.trim(),scaleNumber(data.scale),data.unit));
        });break;
      case 'demo':this.load(demo());break;
      case 'rename':confirmRename(d.name,'Rename plan',v=>d.name=v);break;
      case 'makeCopy':this.load({...structuredClone(d),id:uid(),name:d.name+' copy'});this.notice('Created a new local copy');break;
      case 'open':await this.openPlans();break;
      case 'openId':{
        const saved=await store('get',arg);
        if(!saved)throw Error('This plan is no longer saved.');
        modal.close();this.load(JSON.parse(saved.content));break;
      }
      case 'deleteId':
        this.dialog('Delete local plan?','Trash2','<p>This will permanently remove the saved copy from this browser.</p>','Delete',()=>store('delete',arg).then(()=>this.openPlans()));break;
      case 'save':await this.persist(true);break;
      case 'projectFile':this.projectFile();break;
      case 'export':popup([['pdf','Export PDF','FileText'],['svg','Export SVG','FileImage'],['png','Export PNG','Image'],['print','Print at scale','Printer'],null,['projectFile','Download project','FileDown']]);break;
      case 'pdf':{
        const page=exportSvg(d),name=d.name;
        this.notice('Preparing PDF…');
        const {makePDF}=await import('./pdf.js?v=ee55e1a147');
        const output=await makePDF(page);
        download(output.data,'application/pdf',name+'.pdf');
        this.notice((output.vector?'Vector PDF':'Image PDF for complex SVG artwork')+' · '+round(page.mmW,2)+' × '+round(page.mmH,2)+' mm');
        break;
      }
      case 'svg':download(exportSvg(d).svg,'image/svg+xml',d.name+'.svg');break;
      case 'png':await makePNG(exportSvg(d),d.name);break;
      case 'print':{
        const data=exportSvg(d);
        this.dialog('Print at 1:'+d.scale,'Printer','<p>Drawing size including margins is '+round(data.mmW,2)+' × '+round(data.mmH,2)+' mm.</p><p class="small">Choose 100% or Actual size and disable page scaling in the print dialog.</p>','Print',()=>setTimeout(()=>printPlan(data),60));break;
      }
      case 'import':this.chooseFile(true);break;
      case 'openFile':this.chooseFile();break;
      case 'calibrate':this.use('calibrate');break;
      case 'guides':b.rulers.options(at);break;
      case 'newGuide':b.rulers.edit(arg);break;
      case 'editGuide':{const g=d.guides.find(a=>a.id===arg);if(g)b.rulers.edit(g.axis,g);break;}
      case 'deleteGuide':modal.close();b.rulers.remove(arg);break;
      case 'guideToggle':d[arg]=!d[arg];b.rulers.selected=null;this.changed();break;
      case 'clearGuides':d.guides=[];b.rulers.selected=null;this.changed();break;
      case 'fit':b.fit();break;
      case 'in':b.zoom(b.v.z*1.25);break;
      case 'out':b.zoom(b.v.z/1.25);break;
      case 'zoom':popup([['fit','Fit to view','Maximize','0'],...[25,50,75,100,150,200,400].map(v=>['zoomTo:'+v,v+'%',null,null,Math.round(b.v.z*100)===v])]);break;
      case 'zoomTo':b.zoom(+arg/100);break;
      case 'scale':popup([...scales.map(n=>['setScale:'+n,'1:'+n,null,null,d.scale===n]),null,['customScale','Custom scale…']]);break;
      case 'customScale':
        this.dialog('Custom scale','Ruler','<label>Drawing scale'+scaleList(d.scale)+'</label><p class="gap small">1 unit on paper represents this many units in the real world.</p>','Apply',data=>this.setScale(scaleNumber(data.scale)));break;
      case 'setScale':this.setScale(+arg);break;
      case 'units':popup(Object.entries(unitNames).map(([v,name])=>['unit:'+v,name,null,null,v===d.unit]));break;
      case 'unit':d.unit=arg;this.changed();break;
      case 'side':if(o&&chosen.length===1&&o.type!=='dimension'){
        toggleSide(o,arg,b.dimensionStyle().size);this.changed();
      }break;
      case 'dimensionUnit':if(o)this.unitMenu(o,null,{clientX:pos?.left||100,clientY:pos?.top||100});break;
      case 'measureUnit':this.updateProperty(subkey?'side-'+subkey:'unit',arg);break;
      case 'toggle':{
        const target=['showArea','showDimensions','bold'].includes(arg)?o:d;
        if(['showArea','showDimensions'].includes(arg)&&!o.size)o.size=b.dimensionStyle().size;
        target[arg]=!target[arg];
        if(arg==='bold')editLabel(target,{});
        this.changed(false,target===o?o:undefined);break;
      }
      case 'help':this.dialog('Keyboard shortcuts','Keyboard',shortcuts());break;
      case 'undo':this.history(true);break;
      case 'redo':this.history(false);break;
      case 'select':this.use('select');this.select([arg]);$('#sections').scrollTop=0;break;
      case 'selectAll':this.use('select');this.select(d.objects.filter(o=>this.editable(o)).map(o=>o.id));break;
      case 'deselect':this.use('select');this.select([]);break;
      case 'copy':case 'cut':
        if(chosen.length)this.clipboard=structuredClone(chosen);
        if(key==='copy')break;
      case 'delete':
        if(!chosen.length)break;
        d.objects=unselected();this.ids=[];this.changed();break;
      case 'paste':case 'pasteHere':this.paste(this.clipboard,key==='pasteHere'?this.pastePoint:null);break;
      case 'duplicate':this.paste(chosen);break;
      case 'rotate':{
        const c=center(bounds(chosen));
        chosen.forEach(a=>{
          const p=rotate(center(a),c,90);
          a.x=p.x-a.w/2;a.y=p.y-a.h/2;a.angle=normalize(a.angle+90);
        });this.changed();break;
      }
      case 'flipX':case 'flipY':if(o){o[key]=!o[key];this.changed();}break;
      case 'front':case 'back':
        chosen.forEach(o=>{if(key==='front')delete o.slot;else o.slot=0;});
        d.objects=key==='front'?[...unselected(),...chosen]:[...chosen,...unselected()];this.changed();break;
      case 'align':this.align(+arg);break;
      case 'group':this.group();break;
      case 'ungroup':this.ungroup();break;
      case 'active':this.use('select');this.active=arg;this.select([]);break;
      case 'expand':if(this.expanded.has(arg))this.expanded.delete(arg);else this.expanded.add(arg);this.sidebar();break;
      case 'visible':case 'lock':{
        const prop=key==='visible'?'hidden':'locked';l[prop]=!l[prop];
        if(!usable(layers,layers.find(a=>a.id===this.active)))this.active=layers.find(a=>usable(layers,a))?.id||arg;
        this.changed();break;
      }
      case 'moveLayer':popup(layers.filter(l=>usable(layers,l)).map(l=>['toLayer:'+l.id,l.name,null,null,o?.layer===l.id]));break;
      case 'toLayer':chosen.forEach(a=>{a.layer=arg;delete a.slot;});this.active=arg;this.changed();break;
      case 'layerOptions':this.layerOptions(l,at);break;
      case 'addLayer':
        this.dialog('New layer','Layers','<label>Layer name'+input('name','Layer '+(layers.length+1))+'</label>','Add layer',data=>{
          if(!data.name.trim())throw Error('Enter a name.');
          const layer={id:uid(),name:data.name.trim(),color:palette[layers.length%palette.length]};
          layers.unshift(layer);this.active=layer.id;this.ids=[];this.changed();
        });break;
      case 'renameLayer':confirmRename(l.name,'Rename layer',v=>l.name=v);break;
      case 'deleteLayer':
        if(subtree(layers,l).length===layers.length)throw Error('Keep at least one layer.');
        this.dialog('Delete layer?','Trash2','<p>Remove '+esc(l.name)+' and all its nested layers and objects?</p>','Delete',()=>{
          const removed=new Set(subtree(layers,l).map(a=>a.id));
          d.layers=layers.filter(a=>!removed.has(a.id));d.objects=d.objects.filter(o=>!removed.has(o.layer));this.changed();
        });break;
      case 'raise':case 'lower':{
        d.layers=moveLayer(layers,l,key==='raise'?-1:1);this.changed();
        break;
      }
    }
  }
  run(cmd,anchor){this.command(cmd,anchor).catch(e=>this.notice(e.message));}
  bind(){
    const hideTip=()=>{clearTimeout(tipTimer);tip.hidden=true;};
    document.addEventListener('pointerdown',e=>{
      if(!flyout.contains(e.target))this.closeMenu();
      hideTip();
    },true);
    document.addEventListener('click',e=>{
      const button=e.target.closest('[data-cmd]');
      if(button)this.run(button.dataset.cmd,button);
      if(e.target===modal&&e.clientX) {
        const r=modal.getBoundingClientRect();
        if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)modal.close();
      }
    });
    $('#layers').addEventListener('contextmenu',e=>{
      const l=e.target.closest('[data-layer]');if(!l)return;
      e.preventDefault();this.layerOptions(this.d.layers.find(a=>a.id===l.dataset.layer),{x:e.clientX,y:e.clientY});
    });
    $('#layers').addEventListener('dblclick',e=>{
      const l=e.target.closest('[data-layer]');if(l)this.layerOptions(this.d.layers.find(a=>a.id===l.dataset.layer),l);
    });
    $('#properties').addEventListener('change',e=>{
      if(!e.target.dataset.key)return;
      try{this.updateProperty(e.target.dataset.key,e.target.value);}
      catch(err){this.notice(err.message);this.syncFields();}
    });
    $('#properties').addEventListener('focusin',e=>{if(e.target.type==='text')e.target.select();});
    $('#toolbar').addEventListener('pointerover',e=>{
      const el=e.target.closest('[data-tip]');if(!el||e.pointerType==='touch')return;
      hideTip();
      tipTimer=setTimeout(()=>{
        tip.innerHTML=esc(el.dataset.tip)+'<span>'+esc(el.dataset.shortcut)+'</span>';tip.hidden=false;
        const r=el.getBoundingClientRect();
        tip.style.left=Math.min(innerWidth-tip.offsetWidth-7,innerWidth<=700?r.left:r.right+15)+'px';
        tip.style.top=(innerWidth<=700?r.bottom+8:r.top+3)+'px';
      },320);
    });
    $('#toolbar').addEventListener('pointerout',hideTip);
    document.addEventListener('keydown',e=>this.hotkey(e));
    document.addEventListener('keyup',e=>{if(e.code==='Space'){this.board.space=false;this.board.cursor();}});
    window.addEventListener('blur',()=>{this.board.space=false;this.board.cursor();});
    $('#file').onchange=e=>this.importFile(e.target.files[0]);
    window.addEventListener('dragover',e=>{
      if(!e.dataTransfer.types.includes('Files'))return;
      e.preventDefault();$('#drop').hidden=false;
    });
    window.addEventListener('dragleave',e=>{if(!e.relatedTarget)$('#drop').hidden=true;});
    window.addEventListener('drop',e=>{
      e.preventDefault();$('#drop').hidden=true;
      if(!modal.open)this.importFile(e.dataTransfer.files[0]);
    });
    document.addEventListener('paste',e=>{
      if(modal.open||e.target.matches('input,textarea'))return;
      const text=e.clipboardData?.getData('text/plain')?.trim()||'';
      if(text.startsWith('<svg')){e.preventDefault();this.importFile(new File([text],'Clipboard.svg'));}
    });
    document.fonts.ready.then(()=>this.board.updateView());
  }
  hotkey(e){
    if(modal.open)return;
    const k=e.key.toLowerCase(),ctrl=e.ctrlKey||e.metaKey,b=this.board;
    if(e.target.matches('input,select,textarea')){
      if(k==='enter'){e.preventDefault();e.target.blur();$('#stage').focus();}
      if(k==='escape'){e.preventDefault();e.target.value=e.target.defaultValue;this.sidebar();$('#stage').focus();}
      if(ctrl&&k==='s'){e.preventDefault();e.target.blur();this.run(e.shiftKey?'projectFile':'save');}
      return;
    }
    if(ctrl&&k==='f'){e.preventDefault();this.findText();return;}
    if(b.rulers.drag){if(k==='escape')b.rulers.cancel();return;}
    if(ctrl&&k===';'){e.preventDefault();this.run('guideToggle:'+(e.altKey?'lockGuides':'showGuides'));return;}
    const guide=b.rulers.selected&&this.d.guides.find(g=>g.id===b.rulers.selected);
    if(guide&&(k==='delete'||k==='backspace')){e.preventDefault();b.rulers.remove(guide.id);return;}
    if(guide&&k==='enter'){e.preventDefault();b.rulers.edit(guide.axis,guide);return;}
    if(k==='escape'){
      b.rulers.deselect();
      if(!flyout.hidden){this.closeMenu();return;}
      if(b.drag){b.cancel();this.sidebar();return;}
      this.use('select');this.select([]);return;
    }
    if(k===' '&&!ctrl){
      e.preventDefault();b.space=true;b.cursor();return;
    }
    if(b.drag)return;
    let cmd;
    if(ctrl){
      cmd={z:e.shiftKey?'redo':'undo',y:'redo',o:'open',s:e.shiftKey?'projectFile':'save',i:'import',g:e.shiftKey?'ungroup':'group',a:'selectAll',d:'duplicate',c:'copy',x:'cut',v:'paste',n:e.altKey?'new':null}[k];
      if(k==='v'&&!this.clipboard.length)return;
    }else{
      if(k==='a'&&this.tool==='select'){e.preventDefault();this.run('editPoints');return;}
      if(k==='enter'&&this.tool==='path'){e.preventDefault();b.endPath();return;}
      const arrows={arrowleft:[-1,0],arrowright:[1,0],arrowup:[0,-1],arrowdown:[0,1]}[k];
      if(arrows&&this.ids.length){
        e.preventDefault();
        const step=(this.d.snapGrid?this.d.grid:.01)*(e.shiftKey?10:1);
        this.chosen.forEach(o=>{o.x=round(o.x+arrows[0]*step);o.y=round(o.y+arrows[1]*step);});
        this.changed();return;
      }
      cmd={delete:'delete',backspace:'delete','+':'in','=':'in','-':'out','0':'fit',g:'toggle:showGrid','?':'help',r:'rotate','[':'back',']':'front'}[k]||(keys[k]?'tool:'+keys[k]:null);
    }
    if(cmd){e.preventDefault();this.run(cmd);}
  }
}
async function start(){
  initUI();
  let doc;
  try{
    const id=localStorage.getItem('svgfloor.current');
    if(id){const saved=await store('get',id);if(saved)doc=JSON.parse(saved.content);}
  }catch{}
  new Editor(doc||demo());
}
start();

import {ancestry,usable} from './layers.js?v=11c0d3e60e';
import {icon} from './icons.js?v=f067f74fa7';
import {esc,round,asUnit,label,formatArea,polygonArea,isLinear,unitNames,names,bounds,lineEnds,sides,sideNames,sideKeys} from './geometry.js?v=f175c62924';
import {symbols} from './symbols.js?v=fcb2d2accc';
export const $=s=>document.querySelector(s);
export const tools=[
  ['select','MousePointer2','Selection','V'],['hand','Hand','Hand','H'],null,
  ['wall','Wall','Wall','W'],['rect','Square','Rectangle','M'],['ellipse','Circle','Ellipse','L'],['line','Slash','Line','\\'],['path','PenTool','Pen','P'],['text','Type','Text','T'],null,
  ['dimension','Ruler','Measure & dimension','D'],['furniture','Sofa','Furniture & fixtures','F']
];
const typeIcons={rect:'Square',ellipse:'Circle',line:'Slash',text:'Type',dimension:'Ruler',wall:'Wall',symbol:'Sofa',polygon:'Pentagon',path:'PenTool',group:'Group',art:'FileImage'};
export function initUI(){
  document.querySelectorAll('[data-icon]').forEach(n=>n.innerHTML=icon(n.dataset.icon));
  document.querySelectorAll('button[title]').forEach(n=>n.setAttribute('aria-label',n.title));
  $('#toolbar').innerHTML=tools.map(t=>t?`<button class="tool" data-cmd="tool:${t[0]}" aria-label="${t[2]}" data-tip="${t[2]}" data-shortcut="${t[3]}">${icon(t[1],20)}</button>`:'<hr>').join('');
}
export const btn=(cmd,ico,title,cls='')=>`<button type="button" class="${cls}" data-cmd="${cmd}" title="${esc(title)}" aria-label="${esc(title)}">${icon(ico,16)}</button>`;
export const action=(cmd,text,ico='',css='outline')=>`<button type="button" data-cmd="${cmd}" class="${css}">${ico?icon(ico,16):''}${esc(text)}</button>`;
export const field=(key,value,suffix='',prefix='',name=key)=>`<div class="field">${prefix?'<span>'+esc(prefix)+'</span>':''}<input aria-label="${esc(name)}" autocomplete="off" data-key="${key}" name="${key}" value="${esc(value)}" inputmode="decimal">${suffix?'<span>'+esc(suffix)+'</span>':''}</div>`;
export const input=(key,value='',max=80)=>`<input type="text" name="${key}" data-key="${key}" maxlength="${max}" value="${esc(value)}" required autocomplete="off">`;
export const row=(text,control,ico)=>`<div class="row"><span>${ico?icon(ico,16):''}${text}</span>${control}</div>`;
export const selectBtn=(key,value)=>`<button class="selectBtn" data-cmd="${key}">${esc(value)}${icon('ChevronDown',15)}</button>`;
const toggle=(key,val,name,ico)=>`<div class="row check"><span>${ico?icon(ico,16):''}${name}</span><button role="switch" aria-label="${name}" aria-checked="${!!val}" data-cmd="toggle:${key}" class="switch"></button></div>`;
const swatch=color=>`<i class="swatch" style="background:${color}"></i>`;
export const title=(name,ico,more='')=>`<div class="sectionTitle">${icon(ico,18)}${esc(name)}<span class="space"></span>${more}</div>`;
export function settings(d) {
  return title('Plan settings','SlidersHorizontal')+
    row('Scale',selectBtn('scale','1:'+d.scale))+
    row('Units',selectBtn('units',unitNames[d.unit]))+
    row('Grid size',field('grid',asUnit(d.grid,d.unit),d.unit,'','Grid size'))+
    '<hr>'+toggle('showGrid',d.showGrid,'Show grid','Grid3X3')+
    toggle('snapGrid',d.snapGrid,'Snap to grid','Magnet')+
    toggle('snapObjects',d.snapObjects,'Snap to objects','Scan')+
    '<button class="guidesRow" data-cmd="guides" title="Drag blue guides from the top or left ruler">'+icon('Ruler',16)+'Guides<span class="space"></span><small>'+(d.guides?.length||0)+'</small>'+icon('ChevronDown',14)+'</button>';
}
const colorField=(key,c)=>`<div class="field"><input type="color" aria-label="${key} color" data-key="${key}" value="${c==='none'?'#ffffff':c}"><input data-key="${key}" aria-label="${key} value" value="${c==='none'?'None':c.toUpperCase()}" maxlength="7"></div>`;
export function sideButtons(o) {
  const controls=sideKeys(o).map(side=>{
    const checked=Object.hasOwn(sides(o),side);
    return `<button data-cmd="side:${side}" title="${checked?'Remove':'Add'} ${side} measurement" aria-pressed="${checked}"><i class="edge ${side}"></i>${sideNames[side]}</button>`;
  });
  return '<div class="measureTools"><div class="heading">Measurements</div><div class="edgeButtons">'+controls.join('')+'</div></div>';
}
export function unitSelect(key,selected,unit,squared=false) {
  const suffix=squared?'²':'';
  return '<select aria-label="'+esc(key.replace('side-','')+' measurement unit')+'" data-key="'+key+'" name="'+key+'">'+
    '<option value="auto">Plan ('+unit+suffix+')</option>'+
    Object.keys(unitNames).map(u=>'<option value="'+u+'" '+(u===selected?'selected':'')+'>'+u+suffix+'</option>').join('')+'</select>';
}
function measurements(o,d) {
  if(o.type==='dimension')return row('Unit',unitSelect('unit',o.unit,d.unit));
  let html=sideButtons(o);
  for(const [key,unit] of Object.entries(sides(o))){
    html+=row(sideNames[key]+' unit',unitSelect('side-'+key,unit,d.unit));
  }
  if(Object.keys(sides(o)).length)html+=row('Label size',field('dimSize',asUnit(o.dimSize||o.size||.22,d.unit),d.unit,'','Measurement label size'));
  if(o.showArea||o.area!=null)html+=row('Area unit',unitSelect('areaUnit',o.areaUnit,d.unit,true));
  return html;
}
export function inspector(d,chosen) {
  if (!chosen.length) return settings(d);
  const single=chosen.length===1,o=single?chosen[0]:bounds(chosen),u=d.unit;
  const linear=isLinear(o),start=linear?lineEnds(o)[0]:o;
  const value=(key,m,pre='',desc=key)=>field(key,asUnit(m,u),u,pre,desc);
  const multiple=(!single?chosen.length+' selected':o.type==='symbol'?o.name:names[o.type]);
  let html=title(multiple,typeIcons[o.type]||'SquareDashed',btn('deselect','X','Deselect (Esc)'));
  if(o.type==='text') html+='<div class="gap"><label>Text'+input('text',o.text,500)+'</label></div>';
  if (single) {
    html+='<div class="grid2 gap">'+value('x',start.x,'X','X position')+value('y',start.y,'Y','Y position');
    if (linear) html+=value('w',o.w,'L','Length');
    else if (o.type!=='text') html+=value('w',o.w,'W','Width')+value('h',o.h,'H','Height');
    if (o.type==='text') html+=value('size',o.size,'T','Text size');
    html+=field('angle',round(o.angle,3),'°','↻','Rotation')+'</div>';
    if (o.type==='dimension') html+=row('Line offset',value('offset',o.offset||0))+row('Text size',value('size',o.size));
    const area=polygonArea(o);
    if(area!==null) html+='<div class="meta">Area<strong>'+formatArea(area,o.areaUnit||u)+'</strong></div>'+toggle('showArea',o.showArea,'Label area');
    html+=measurements(o,d);
    if(o.type==='text'&&o.area!=null) html+=row('Area label',field('area',o.area,'m²'));
    if (o.type==='text') html+=toggle('bold',o.bold,'Bold');
    html+='<hr>';
    if(['rect','ellipse','text','polygon'].includes(o.type)) html+=row('Fill',colorField('fill',o.fill));
    if(['rect','ellipse','path','line','wall','dimension','polygon'].includes(o.type)){
      html+=row('Stroke',colorField('stroke',o.stroke))+row(o.type==='wall'?'Thickness':'Stroke width',value('strokeWidth',o.strokeWidth));
    }
    html+=row('Opacity',field('opacity',round(o.opacity*100,1),'%'));
    if(o.type==='art') html+='<div class="split gap">'+action('calibrate','Calibrate scale','Ruler')+action('ungroup','Ungroup')+'</div>';
    if (o.type==='group') html+='<div class="split gap">'+action('ungroup','Ungroup','Ungroup')+'</div>';
    if(o.type==='symbol') html+='<div class="split gap">'+action('flipX','Flip X','FlipHorizontal2')+action('flipY','Flip Y','FlipVertical2')+'</div>';
  } else {
    html+='<div class="small">'+label(o.w,u)+' × '+label(o.h,u)+'</div><div class="heading">Align</div><div class="split">'+
      ['StartVertical','CenterVertical','EndVertical','StartHorizontal','CenterHorizontal','EndHorizontal'].map((a,i)=>btn('align:'+i,'Align'+a,['Left','Center horizontally','Right','Top','Center vertically','Bottom'][i])).join('')+'</div><div class="split gap">'+action('group','Group','Group')+'</div>';
  }
  const layer=d.layers.find(l=>l.id===chosen[0].layer);
  html+='<div class="gap">'+row('Layer',selectBtn('moveLayer',chosen.every(s=>s.layer===layer.id)?layer.name:'Mixed'))+'</div>';
  html+='<div class="split gap">'+btn('back','ArrowDownToLine','Send to back')+btn('front','ArrowUpToLine','Bring to front')+btn('rotate','RotateCw','Rotate 90°')+btn('duplicate','CopyPlus','Duplicate (Ctrl+D)')+btn('delete','Trash2','Delete','danger')+'</div>';
  return html;
}
export function layerList(d,active,expanded,selected) {
  const counts=new Map();
  for(const l of d.layers)if(l.parent)counts.set(l.parent,(counts.get(l.parent)||0)+1);
  return title('Layers','Layers','<small class="layerCount">'+d.layers.length+'</small>'+btn('addLayer','Plus','Add layer'))+d.layers.map(l=>{
    const parents=ancestry(d.layers,l);
    if(parents.some(p=>!expanded.has(p.id)))return '';
    const opened=expanded.has(l.id),nested=counts.get(l.id);
    const indent=Math.min(5,parents.length)*13,muted=parents.some(a=>a.locked||a.hidden);
    const fullName=esc(l.name);
    const indentStyle='style="--indent:'+indent+'px"';
    let html=`<div class="layer ${active===l.id?'active':''}" data-layer="${l.id}" ${indentStyle}>
      ${btn('expand:'+l.id,opened?'ChevronDown':'ChevronRight',nested?'Show nested layers':'Show objects')}
      <button class="name ${l.hidden||muted?'faded':''}" data-cmd="active:${l.id}" title="${fullName} · Layer options on right-click">${swatch(l.color)}<span>${fullName}</span>${nested?'<small>'+nested+'</small>':''}</button>
      ${btn('visible:'+l.id,l.hidden?'EyeOff':'Eye',l.hidden?'Show layer':'Hide layer',l.hidden?'':'vis')}
      ${btn('lock:'+l.id,l.locked?'Lock':'LockOpen',l.locked?'Unlock layer':'Lock layer',l.locked?'toggled':'')}
    </div>`;
    if(opened) {
      html+='<div class="layer child" '+indentStyle+'><button class="name" data-cmd="layerOptions:'+l.id+'">'+icon('Settings2',14)+'Layer options</button></div>';
      html+=d.objects.filter(o=>o.layer===l.id).reverse().map(o=>`<div class="layer child ${selected.includes(o.id)?'active':''}" ${indentStyle}><button ${!usable(d.layers,l)?'disabled':''} class="name" title="${esc(o.name)}" data-cmd="select:${o.id}">${icon(typeIcons[o.type],14)}<span>${esc(o.name)}</span></button></div>`).join('');
    }
    return html;
  }).join('');
}
export function menu(items) {
  return '<div class="menu">'+items.map(t=>!t?'<hr>':`<button type="button" data-cmd="${t[0]}" class="${t[4]?'current':''}">${t[2]?icon(t[2],16):''}${esc(t[1])}${t[3]?'<small>'+esc(t[3])+'</small>':''}${t[4]?'<span class="space"></span>'+icon('Check',14):''}</button>`).join('')+'</div>';
}
export function library() {
  return title('Furniture & fixtures','Sofa')+'<div class="library grid3">'+Object.entries(symbols).map(([id,[name,w,h,d]])=>
    `<button data-cmd="symbol:${id}"><svg viewBox="-4 -4 ${w*100+8} ${h*100+8}">${d}</svg>${esc(name)}</button>`).join('')+'</div>';
}
export function shortcuts(){
  return [['Select / pan','V / H or Space'],['Wall / rectangle / ellipse','W / M / L'],['Line / pen / text','\\ / P / T'],['Dimension / furniture','D / F'],['Enter exact dimensions','Click once with tool'],['Constrain / ignore snaps','Shift / Alt'],['Add to selection','Shift + click'],['Move / larger step','Arrows / Shift + arrows'],['Duplicate / rotate 90°','Ctrl + D / R'],['Copy, cut, paste','Ctrl + C, X, V'],['Group / ungroup','Ctrl + G / Ctrl + Shift + G'],['Undo / redo','Ctrl + Z / Ctrl + Shift + Z'],['Grid / fit view','G / 0'],['New guide','Drag from ruler'],['Show or hide guides','Ctrl + ;'],['Edit a guide','Double-click'],['Snap guide to grid','Shift + drag'],['Zoom','Wheel or + / −'],['Save / open / import','Ctrl + S / O / I'],['Finish pen / cancel','Enter / Esc']].map(([a,b])=>`<div class="keys">${a}<kbd>${b}</kbd></div>`).join('')+'<p class="gap small">On Mac, use ⌘ in place of Ctrl. Right-click a layer for more options. Double-click a shape to edit its measurements.</p>';
}

import {blank,create,lineBetween,uid} from './geometry.js?v=f175c62924';

const g=(x,y,content,a=0)=>`<g transform="translate(${x} ${y}) rotate(${a})">${content}</g>`;
const r=(x,y,w,h,fill='#fff',radius=0,stroke='#788698',s=1.5)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${radius}" fill="${fill}" stroke="${stroke}" stroke-width="${s}"/>`;
const p=(d,stroke='#7b8b9b',s=1.5,fill='none')=>`<path d="${d}" stroke="${stroke}" stroke-width="${s}" fill="${fill}"/>`;
const c=(x,y,radius,fill,stroke='#7b8b9b',s=1.5)=>`<circle cx="${x}" cy="${y}" r="${radius}" fill="${fill}" stroke="${stroke}" stroke-width="${s}"/>`;
const repeat=(n,fn)=>Array.from({length:n},(_,i)=>fn(i)).join('');
const shadow=(x,y,w,h,rad=4)=>r(x+1.5,y+4,w,h,'#23334216',rad,'none');
const plant=c(0,0,31,'#334d3818','none')+c(0,0,25,'#f8f6ea','#89988c')+c(0,0,20,'#746a54','#6a624f')+
  repeat(10,i=>g(0,0,p('M0 0 Q-16 -23 0 -'+(31+(i*7)%10)+' Q17 -20 0 0Z','#507f59',1.25,['#81b47c','#8ab988','#6fa46f','#a2c993'][i%4])+p('M0 -2 0 -27','#558459',1),i*36+14))+
  repeat(6,i=>g(0,0,p('M0 0 Q-11 -15 0 -23 Q12 -13 0 0','#53875b',1.3,i%2?'#add697':'#91c07e')+p('M0 0 0 -15','#6e9a64',.9),i*60))+c(0,0,4,'#59865c','none');
const pot=(x,y,k=.48)=>g(x,y,`<g transform="scale(${k})">${plant}</g>`);
function chair(light=false){
  const tone=light?'#dce7f3':'#c4cfdc',edge=light?'#7b91ac':'#617184';
  return shadow(-27,-27,54,55,13)+r(-24,-23,48,46,tone,10,edge,1.8)+r(-27,-27,54,12,light?'#bed0e5':'#92a2b5',6,edge,1.8)+
    r(-28,-13,6,26,tone,3,edge)+r(22,-13,6,26,tone,3,edge);
}
const workstation=r(0,0,140,75,'#fffdfa',3,'#9b938b',1.5)+
  r(57,48,26,17,'#dde3e8',3)+r(65,49,10,12,'#b3c0cc',1)+
  r(42,44,56,8,'#68798e',2,'#445469',1.4)+r(46,45,48,2,'#b5c8d6',0,'none')+
  r(50,22,40,15,'#ebeff3',2,'#8997a8',1.4)+p('M54 26h32M54 30h32M59 34h21','#a0afbd',1.3)+
  r(98,22,9,13,'#ecf1f5',4,'#8997a8')+g(70,-24,chair());
const bench=shadow(0,0,280,150)+workstation+g(140,0,workstation)+g(280,150,workstation,180)+g(140,150,workstation,180)+
  p('M0 75H280M140 0V150','#9b938b',2)+pot(20,58,.38)+pot(259,92,.42)+g(118,45,r(-9,-12,18,24,'#edc9a1',2,'#b99978')+p('M-5 -12V12','#b99978'),12);
const conference=repeat(3,i=>g(52+i*98,-21,chair(true))+g(52+i*98,146,chair(true),180))+
  g(-20,62.5,chair(true),-90)+g(320,62.5,chair(true),90)+shadow(0,0,300,125,31)+
  r(0,0,300,125,'#ffffff',31,'#71859c',2.2)+r(114,56,72,13,'#e2e8ee',6,'#a2afc0')+
  c(124,62,2,'#708090','none')+c(176,62,2,'#708090','none')+
  g(65,82,r(-15,-11,30,22,'#f5f7fa',1)+p('M-10 -5H8M-10 0H5M-10 5H8','#a4b3c2',1),-13)+pot(240,55,.45);
const cushion=(x,y,a)=>g(x,y,r(-18,-18,36,36,'#edf2e8',6,'#7e978c',1.5)+p('M-14 -12Q-10 -17 10 -14M12 14H-6','#b0c1b6',1),a);
const sofa=shadow(0,0,255,92,10)+r(0,0,255,92,'#afc7bd',10,'#647f78',2)+
  repeat(3,i=>r(17+i*74,5,73,69,'#d0e0d7',7,'#809a90',1.6)+r(16+i*74,68,76,21,'#bbd2c7',6,'#809a90',1.6))+
  r(1,1,18,88,'#b6cfc4',7,'#718c82')+r(236,1,18,88,'#b6cfc4',7,'#718c82')+cushion(47,43,-17)+cushion(205,42,18);
const loungeChair=shadow(0,0,89,85,21)+r(0,0,89,85,'#d8ae85',21,'#a38364',2)+r(14,4,61,65,'#efd2ad',12,'#ad8e6e')+
  r(9,65,71,18,'#e4be94',9,'#a78969')+r(1,7,15,62,'#eac69c',7,'#a78969')+r(73,7,15,62,'#eac69c',7,'#a78969');
const coffee=c(56,58,54,'#2a3c4e15','none')+c(55,55,54,'#fffcf6','#a18e76',2)+
  g(38,61,r(-12,-19,24,38,'#ccd8df',1,'#7897a4')+r(-10,-20,23,36,'#e6edf2',1,'#7897a4')+p('M-6 -12H9M-6 -8H6','#9eaebb',1.5),-15)+pot(72,40,.34);
const kitchen=r(0,0,65,320,'#fffefa',0,'#8e998e',2)+repeat(4,i=>p('M0 '+64*(i+1)+'H65','#a8b2a7'))+
  r(7,70,51,83,'#dce3e4',5,'#879598',1.8)+r(12,75,38,53,'#f7faf9',4,'#879598')+c(30,101,4,'#b8c5c6')+r(41,98,19,6,'#c7d2d3',3)+
  p('M15 134H50M15 139H50M15 144H50','#a1b0b3',1.4)+
  r(5,196,55,53,'#ecefef',2,'#899397')+repeat(4,i=>c(19+27*(i%2),210+25*Math.floor(i/2),i===1?10:8,'#f9faf9','#71828c',1.7))+pot(33,288,.52);
const cabinet=r(0,0,187,51,'#f5ead7',2,'#aa9d89',1.7)+p('M62 0v51M124 0v51M21 5h20M82 5h20M145 5h20','#aa9d89');
const island=shadow(0,0,78,185)+r(0,0,78,185,'#fffdfa',5,'#a79c8a',1.8)+repeat(3,i=>c(-21,31+i*61,21,'#f3d9b7','#b59a79',2)+c(-21,31+i*61,16,'none','#d5b391',1))+pot(37,34,.43);
const door=p('M0 0V100H4V0Z','#556174',1.8,'#fdfefe')+p('M4 0A96 100 0 0 1 100 100','#667384',1.7);
const windowGraphic=r(0,0,200,20,'#f5faff',0,'#374254',2)+r(0,6,200,8,'#bbd9ed',0,'#657c90',1.6)+r(98,0,4,20,'#555f70',0,'none');
const pallet=r(0,0,120,80,'#f9edda',1,'#9c7854',2)+repeat(5,i=>r(1,i*16+1,118,11,'#edd3af',1,'#ae8b68',1.5));
export const symbols={
  desk:['Desk',1.4,1.27,g(0,52,workstation)],bench:['Workstations',2.8,2.54,g(0,52,bench)],
  meeting:['Meeting table',4,2.25,g(50,50,conference)],chair:['Chair',.56,.54,g(28,27,chair())],
  table:['Table',1.6,.8,r(0,0,160,80,'#fffaf2',3,'#9f9689',2)],plant:['Plant',.8,.8,g(40,40,plant)],
  sofa:['Sofa',2.55,.92,sofa],armchair:['Armchair',.89,.85,loungeChair],coffee:['Coffee table',1.1,1.1,coffee],
  door:['Door',1,1,door],window:['Window',2,.2,windowGraphic],cabinet:['Cabinet',1.87,.51,cabinet],
  kitchen:['Counter',.65,3.2,kitchen],island:['Island',1.2,1.85,g(42,0,island)],pallet:['Pallet',1.2,.8,pallet],
  rug:['Rug',3.3,2.32,r(0,0,330,232,'#f8f6ef',8,'#c7bead',1.6)+r(8,8,314,216,'none',5,'#d8d1c5',1.2)+repeat(38,i=>p('M'+(17+i*8)+' 16v200','#e9e4dc',1.2))],
  bed:['Bed',1.8,2.1,r(0,0,180,210,'#ffffff',6)+r(8,8,78,42,'#e9edf4',8)+r(94,8,78,42,'#e9edf4',8)+r(0,55,180,155,'#dbe7f3',5)+r(0,55,180,28,'#edf4fc',5)],
  shelf:['Shelving',2.4,.8,r(0,0,240,80,'#e3ebf2',0,'#63798b',2)+repeat(3,i=>p(`M${80*i} 0l80 80v-80l-80 80Z`,'#8fa2b2',1.5))]
};
export function furniture(key,layer,x,y,extra={}) {
  const [name,w,h]=symbols[key];
  return create('symbol',layer,{name,symbol:key,x,y,w,h,strokeWidth:0,...extra});
}
export function symbolSVG(o) {
  const [,w,h,markup]=symbols[o.symbol];
  return `<g transform="scale(${o.w/(w*100)} ${o.h/(h*100)})">${markup}</g>`;
}

export function demo() {
  const doc=blank('Office layout');
  doc.layers=[['Dimensions','#f2a74c'],['Labels','#9981e4'],['Furniture','#4c83ee'],['Walls','#62758f'],['Floors','#64b796']].map(([name,color],i)=>({id:uid(),name,color,locked:i===4}));
  const [dims,labels,furn,walls,floors]=doc.layers.map(l=>l.id);
  const put=(type,layer,fields)=>doc.objects.push(create(type,layer,fields));
  const symbol=(key,x,y,fields={},layer=furn)=>doc.objects.push(furniture(key,layer,x,y,fields));
  const floor=(name,x,y,w,h,fill)=>put('rect',floors,{name,x,y,w,h,fill,strokeWidth:0});
  floor('Office floor',.1,.1,13.8,8.8,'#fffefa');
  floor('Meeting room floor',.1,.1,4.9,4.4,'#eaf2fc');
  floor('Lounge floor',.1,4.5,4.9,4.4,'#fbf2e6');
  floor('Kitchen floor',10,5.2,3.9,3.7,'#eaf4ef');
  const wall=(x,y,x2,y2,strokeWidth=.2)=>put('wall',walls,{...lineBetween({x,y},{x:x2,y:y2}),strokeWidth});
  wall(0,.1,14,.1);wall(.1,0,.1,9);wall(13.9,0,13.9,9);
  wall(0,8.9,6.6,8.9);wall(8.6,8.9,14,8.9);
  wall(5,.1,5,3.2,.14);wall(5,4.2,5,5.02,.14);wall(5,6.02,5,8.95,.14);wall(.1,4.5,5.05,4.5,.14);
  wall(9.93,5.2,13.9,5.2,.14);wall(10,5.2,10,5.6,.14);wall(10,6.65,10,8.9,.14);
  const win=(cx,cy,w,angle=0)=>symbol('window',cx-w/2,cy-.1,{w,angle},walls);
  win(2.5,.1,2.6);win(7.5,.1,2.4);win(11.6,.1,2.4);
  win(.1,2.24,2.06,90);win(.1,6.8,1.76,90);win(13.9,2.64,2.5,90);win(13.9,7.23,1.52,90);
  win(2.52,8.9,2.34);win(11.83,8.9,1.62);
  symbol('door',4.00,3.2,{angle:-90},walls);
  symbol('door',4.00,5.02,{angle:-90,flipX:true},walls);
  symbol('door',10,5.6,{angle:90,w:1.05,h:1.05},walls);
  symbol('door',6.6,7.9,{},walls);symbol('door',7.6,7.9,{flipX:true},walls);
  symbol('meeting',.55,.74);symbol('plant',.36,3.47,{w:.76,h:.76});
  symbol('bench',6.02,.76);symbol('bench',10.07,.76);
  symbol('plant',5.26,.3,{w:.75,h:.75});symbol('plant',12.79,4.04,{w:.87,h:.87});
  symbol('rug',1.03,5.90,{w:3.18,h:2.33});
  symbol('sofa',-.41,6.38,{angle:90});
  symbol('armchair',3.24,7.22,{angle:-48});
  symbol('coffee',1.94,6.49);
  symbol('plant',.42,4.81,{w:.75,h:.75});
  symbol('plant',4.17,7.95,{w:.62,h:.62});
  symbol('kitchen',13.14,5.4,{h:3.4});symbol('cabinet',11.24,8.25,{w:1.9,h:.55});
  symbol('island',10.64,6.66,{w:1.07,h:1.48});
  symbol('cabinet',4.67,6.98,{angle:90,w:1.4,h:.5});symbol('plant',5.29,7.81,{w:.75,h:.75});
  symbol('plant',8.9,7.72,{w:.86,h:.86});
  const room=(text,x,y,area)=>put('text',labels,{name:text,text,area,x:x-1.42,y:y-.29,w:2.84,h:.58,size:.263,fill:'#2b384c',bold:true,strokeWidth:0});
  room('Meeting room',2.54,3.57,22.5);room('Lounge',2.57,5.31,22.5);
  room('Open office',9.46,4.21,46.8);room('Kitchen',11.66,6.02,15.2);room('Entrance',7.59,6.96,19);
  const dim=(x,y,x2,y2,offset)=>put('dimension',dims,{...lineBetween({x,y},{x:x2,y:y2}),offset,size:.235,stroke:'#536783',strokeWidth:.016});
  dim(0,0,14,0,-.8);dim(0,9,0,0,-.8);
  dim(0,9,5,9,.78);dim(5,9,10,9,.78);dim(10,9,14,9,.78);
  dim(14,5.2,14,0,.8);dim(14,9,14,5.2,.8);
  return doc;
}

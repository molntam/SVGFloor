import {placeEditable,sourceSheet,editLabel,labelAnchor,canvasPoint,movePoint,pathCommands,pathBounds} from '../vectors.js';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {blank,create,sides,sideKeys,sideLayout,toggleSide} from '../geometry.js';
import {readSVG,importLayers,readProject} from '../files.js';
import {moveLayer,usable,subtree} from '../layers.js';
import {snapGuides,initGuides} from '../guides.js';
import {exportSvg,visible} from '../render.js';
import {makePDF} from '../pdf.js';
import {pdfPath} from '../pdf-path.js';

function node(localName,attrs={},children=[],textContent=''){
  return {
    localName,children,childNodes:children,textContent,nodeType:1,id:attrs.id,classList:[],
    attributes:Object.entries(attrs).map(([name,value])=>({name,localName:name.split(':').pop(),value})),
    getAttribute:key=>attrs[key]??null,hasAttribute:key=>Object.hasOwn(attrs,key),
    querySelectorAll(tag){return children.flatMap(n=>[...(tag==='*'||n.localName===tag?[n]:[]),...n.querySelectorAll(tag)]);},
    querySelector(tag){return this.querySelectorAll(tag)[0];}
  };
}
function svgDocument(t,children,attrs={}){
  const root=node('svg',{width:'420mm',height:'297mm',viewBox:'0 0 42000 29700',...attrs},children);
  const old=globalThis.DOMParser;
  globalThis.DOMParser=class{
    parseFromString(){return {documentElement:root,querySelector:n=>root.querySelector(n),getElementsByTagName:n=>root.querySelectorAll(n)};}
  };
  t.after(()=>{if(old)globalThis.DOMParser=old;else delete globalThis.DOMParser;});
}
const layer=(name,children,attrs={})=>node('g',{'inkscape:groupmode':'layer','inkscape:label':name,...attrs},children);
const object=id=>node('rect',{id,x:'2000',y:'1000',width:'2000',height:'800'});
const sheet={x:0,y:0,w:42,h:29.7};
const measure=parts=>parts.map(()=>({x:2000,y:1000,width:2000,height:800}));

test('Nested import preserves scale, order, transforms, names and parent visibility',t=>{
  svgDocument(t,[
    node('title',{},[],'Floor plan (1:100)'),
    layer('Walls',[object('base')]),
    layer('Fixtures',[object('below'),layer('Desks',[object('desk')]),object('above'),
      layer('Hidden',[object('spare')],{style:'display:none'})],{transform:'translate(100 50)'})
  ]);
  const art=readSVG('',200);
  assert.deepEqual([art.scale,art.width,art.height],[100,42,29.7]);
  const d={...blank('Layer test',art.scale),sheet,...importLayers(art,sheet,measure)};
  const [fixtures,hidden,desks,walls]=d.layers;
  assert.deepEqual(d.layers.map(l=>l.name),['Fixtures','Hidden','Desks','Walls']);
  assert.equal(hidden.parent,fixtures.id);
  assert.equal(desks.parent,fixtures.id);
  assert.equal(hidden.hidden,true);
  assert.equal(usable(d.layers,hidden),false);
  assert.deepEqual(visible(d).map(o=>o.name),['base','below','desk','above']);
  const desk=visible(d)[2];
  assert.deepEqual([desk.x,desk.y,desk.w,desk.h],[2,1,2,.8]);
  assert.match(desk.markup,/transform="translate\(100 50\)"/);
  const page=exportSvg(d);
  assert.deepEqual([page.mmW,page.mmH],[420,297]);
  assert.match(page.svg,/inkscape:label="Desks"/);
  assert.doesNotMatch(page.svg,/spare/);
  fixtures.locked=true;
  assert.equal(usable(d.layers,desks),false);
  assert.equal(visible(d).length,4);
  fixtures.hidden=true;
  assert.deepEqual(visible(d).map(o=>o.name),['base']);
  assert.deepEqual(subtree(d.layers,fixtures),[fixtures,hidden,desks]);
  assert.deepEqual(moveLayer(d.layers,walls,-1),[walls,fixtures,hidden,desks]);
});

test('Named groups, loose artwork and local paints survive sanitization',t=>{
  svgDocument(t,[node('defs',{},[node('linearGradient',{id:'paint'})]),
    object('base'),node('g',{'data-name':'Fittings'},[node('rect',{fill:'url(#paint)',onclick:'bad()'})]),
    node('g',{id:'Notes'},[object('note')]),node('script')],{'data-floor-scale':'50'});
  const art=readSVG('',200);
  assert.equal(art.stripped,true);
  assert.equal(art.scale,50);
  assert.deepEqual(art.layers.map(l=>l.name),['Notes','Fittings','Artwork 1']);
  const part=art.layers[1].parts[0];
  assert.match(part.markup,/linearGradient id="sf_local_paint"/);
  assert.match(part.markup,/url\(#sf_local_paint\)/);
  assert.doesNotMatch(part.markup,/onclick|script/);
});

test('Plain SVG files retain the single artwork option',t=>{
  svgDocument(t,[object('a'),object('b')]);
  const art=readSVG('',200);
  assert.equal(art.layers.length,0);
  assert.match(art.markup,/sf_local_b/);
});

test('A zero-length path within a layer does not enlarge the imported page',t=>{
  svgDocument(t,[layer('Grid',[node('path',{d:'M2000 16000H2000','stroke-linecap':'round',stroke:'#123456'})])]);
  const art=readSVG('',100);
  const d={...blank('Grid',100),sheet,...importLayers(art,sheet,()=>[{x:2000,y:16000,width:0,height:0}])};
  const page=exportSvg(d);
  assert.deepEqual([page.mmW,page.mmH],[420,297]);
  assert.match(page.svg,/M2000 16000H2000/);
  assert.doesNotMatch(page.svg,/NaN|Infinity/);
});

test('Dimensions follow the measured edge and respect each unit after resizing and reopening',()=>{
  const d=blank(),id=d.layers[0].id;
  const r=create('rect',id,{w:2,h:.8,showArea:true,areaUnit:'cm'});
  for(const side of sideKeys(r))toggleSide(r,side,.15);
  Object.assign(r.sides,{right:'mm',bottom:'cm',left:'in'});
  const dim=create('dimension',id,{w:3.048,h:0,unit:'ft'});
  d.objects.push(r,dim);
  const v=readProject(JSON.stringify(d));
  const [o]=v.objects;
  assert.deepEqual(sides(o),{top:'auto',right:'mm',bottom:'cm',left:'in'});
  const page=exportSvg(v);
  for(const text of ['2.00 m','800 mm','200.0 cm','31.496 in','16000 cm²','10.00 ft'])assert.ok(page.svg.includes('>'+text+'<'),text);
  assert.ok(sideLayout(o,'top').offset<0&&sideLayout(o,'bottom').offset>0);
  assert.ok(sideLayout(o,'left').offset<0&&sideLayout(o,'right').offset>0);
  v.unit='cm';o.h=1.6;
  toggleSide(o,'left',.2);
  const next=exportSvg(v).svg;
  assert.match(next,/1600 mm/);
  assert.doesNotMatch(next,/ in<|2.00 m</);
  assert.match(next,/10.00 ft/);
  o.sides.top='bad';
  assert.throws(()=>readProject(JSON.stringify(v)));
});

test('Vertical and reversed lines measure length on the correct side',()=>{
  const wall=create('wall','f12',{angle:90,h:0,w:3});
  assert.deepEqual(sideKeys(wall),['left','right']);
  assert.equal(sideLayout(wall,'left').length,3);
  assert.ok(sideLayout(wall,'left').offset>0);
  wall.angle=-90;
  assert.ok(sideLayout(wall,'left').offset<0);
  const path=create('art','f12',{lineAxis:'y',w:1e-7,h:4,dimSize:.2});
  assert.deepEqual(sideKeys(path),['left','right']);
  assert.equal(sideLayout(path,'right').length,4);
  assert.equal(sideLayout(path,'right').size,.2);
});

test('Guide snapping uses screen proximity, includes moving edges and stays out of exports',()=>{
  const d=blank();
  d.objects.push(create('rect',d.layers[0].id));
  const before=exportSvg(d);
  d.guides=[{axis:'x',pos:3},{axis:'x',pos:3.04},{axis:'y',pos:1.75}];
  d.lockGuides=true;
  const v=readProject(JSON.stringify(d));
  assert.equal(v.guides.length,3);
  assert.equal(v.lockGuides,true);
  const snap=k=>snapGuides(v,{x:1.03,y:1.8},{x:1,y:2},[{x:0,y:0},{x:2,y:0}],k);
  assert.deepEqual(snap(100),{x:1.04,y:1.75});
  assert.deepEqual(snap(1000),{x:1,y:2});
  v.showGuides=false;
  assert.deepEqual(snap(100),{x:1,y:2});
  v.showGuides=true;v.snapGuides=false;
  assert.deepEqual(snap(100),{x:1,y:2});
  assert.deepEqual(exportSvg(d),before);
  assert.deepEqual(initGuides({}).guides,[]);
});

test('Vector PDF has an A3 page, searchable text and valid cross-reference offsets',async t=>{
  svgDocument(t,[object('test'),node('text',{'font-size':'200'},[],'2.00 m')]);
  const {data,vector}=await makePDF({svg:'',mmW:420,mmH:297});
  assert.equal(vector,true);
  const pdf=Buffer.from(data).toString('latin1');
  assert.match(pdf,/^%PDF-1\.7/);
  assert.match(pdf,/\/MediaBox \[0 0 1190\.55\d+ 841\.88\d+\]/);
  assert.match(pdf,/\/ToUnicode/);
  const xref=Number(pdf.match(/startxref\n(\d+)/)[1]);
  assert.equal(pdf.slice(xref,xref+4),'xref');
  const offsets=pdf.slice(xref).matchAll(/(\d{10}) 00000 n/g);
  let i=0;
  for(const [,n] of offsets)assert.ok(pdf.startsWith(++i+' 0 obj',Number(n)));
  assert.ok(i>=5);
});

test('PDF path conversion handles repeated, relative, smooth and arc segments',()=>{
  const ops=pdfPath('M1 2 3 4h2v-1q1 0 2 1t1 1a1 1 0 0 0 2 0z');
  assert.match(ops,/^1 2 m\n3 4 l\n5 4 l\n5 3 l/);
  assert.match(ops,/10 5 c\nh\n$/);
  assert.throws(()=>pdfPath('M3 5L4'));
});

test('Editable SVG keeps all labels as text and preserves their transformed baselines on edit',t=>{
  svgDocument(t,[node('title',{},[],'Scale 1:100'),layer('Equipment',[
    node('g',{transform:'translate(1000 2000) rotate(-90) scale(2)','font-family':'Inter, Arial, sans-serif'},[
      node('rect',{x:'0',y:'0',width:'1000',height:'500',rx:'60',fill:'#e5e5e5','fill-opacity':'0.6'}),
      node('text',{x:'500',y:'450','text-anchor':'end','font-size':'150','font-weight':'700','letter-spacing':'3'},[],'Original & Co.')
    ]),
    layer('Notes',[node('text',{x:'500',y:'2100','font-size':'80'},[],'Spare')],{display:'none'})
  ])]);
  const art=readSVG('',200);
  assert.equal(art.editable.length,3);
  const d={...blank('Test',100),...placeEditable(art,sheet,'Test')};
  const [rect,text,hidden]=d.objects;
  assert.equal(text.type,'text');
  assert.equal(text.angle,-90);
  assert.equal(text.anchor,'end');
  assert.equal(text.size,.3);
  assert.equal(rect.rx,.12);
  assert.equal(rect.fillOpacity,.6);
  assert.equal(visible(d).length,2);
  assert.equal(hidden.text,'Spare');
  const start=labelAnchor(text);
  assert.ok(Math.abs(start.x-1.9)<1e-8&&Math.abs(start.y-1)<1e-8);
  editLabel(text,{text:'Revised <panel>',size:.4});
  const v=readProject(JSON.stringify(d));
  const end=labelAnchor(v.objects[1]);
  assert.ok(Math.abs(end.x-start.x)<1e-8&&Math.abs(end.y-start.y)<1e-8);
  const {svg}=exportSvg(v);
  assert.match(svg,/Revised &lt;panel&gt;/);
  assert.doesNotMatch(svg,/Original|Spare/);
  assert.match(svg,/letter-spacing="3"/);
  assert.match(svg,/font-weight="700"/);
  assert.match(svg,/text-anchor="end"/);
});

test('CAD paths, dashed lines and their styles survive a portable project round trip',t=>{
  const d='M100 500H800V1000H100ZM200 700H300V900H200Z';
  svgDocument(t,[layer('Lines',[
    node('path',{d,fill:'#f44','fill-rule':'evenodd'}),
    node('path',{d:'M600 1000h400',fill:'none',stroke:'#c4f','stroke-width':'4','stroke-dasharray':'7 4'}),
    node('path',{d:'M100 10 C100 210 300 210 300 10',fill:'none',stroke:'#000'})
  ],{'stroke-linecap':'round','stroke-linejoin':'round'})]);
  const art=readSVG('',100);
  const doc=readProject(JSON.stringify({...blank(),...placeEditable(art,sheet,'Test')}));
  const [compound,line,curve]=doc.objects;
  assert.equal(compound.d,d);
  assert.equal(compound.evenodd,true);
  assert.equal(line.type,'line');
  assert.equal(line.cap,'round');
  assert.equal(line.w,.4);
  assert.deepEqual(line.dash,[.007,.004]);
  assert.equal(curve.h,.15);
  assert.equal(curve.w,.2);
  assert.match(exportSvg(doc).svg,/fill-rule="evenodd"/);
  assert.deepEqual(pathBounds(pathCommands('M0 0c0 100 100 100 100 0Z')),{x:0,y:0,w:100,h:75});
});

test('Moving an anchor on a rotated cubic leaves other points fixed',()=>{
  const o=create('path','f23',{x:3,y:7,w:2,h:1.5,angle:35,d:'M0 0C0 100 100 100 100 0',view:[0,0,100,75]});
  const fixed=canvasPoint(o,0,0),point={x:7,y:8};
  Object.assign(o,movePoint(o,1,5,point));
  const end=pathCommands(o.d)[1],p=canvasPoint(o,end[5],end[6]),q=canvasPoint(o,0,0);
  assert.ok(Math.hypot(p.x-point.x,p.y-point.y)<1e-8);
  assert.ok(Math.hypot(q.x-fixed.x,q.y-fixed.y)<1e-8);
});

test('A source border on the page edge does not change the export size',()=>{
  const d=blank('Plan',100);
  const r=create('rect',d.layers[0].id,{...sheet,strokeWidth:.1});
  d.objects.push(r);
  d.sheet=sourceSheet(sheet,d.objects);
  const result=readProject(JSON.stringify(d));
  assert.equal(exportSvg(result).mmW,420);
  result.objects[0].w+=2;
  assert.ok(exportSvg(result).mmW>440);
});

test('Unsafe path or font fields are rejected and complex SVG keeps its artwork fallback',t=>{
  const d=blank(),o=create('path',d.layers[0].id,{view:[0,0,1,1],d:'M0 2" onload="bad()'});
  d.objects=[o];
  assert.throws(()=>readProject(JSON.stringify(d)));
  d.objects=[create('text',o.layer,{text:'example',size:.2,fontFamily:'url(http://example.com)'})];
  assert.throws(()=>readProject(JSON.stringify(d)));
  svgDocument(t,[layer('Artwork',[node('path',{d:'M0 0A50 50 0 0 1 50 50'})])]);
  const art=readSVG('',200);
  assert.equal(art.editable,null);
  assert.equal(art.layers.length,1);
});

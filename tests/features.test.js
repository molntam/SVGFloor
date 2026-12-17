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

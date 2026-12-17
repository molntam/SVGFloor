import {test} from 'node:test';
import assert from 'node:assert/strict';
import {blank,create,length,bounds,box,polygonArea,pointsShape,paperSize,lineBetween,lineEnds,round} from '../geometry.js';
import {exportSvg} from '../render.js';
import {demo} from '../symbols.js';
import {readProject} from '../files.js';
test('Metric lengths and local decimal separators',()=>{
  for(const s of ['2m','2 meters','2 metres','2000mm','200 cm','2,0'])assert.equal(length(s),2);
  assert.equal(length('0,8 m','cm'),.8);
  assert.equal(length('100','cm'),1);
  assert.equal(length('2ft'),.6096);
  assert.equal(length('1.5 in'),.0381);
  for(const x of ['','0','-1','1 m x 2 m','NaN','40 px','1.2.3']) assert.throws(()=>length(x));
});
test('Paper scale stays independent from real shape size',()=>{
  const d=blank(),rect=create('rect',d.layers[0].id,{w:2,h:.8});
  d.objects.push(rect);
  for (const [s,size] of [[200,10],[100,20],[50,40],[500,4]]){
    d.scale=s;
    const {mmW,width,svg}=exportSvg(d);
    assert.ok(Math.abs(mmW*2/width-size)<1e-5);
    assert.equal(paperSize(2,s),size);
    assert.match(svg,/width="2" height="0.8"/);
    assert.equal(polygonArea(rect),1.6);
  }
});
test('Diagonal lengths and area from actual vertices',()=>{
  const a={x:1,y:1},b={x:4,y:5},o=lineBetween(a,b);
  assert.equal(o.w,5);
  const [p,q]=lineEnds(o);
  assert.deepEqual([p.x,p.y,q.x,q.y].map(n=>round(n)),[1,1,4,5]);
  const triangle={type:'polygon',...pointsShape([a,b,{x:4,y:1}])};
  assert.equal(polygonArea(triangle),6);
  assert.deepEqual(box([a,b]),{x:1,y:1,w:3,h:4});
  assert.equal(round(bounds([{x:0,y:0,w:4,h:2,angle:90}]).w),2);
});
test('Portable plan preserves dimensions without overwriting original',()=>{
  const d=demo(),v=readProject(JSON.stringify(d));
  assert.equal(v.objects.length,d.objects.length);
  assert.notEqual(v.id,d.id);
  assert.equal(exportSvg(v).svg,exportSvg(d).svg);
  v.layers[0].hidden=true;
  assert.doesNotMatch(exportSvg(v).svg,/14.00 m/);
});
test('Reject unsafe or malformed project fields',()=>{
  const d=demo();
  d.objects[0].stroke='red" onclick="alert(1)';
  assert.throws(()=>readProject(JSON.stringify(d)));
  const x=demo();x.grid=0;
  assert.throws(()=>readProject(JSON.stringify(x)));
});
test('Live width, height and area labels use mm precision',()=>{
  const d=blank(),a=create('rect',d.layers[0].id,{w:18.085,h:4.15,showDimensions:true,showArea:true});
  d.objects.push(a);
  const {svg}=exportSvg(d);
  assert.match(svg,/18\.085 m</);
  assert.match(svg,/4\.15 m</);
  a.w=2;a.h=.8;
  const edited=exportSvg(readProject(JSON.stringify(d))).svg;
  assert.match(edited,/2\.00 m</);
  assert.match(edited,/1\.6 m²</);
  assert.doesNotMatch(edited,/18\.085 m/);
});
test('Dimension labels follow the scale of a resized group',()=>{
  const d=blank(),layer=d.layers[0].id;
  const dim=create('dimension',layer,{w:2,h:0,offset:.3});
  const group=create('group',layer,{w:4,h:2,baseW:2,baseH:1,children:[dim]});
  d.objects.push(group);
  assert.match(exportSvg(d).svg,/4\.00 m</);
});
test('Selection handles keep an eight-pixel hit radius independent of view scale',async()=>{
  const {Board}=await import('../canvas.js');
  const original=globalThis.matchMedia;
  globalThis.matchMedia=()=>({matches:false});
  try {
    for(const k of [1,55,448,10000]){
      const handle=Board.prototype.handle.call({k},{x:0,y:0},'e');
      assert.match(handle,/pointer-events:fill/);
      assert.match(handle,/stroke-width="0"/);
      assert.equal(round(Number(handle.match(/ r="([\d.]+)"/)[1])*k),8);
    }
  } finally {globalThis.matchMedia=original;}
});

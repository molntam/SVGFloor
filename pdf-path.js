export function decimal(n) {
  if(!Number.isFinite(n)||Math.abs(n)>1e18)throw Error('Invalid vector coordinates.');
  return String(Number(n.toFixed(9))).replace(/^-?[\d.]+e-\d+$/,()=>n.toFixed(9));
}
const list=values=>values.map(decimal).join(' ');
function arc(x,y,rx,ry,angle,large,sweep,X,Y) {
  if(x===X&&y===Y)return '';
  if(!rx||!ry)return list([X,Y])+' l\n';
  rx=Math.abs(rx);ry=Math.abs(ry);
  const a=angle*Math.PI/180,c=Math.cos(a),s=Math.sin(a);
  const u=(c*(x-X)+s*(y-Y))/2,v=(-s*(x-X)+c*(y-Y))/2;
  const scale=Math.max(1,Math.hypot(u/rx,v/ry));
  rx*=scale;ry*=scale;
  const ratio=(large===sweep?-1:1)*Math.sqrt(Math.max(0,1/((u/rx)**2+(v/ry)**2)-1));
  const cx=ratio*rx*v/ry,cy=-ratio*ry*u/rx;
  const ox=c*cx-s*cy+(x+X)/2,oy=s*cx+c*cy+(y+Y)/2;
  let start=Math.atan2((v-cy)/ry,(u-cx)/rx);
  let delta=Math.atan2((-v-cy)/ry,(-u-cx)/rx)-start;
  if(sweep&&delta<0)delta+=Math.PI*2;
  if(!sweep&&delta>0)delta-=Math.PI*2;
  const segments=Math.max(1,Math.ceil(Math.abs(delta)/(Math.PI/2))),step=delta/segments;
  const at=(theta,k=0)=>{
    const dx=rx*(Math.cos(theta)-k*Math.sin(theta)),dy=ry*(Math.sin(theta)+k*Math.cos(theta));
    return [ox+c*dx-s*dy,oy+s*dx+c*dy];
  };
  let result='';
  for(let i=0;i<segments;i++){
    const end=start+step,k=4/3*Math.tan(step/4);
    result+=list([...at(start,k),...at(end,-k),...at(end)])+' c\n';
    start=end;
  }
  return result;
}
const count={M:2,L:2,H:1,V:1,C:6,S:4,Q:4,T:2,A:7};
export function pdfPath(d) {
  const tokens=d.match(/[a-z]|[-+]?(?:\d*\.\d+|\d+\.?\d*)(?:[eE][+-]?\d+)?/gi)||[];
  let i=0,cmd='',x=0,y=0,mx=0,my=0,px=0,py=0,last='',out='';
  while(i<tokens.length){
    if(/^[a-z]$/i.test(tokens[i]))cmd=tokens[i++];
    const key=cmd.toUpperCase(),rel=key!==cmd;
    if(key==='Z'){out+='h\n';x=mx;y=my;cmd='';last='Z';continue;}
    const size=count[key];
    if(!size||i+size>tokens.length)throw Error('Unsupported path syntax.');
    const n=tokens.slice(i,i+size).map(Number);i+=size;
    if(!n.every(Number.isFinite))throw Error('Unsupported path syntax.');
    const xx=j=>n[j]+(rel?x:0),yy=j=>n[j]+(rel?y:0);
    const X=key==='V'?x:xx(Math.max(0,size-2)),Y=key==='H'?y:yy(size-1);
    if(key==='M'){
      out+=list([X,Y])+' m\n';mx=X;my=Y;cmd=rel?'l':'L';
    }else if(key==='C'||key==='S'){
      const reflect=last==='C'||last==='S';
      const a=key==='C'?xx(0):reflect?2*x-px:x,b=key==='C'?yy(1):reflect?2*y-py:y;
      px=xx(size-4);py=yy(size-3);
      out+=list([a,b,px,py,X,Y])+' c\n';
    }else if(key==='Q'||key==='T'){
      const reflect=last==='Q'||last==='T';
      px=key==='Q'?xx(0):reflect?2*x-px:x;py=key==='Q'?yy(1):reflect?2*y-py:y;
      out+=list([(x+2*px)/3,(y+2*py)/3,(X+2*px)/3,(Y+2*py)/3,X,Y])+' c\n';
    }else if(key==='A')out+=arc(x,y,...n.slice(0,5),X,Y);
    else out+=list([X,Y])+' l\n';
    x=X;y=Y;last=key;
  }
  return out;
}
export function geometryPath(tag,a,n) {
  if(tag==='path')return pdfPath(a.d||'');
  if(tag==='line')return list([n('x1'),n('y1')])+' m '+list([n('x2'),n('y2')])+' l\n';
  if(tag==='polyline'||tag==='polygon')return pdfPath('M'+a.points+(tag==='polygon'?'Z':''));
  if(tag==='circle'||tag==='ellipse'){
    const x=n('cx'),y=n('cy'),rx=n(tag==='circle'?'r':'rx'),ry=n(tag==='circle'?'r':'ry');
    return pdfPath(`M${x-rx} ${y}a${rx} ${ry} 0 1 0 ${rx*2} 0a${rx} ${ry} 0 1 0 ${-rx*2} 0Z`);
  }
  if(tag!=='rect')throw Error('Unsupported vector element.');
  const x=n('x'),y=n('y'),w=n('width'),h=n('height'),rx=Math.min(w/2,n('rx')||n('ry')),ry=Math.min(h/2,n('ry')||n('rx'));
  if(!rx||!ry)return list([x,y,w,h])+' re\n';
  const corner='A'+rx+' '+ry+' 0 0 1 ';
  return pdfPath(`M${x+rx} ${y}H${x+w-rx}${corner}${x+w} ${y+ry}V${y+h-ry}${corner}${x+w-rx} ${y+h}H${x+rx}${corner}${x} ${y+h-ry}V${y+ry}${corner}${x+rx} ${y}Z`);
}

import regular from './assets/pdf-400.js?v=a714008765';
import bold from './assets/pdf-700.js?v=eb4d98e11a';
import {decimal,geometryPath} from './pdf-path.js?v=f49840edb5';

const encoder=new TextEncoder();
const bytes=value=>typeof value==='string'?encoder.encode(value):value;
const hex=value=>value.toString(16).padStart(4,'0');
const deflate=async data=>{
  const stream=new Blob([data]).stream().pipeThrough(new CompressionStream('deflate'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
};
function concat(parts){
  const buffers=parts.map(bytes);
  const out=new Uint8Array(buffers.reduce((sum,b)=>sum+b.length,0));
  let i=0;
  for(const b of buffers){out.set(b,i);i+=b.length;}
  return out;
}
class PDF {
  objects=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Count 1 /Kids [3 0 R] >>',''];
  add(value){this.objects.push(value);return this.objects.length+' 0 R';}
  stream(data,attrs=''){
    const buf=bytes(data);
    return this.add(concat(['<< /Length '+buf.length+' '+attrs+' >>\nstream\n',buf,'\nendstream']));
  }
  font(font,used){
    const program=Uint8Array.from(atob(font.font),c=>c.charCodeAt(0));
    const file=this.stream(program,'/Filter /FlateDecode /Length1 '+font.length);
    const desc=this.add(`<< /Type /FontDescriptor /FontName /${font.name} /Flags 32 /FontBBox [-800 -400 1700 1200] /ItalicAngle 0 /Ascent 970 /Descent -240 /CapHeight 730 /StemV 85 /FontFile2 ${file} >>`);
    const widths=[],cmap=[];
    for(const ch of used){
      const [id,w]=font.map[ch];
      widths.push(id+' ['+w+']');cmap.push('<'+hex(id)+'> <'+hex(ch.codePointAt(0))+'>');
    }
    const cid=this.add(`<< /Type /Font /Subtype /CIDFontType2 /BaseFont /${font.name} /CIDSystemInfo << /Registry (Adobe) /Ordering (Identity) /Supplement 0 >> /FontDescriptor ${desc} /CIDToGIDMap /Identity /W [${widths.join(' ')}] >>`);
    let mapping='/CIDInit /ProcSet findresource begin\n12 dict begin\nbegincmap\n/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def\n/CMapName /Adobe-Identity-UCS def\n/CMapType 2 def\n1 begincodespacerange\n<0000> <FFFF>\nendcodespacerange\n';
    while(cmap.length){
      const batch=cmap.splice(0,90);
      mapping+=batch.length+' beginbfchar\n'+batch.join('\n')+'\nendbfchar\n';
    }
    const unicode=this.stream(mapping+'endcmap\nCMapName currentdict /CMap defineresource pop\nend\nend');
    return this.add(`<< /Type /Font /Subtype /Type0 /BaseFont /${font.name} /Encoding /Identity-H /DescendantFonts [${cid}] /ToUnicode ${unicode} >>`);
  }
  async finish(width,height,resources,ops){
    const unit=Math.max(1,Math.ceil(Math.max(width,height)/14400));
    if(unit>75000)throw Error('This page is too large. Increase the drawing scale denominator.');
    const ratio=decimal(1/unit);
    const data=bytes(ratio+' 0 0 '+ratio+' 0 0 cm\n'+ops);
    const content=typeof CompressionStream!=='undefined'?this.stream(await deflate(data),'/Filter /FlateDecode'):this.stream(data);
    this.objects[2]=`<< /Type /Page /Parent 2 0 R /UserUnit ${unit} /MediaBox [0 0 ${decimal(width/unit)} ${decimal(height/unit)}] /Resources << ${resources} >> /Contents ${content} >>`;
    const parts=[bytes('%PDF-1.7\n%âãÏÓ\n')];
    let size=parts[0].length,xref='xref\n0 '+(this.objects.length+1)+'\n0000000000 65535 f \n';
    this.objects.forEach((value,i)=>{
      xref+=String(size).padStart(10,'0')+' 00000 n \n';
      const obj=concat([i+1+' 0 obj\n',value,'\nendobj\n']);
      parts.push(obj);size+=obj.length;
    });
    parts.push(xref+'trailer\n<< /Size '+(this.objects.length+1)+' /Root 1 0 R >>\nstartxref\n'+size+'\n%%EOF\n');
    return concat(parts);
  }
}
function cm(...values){return values.map(decimal).join(' ')+' cm\n';}
function transform(value){
  let ops='';
  for(const [,cmd,values] of value.matchAll(/([a-z]+)\s*\(([^)]*)\)/gi)){
    const args=values.trim().split(/[ ,\s]+/).map(Number);
    const [x,y,z]=args,angle=x*Math.PI/180,c=Math.cos(angle),s=Math.sin(angle);
    if(cmd==='translate')ops+=cm(1,0,0,1,x,y??0);
    else if(cmd==='scale')ops+=cm(x,0,0,y??x,0,0);
    else if(cmd==='matrix'&&args.length===6)ops+=cm(...args);
    else if(cmd==='rotate')ops+=cm(c,s,-s,c,(y||0)*(1-c)+(z||0)*s,(z||0)*(1-c)-(y||0)*s);
    else if(cmd==='skewX')ops+=cm(1,0,Math.tan(angle),1,0,0);
    else if(cmd==='skewY')ops+=cm(1,Math.tan(angle),0,1,0,0);
    else throw Error('Unsupported transform.');
  }
  return ops;
}
function color(value) {
  const v=({black:'#000000',white:'#ffffff',transparent:'#00000000'})[value]||value;
  if(v==='none')return null;
  let digits=v.match(/^#([a-f0-9]{3,4}|[a-f0-9]{6}|[a-f0-9]{8})$/i)?.[1];
  if(digits&&digits.length<5)digits=[...digits].map(n=>n+n).join('');
  const rgb=v.match(/^rgba?\(\s*([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?\s*\)$/);
  if(!digits&&!rgb)throw Error('Complex SVG paint.');
  const channels=digits?digits.match(/../g).map(s=>parseInt(s,16)):rgb.slice(1,4).map(Number);
  return {rgb:channels.slice(0,3).map(v=>decimal(v/255)).join(' '),alpha:digits?(channels[3]??255)/255:Number(rgb[4]??1)};
}
function numeric(value){
  if(!/^[+-]?(?:\d*\.\d+|\d+\.?\d*)(?:e[+-]?\d+)?(?:px)?$/i.test(value))throw Error('Unsupported length.');
  return parseFloat(value);
}
function textOps(node,a,used,paint){
  if(node.children.length||a.textLength||a.rotate||a['dominant-baseline']||a['alignment-baseline']||a['font-style']==='italic')throw Error('Complex text.');
  const weight=a['font-weight']==='bold'||Number(a['font-weight'])>=550?1:0;
  const font=weight?bold:regular,size=numeric(a['font-size']||16),spacing=numeric(a['letter-spacing']||0);
  let str='',width=0;
  for(const ch of node.textContent.replace(/\s+/g,' ')){
    const glyph=font.map[ch];
    if(!glyph)throw Error('Additional font required.');
    used[weight].add(ch);width+=glyph[1]*size/1000+spacing;str+=hex(glyph[0]);
  }
  const anchor=a['text-anchor']==='end'?1:a['text-anchor']==='middle'?.5:0;
  const x=numeric(a.x||0)+numeric(a.dx||0)-anchor*width,y=numeric(a.y||0)+numeric(a.dy||0);
  return `BT /F${weight} ${decimal(size)} Tf ${paint} Tr ${decimal(spacing)} Tc 1 0 0 -1 ${decimal(x)} ${decimal(y)} Tm <${str}> Tj ET\n`;
}
const inherited=['fill','stroke','stroke-width','stroke-dasharray','stroke-dashoffset','stroke-linecap','stroke-linejoin','fill-rule','fill-opacity','stroke-opacity','font-size','font-weight','font-style','text-anchor','letter-spacing'];
function vector(root,pdf,width,height){
  const [vx,vy,vw,vh]=root.getAttribute('viewBox').split(/[ ,]+/).map(Number);
  const kx=width/vw,ky=height/vh;
  const used=[new Set(),new Set()],states=new Map();
  const ops=[cm(kx,0,0,-ky,-vx*kx,height+vy*ky)];
  function emit(node,parent,alpha) {
    const tag=node.localName;
    if(['defs','title','desc','metadata','symbol','marker','pattern','linearGradient','radialGradient','clipPath','mask'].includes(tag))return;
    const attrs=Object.fromEntries([...node.attributes].map(a=>[a.name,a.value]));
    if(attrs.display==='none'||attrs.visibility==='hidden')return;
    if(attrs['clip-path']||attrs.mask||attrs['vector-effect']||attrs['marker-start']||attrs['marker-end']||attrs['marker-mid'])throw Error('Complex SVG styling.');
    const a={...parent,...attrs};
    alpha*=Number(attrs.opacity??1);
    ops.push('q\n');
    if(attrs.transform)ops.push(transform(attrs.transform));
    if(tag==='g'||node===root){
      const style={};
      for(const key of inherited)if(a[key]!=null)style[key]=a[key];
      for(const child of node.children)emit(child,style,alpha);
    }else{
      const n=k=>numeric(a[k]??0),sw=n('stroke-width');
      const fill=tag==='line'?null:color(a.fill),stroke=sw?color(a.stroke):null;
      if(fill||stroke){
        const ca=(fill?.alpha??1)*alpha*Number(a['fill-opacity']??1),CA=(stroke?.alpha??1)*alpha*Number(a['stroke-opacity']??1);
        if(ca!==1||CA!==1){
          const key='/ca '+decimal(ca)+' /CA '+decimal(CA);
          if(!states.has(key))states.set(key,'GS'+states.size);
          ops.push('/'+states.get(key)+' gs\n');
        }
        if(fill)ops.push(fill.rgb+' rg\n');
        if(stroke){
          const cap=['butt','round','square'].indexOf(a['stroke-linecap']),join=['miter','round','bevel'].indexOf(a['stroke-linejoin']);
          ops.push(stroke.rgb+' RG '+decimal(sw)+' w '+Math.max(0,cap)+' J '+Math.max(0,join)+' j\n');
          if(a['stroke-dasharray']&&a['stroke-dasharray']!=='none'){
            const dash=a['stroke-dasharray'].trim().split(/[ ,]+/).map(v=>decimal(numeric(v)));
            ops.push('['+dash.join(' ')+'] '+decimal(n('stroke-dashoffset'))+' d\n');
          }
        }
        if(tag==='text')ops.push(textOps(node,a,used,fill?stroke?2:0:1));
        else ops.push(geometryPath(tag,a,n),(fill?(stroke?'B':'f')+(a['fill-rule']==='evenodd'?'*':''):'S')+'\n');
      }
    }
    ops.push('Q\n');
  }
  emit(root,{fill:'#000000',stroke:'none','stroke-width':'1'},1);
  const fonts=used.map((set,i)=>set.size?'/F'+i+' '+pdf.font(i?bold:regular,set):'').join(' ');
  const state=[...states].map(([key,id])=>'/'+id+' << /Type /ExtGState '+key+' >>').join(' ');
  return pdf.finish(width,height,'/Font << '+fonts+' >> /ExtGState << '+state+' >>',ops.join(''));
}
export async function makePDF(data) {
  const {svg,mmW,mmH}=data;
  const width=mmW*72/25.4,height=mmH*72/25.4;
  const root=new DOMParser().parseFromString(svg,'image/svg+xml').documentElement;
  if(root.localName!=='svg')throw Error('Unable to render this SVG.');
  try{
    return {data:await vector(root,new PDF(),width,height),vector:true};
  }catch(error){
    if(typeof Image==='undefined')throw error;
    const img=new Image(),url=URL.createObjectURL(new Blob([svg],{type:'image/svg+xml'}));
    try{
      img.src=url;await img.decode();
      const canvas=document.createElement('canvas'),k=Math.min(300/72,8192/Math.max(width,height),Math.sqrt(22000000/(width*height)));
      canvas.width=Math.max(1,Math.round(width*k));canvas.height=Math.max(1,Math.round(height*k));
      const ctx=canvas.getContext('2d');
      ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height);
      const blob=await new Promise(r=>canvas.toBlob(r,'image/jpeg',.98));
      if(!blob)throw Error('PDF image export failed. Use Print at scale instead.');
      const pdf=new PDF(),image=pdf.stream(new Uint8Array(await blob.arrayBuffer()),`/Type /XObject /Subtype /Image /Width ${canvas.width} /Height ${canvas.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode`);
      return {data:await pdf.finish(width,height,'/XObject << /Plan '+image+' >>',cm(width,0,0,height,0,0)+'/Plan Do\n'),vector:false};
    }finally{URL.revokeObjectURL(url);}
  }
}

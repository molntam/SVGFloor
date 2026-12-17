import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';

const root=fileURLToPath(new URL('../',import.meta.url));
const versions=new Map();

function revision(path){
  if(versions.has(path))return versions.get(path);
  const original=readFileSync(path,'utf8');
  const content=original.replace(/(["'])(\.\/[\w./-]+\.(?:js|css))(?:\?v=[0-9a-f]+)?\1/g,
    (_,q,src)=>q+src+'?v='+revision(resolve(dirname(path),src))+q);
  if(content!==original)writeFileSync(path,content);
  const version=createHash('sha256').update(content).digest('hex').slice(0,10);
  versions.set(path,version);
  return version;
}
console.log('Page version',revision(resolve(root,'index.html')));

// Snapshot graph with back-references for shared trips, lots, maps and queues.
// Store typed arrays as raw bytes, outside the JSON, then compress once.
const types={Uint8Array,Int8Array,Uint16Array,Int16Array,Uint32Array,Int32Array,Float32Array,Float64Array,Uint8ClampedArray};
const magic='SMCITY2/1',limit=192*1024*1024;
export async function packCity(data){
 const refs=new Map(),nodes=[],buffers=[];
 function encode(v){
  if(v===undefined)return ['u'];
  if(typeof v==='number'&&!Number.isFinite(v))return ['n',String(v)];
  if(v===null||typeof v!=='object')return v;
  if(refs.has(v))return [refs.get(v)];
  const id=nodes.length;nodes.push(null);refs.set(v,id);
  if(ArrayBuffer.isView(v)){
   if(!Object.hasOwn(types,v.constructor.name))throw Error('ชนิดข้อมูลรถไม่รองรับ');
   nodes[id]=[v.constructor.name,v.byteLength];buffers.push(v);
  }else if(Array.isArray(v))nodes[id]=['a',Array.from(v,encode)];
  else if(v instanceof Map)nodes[id]=['m',Array.from(v,([k,x])=>[encode(k),encode(x)])];
  else if(v instanceof Set)nodes[id]=['s',Array.from(v,encode)];
  else nodes[id]=['o',Object.entries(v).map(([k,x])=>[k,encode(x)])];
  return [id];
 }
 encode(data);
 const manifest=new TextEncoder().encode(JSON.stringify([magic,nodes]));
 const size=new DataView(new ArrayBuffer(4));size.setUint32(0,manifest.length);
 const raw=new Blob([size,manifest,...buffers]);
 if(raw.size>limit)throw Error('เมืองใหญ่เกินขนาดเซฟคลาวด์ กรุณาเซฟในเครื่อง');
 const compressed=await new Response(raw.stream().pipeThrough(new CompressionStream('gzip'))).blob();
 if(compressed.size>15000000)throw Error('เซฟเกิน 15 MB หลังบีบอัด กรุณาเซฟในเครื่อง');
 return compressed;
}
export async function unpackCity(blob){
 const invalid=()=>{throw Error('ไฟล์เซฟไม่สมบูรณ์')};
 if(!blob.size||blob.size>15000000)invalid();
 const reader=blob.stream().pipeThrough(new DecompressionStream('gzip')).getReader(),parts=[];
 let n=0;
 for(;;){
  const {done,value}=await reader.read();if(done)break;
  n+=value.length;if(n>limit){await reader.cancel();invalid()}parts.push(value);
 }
 const buffer=await new Blob(parts).arrayBuffer();
 if(n<4)invalid();
 const size=new DataView(buffer).getUint32(0);
 if(size===0||size>n-4)invalid();
 let manifest;
 try{manifest=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(new Uint8Array(buffer,4,size)));}catch{invalid();}
 if(!Array.isArray(manifest)||manifest.length!==2)invalid();
 const [format,nodes]=manifest;
 if(format!==magic||!Array.isArray(nodes)||!nodes.length)invalid();
 let at=size+4;
 const objects=nodes.map(node=>{
  if(!Array.isArray(node)||node.length!==2)invalid();
  const [type,length]=node;
  if(['a','o','m','s'].includes(type)&&!Array.isArray(length))invalid();
  if(type==='a')return [];
  if(type==='o')return {};
  if(type==='m')return new Map();
  if(type==='s')return new Set();
  if(!Object.hasOwn(types,type)||!Number.isSafeInteger(length)||length<0||length%types[type].BYTES_PER_ELEMENT!==0||at+length>n)invalid();
  const start=at;at+=length;return new types[type](buffer.slice(start,at));
 });
 if(at!==n)invalid();
 function decode(x){
  if(!Array.isArray(x)){if(x!==null&&typeof x==='object')invalid();return x;}
  if(x.length===1&&x[0]==='u')return undefined;
  if(x.length===2&&x[0]==='n'&&['NaN','Infinity','-Infinity'].includes(x[1]))return Number(x[1]);
  if(x.length!==1||!Number.isSafeInteger(x[0])||x[0]<0||x[0]>=objects.length)invalid();
  return objects[x[0]];
 }
 nodes.forEach(([t,entries],i)=>{
  const obj=objects[i];
  if(t==='a')for(const x of entries)obj.push(decode(x));
  if(t==='m')for(const entry of entries){if(!Array.isArray(entry)||entry.length!==2)invalid();const [k,x]=entry;obj.set(decode(k),decode(x));}
  if(t==='s')for(const x of entries)obj.add(decode(x));
  if(t==='o')for(const entry of entries){
   if(!Array.isArray(entry)||entry.length!==2)invalid();const [k,x]=entry;
   if(typeof k!=='string'||k==='__proto__'||Object.hasOwn(obj,k))invalid();
   obj[k]=decode(x);
  }
 });
 return objects[0];
}

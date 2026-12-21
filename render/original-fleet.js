// Captures of Smcity 1/dist/renderer3d.js (cf997b83), already scaled to fit
// the current lanes. Keep freight assets out of the gameplay download.
import car0 from './vehicles/car-0.js?v=r44.19';
import car1 from './vehicles/car-1.js?v=r44.19';
import car2 from './vehicles/car-2.js?v=r44.19';
import car3 from './vehicles/car-3.js?v=r44.19';
import car4 from './vehicles/car-4.js?v=r44.19';
import car5 from './vehicles/car-5.js?v=r44.19';
import car6 from './vehicles/car-6.js?v=r44.19';
import car7 from './vehicles/car-7.js?v=r44.19';
import car8 from './vehicles/car-8.js?v=r44.19';
import car9 from './vehicles/car-9.js?v=r44.19';
export const fleet=[car0,car1,car2,car3,car4,car5,car6,car7,car8,car9];

// Captured trim is linear RGB. Andaman takes display-space colors.
const srgb=Float32Array.from({length:256},(_,i)=>{
 const n=i/255;
 return n<=.0031308?12.92*n:1.055*n**(1/2.4)-.055;
});

export function originalVehicle(model){
 const {data,count}=fleet[model];
 const bytes=atob(data);
 if(bytes.length!==count*16||count%3)throw Error('Invalid SM City vehicle '+model);
 const vertices=new Float32Array(count*12),indices=new Uint32Array(count);
 // Weld only identical packed vertices, keeping hard edges and trim seams.
 const unique=new Map();
 const short=i=>(bytes.charCodeAt(i)|bytes.charCodeAt(i+1)<<8)<<16>>16;
 for(let i=0;i<count;i++){
   const p=i*16,key=bytes.slice(p,p+16);
   let id=unique.get(key);
   if(id===undefined){
     id=unique.size;unique.set(key,id);
     const j=id*12;
     // Old X forward, Y up, Z lateral -> world X forward, Y lateral, Z up.
     vertices[j]=short(p)/10000;
     vertices[j+1]=short(p+4)/10000;
     vertices[j+2]=short(p+2)/10000;
     vertices[j+3]=short(p+6)/32767;
     vertices[j+4]=short(p+10)/32767;
     vertices[j+5]=short(p+8)/32767;
     for(let c=0;c<3;c++)vertices[j+6+c]=srgb[bytes.charCodeAt(p+12+c)];
     vertices[j+9]=bytes.charCodeAt(p+15)?7:0;
   }
   // Swapping Y and Z reverses winding.
   indices[i+(i%3===0?0:i%3===1?1:-1)]=id;
 }
 return {vertices:vertices.subarray(0,unique.size*12),indices};
}

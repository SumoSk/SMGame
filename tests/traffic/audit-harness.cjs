'use strict';
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const sourcePath=process.env.SMCITY_SOURCE||path.join(__dirname,'../../dist/game.js');
function boot(extraExports='', {flat=false}={}){
 let game;const noop=()=>{},storage={},elements=new Map();
 function element(){const el={textContent:'',innerHTML:'',value:'',style:{setProperty:noop,removeProperty:noop},dataset:{},children:[],hidden:false,open:false,offsetWidth:0,offsetHeight:0,scrollHeight:0,classList:{add:noop,remove:noop,toggle:noop,contains:()=>false},addEventListener:noop,removeEventListener:noop,setAttribute:noop,getAttribute:()=>null,removeAttribute:noop,append:noop,appendChild:noop,prepend:noop,before:noop,after:noop,remove:noop,replaceChildren:noop,querySelector:()=>element(),querySelectorAll:()=>[],contains:()=>false,focus:noop,showModal(){this.open=true;},close(){this.open=false;},getBoundingClientRect:()=>({left:0,top:0,width:1440,height:900,right:1440,bottom:900}),getContext:()=>new Proxy({measureText:()=>({width:0}),createLinearGradient:()=>({addColorStop:noop}),createRadialGradient:()=>({addColorStop:noop})},{get:(o,k)=>o[k]||noop}),setPointerCapture:noop,releasePointerCapture:noop,hasPointerCapture:()=>false};return el;}
 const get=id=>{if(!elements.has(id))elements.set(id,element());return elements.get(id);};
 const document={getElementById:get,querySelector:()=>element(),querySelectorAll:()=>[],createElement:element,createElementNS:element,addEventListener:noop,removeEventListener:noop,documentElement:element(),body:element(),activeElement:null};
 const context={document,window:{addEventListener:noop,removeEventListener:noop,__TRAFFIC_TEST_HARNESS__:x=>game=x},innerWidth:1440,innerHeight:900,devicePixelRatio:1,requestAnimationFrame:noop,cancelAnimationFrame:noop,setTimeout:noop,clearTimeout:noop,setInterval:noop,clearInterval:noop,localStorage:{getItem:k=>storage[k]??null,setItem:(k,v)=>storage[k]=v,removeItem:k=>delete storage[k]},console,performance:{now:()=>0},URL,Blob,TextEncoder,TextDecoder};
 context.window.window=context.window;get('smcityWelcome').hidden=true;vm.createContext(context);
 let source=fs.readFileSync(sourcePath,'utf8');
 // Explicit synthetic inland grid for physics tests that predate Phuket.
 // Keep all production road, parking, simulation and save logic under test.
 if(flat){
  const marker="if(typeof window.__TRAFFIC_TEST_HARNESS__==='function')";
  if(!source.includes(marker))throw Error('Flat fixture injection marker missing');
  source=source.replace(marker,`
   const qaInitialRoadGraph=initialRoadGraph,qaReset=reset;
   initialRoadGraph=function(){
    const grid=qaInitialRoadGraph('phuket',true),entrance=qaInitialRoadGraph('phuket',false);
    for(const [n,r] of entrance.roads)grid.roads.set(n,r);
    for(let y=55;y<150;y++){
     const a=id(195,y),b=id(195,y+1);
     if(!grid.roads.has(a))grid.roads.set(a,{type:'large',main:false,links:new Set(),load:0,wait:0});
     if(!grid.roads.has(b))grid.roads.set(b,{type:'large',main:false,links:new Set(),load:0,wait:0});
     grid.roads.get(a).links.add(b);grid.roads.get(b).links.add(a);
    }
    for(const r of grid.roads.values())r.main=true; // free fixture starter roads
    grid.entryLayout=PHUKET_NORTH_ENTRY;return grid;
   };
   isPhuketWaterTile=()=>false;
   reset=function(){
    qaReset('phuket',false);
    state.mayorSeed=123456789; // deterministic paired physics fixtures
    for(let y=0;y<MAP_SHEET_COLUMNS;y++)for(let x=0;x<MAP_SHEET_COLUMNS;x++)state.mapExpansion.opened.add(mapSheetId(x,y));
    mayorEntryPending=false;const prompt=$('lessonChoice');if(prompt?.open)prompt.close();
   };
   `+marker);
 }
 if(extraExports)source=source.replace('({creatorMetrics,','({'+extraExports+',creatorMetrics,');
 vm.runInContext(source,context,{filename:sourcePath,timeout:30000});
 return {game,context,get,storage,sourcePath};
}
const bootFlat=(extraExports='')=>boot(extraExports,{flat:true});
module.exports={boot,bootFlat,sourcePath};
if(require.main===module){const {game}=boot();console.log(JSON.stringify({booted:true,roads:game.state.roads.size,time:game.state.time,exports:Object.keys(game).length}));}

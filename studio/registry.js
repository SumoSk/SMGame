// Extracted from game.js at 9e076c0c73f801fa77a5118240042ffa10fe3cb1; source of truth remains game.js until reviewed migration.
const KINDS={civic:{name:'พื้นที่เดิมจากเซฟเก่า',icon:'▫',color:'#c8d4df',roof:'#516783'},casino:{name:'คาสิโน',icon:'♠',color:'#6250ac',roof:'#20223f'},hotel:{name:'โรงแรม',icon:'▣',color:'#b8dfe9',roof:'#4f93ad'},home:{name:'บ้าน',icon:'⌂',color:'#e9b871',roof:'#db8558'},shop:{name:'ร้านค้า',icon:'▤',color:'#f4c76c',roof:'#d79c3e'},restaurant:{name:'ร้านอาหาร',icon:'♨',color:'#eaa080',roof:'#c76251'},mall:{name:'ห้าง',icon:'▥',color:'#cee7db',roof:'#5d9c98'},office:{name:'สำนักงาน',icon:'▥',color:'#b9d5da',roof:'#4f8598'},factory:{name:'โรงงาน',icon:'⚙',color:'#c4c9b4',roof:'#7d8c81'},park:{name:'สวน',icon:'♧',color:'#8aba70',roof:'#5b9658'},pub:{name:'ผับ',icon:'♫',color:'#bfa6c8',roof:'#88618e'}};
const CATALOG={};
const catalogData={casino:[[4,90000,900,0,6,16],[5,200000,2000,0,12,32],[6,420000,4200,0,24,64]],hotel:[[2,3000,20,0,0,0,2],[3,17500,100,0,0,0,10],[4,65000,350,0,0,0,30]],home:[[2,6000,20,2],[3,35000,100,10],[4,130000,350,30]],shop:[[2,8000,100,0,3,12],[3,24000,250,0,8,35],[4,70000,650,0,18,80]],restaurant:[[3,12000,180,0,5,18],[4,35000,450,0,14,50],[5,85000,900,0,30,95]],mall:[[4,45000,450,0,12,45],[5,95000,1100,0,30,100],[6,190000,2300,0,65,180]],office:[[3,18000,250,0,18],[4,60000,700,0,50],[5,120000,1300,0,90]],factory:[[4,22000,450,0,25],[5,70000,1300,0,65],[6,140000,2400,0,110]],park:[[3,6000,40,0,1,20],[4,18000,140,0,3,60],[5,45000,350,0,8,130]],pub:[[3,14000,200,0,5,18],[4,38000,550,0,13,45],[5,85000,1200,0,28,85]]};
for(const [kind,rows] of Object.entries(catalogData))rows.forEach((r,i)=>{const key=kind+'_'+['small','medium','large'][i];CATALOG[key]={key,kind,name:KINDS[kind].name+['เล็ก','กลาง','ใหญ่'][i],size:r[0],cost:r[1],maint:r[2],residents:r[3]||0,jobs:r[4]||0,service:r[5]||0,beds:r[6]||0};});
// Version 6 of the parking layout is the new v5 architectural masterplan.
// There are exactly two facing stall rows, one continuous aisle, no inner banks.
// Preserve the previous home_large key, existing buildings and all v7 saves.
CATALOG.home_starter={key:'home_starter',kind:'home',name:'บ้านเริ่มต้น',size:3,cost:24000,maint:60,residents:6,jobs:0,service:0,beds:0,starterTier:true};
CATALOG.home_small.name='บ้านรุ่นเก่า 2 คน';
CATALOG.home_medium.name='บ้านรุ่นเก่า 10 คน';
CATALOG.home_large.name='บ้านเล็ก';
CATALOG.home_dual={key:'home_dual',kind:'home',name:'บ้านกลาง',size:5,cost:200000,maint:700,residents:60,jobs:0,service:0,beds:0,dualParking:true};
// New large home is an additional type: two complete small-home parking banks
// stacked front-to-back, not stretched sideways. Existing homes remain intact.
CATALOG.home_grand={key:'home_grand',kind:'home',name:'บ้านใหญ่',size:6,cost:285000,maint:980,residents:60,jobs:0,service:0,beds:0,stackedParking:true};
// Independent landmark residence, never alters the grand villa or legacy save layouts.
CATALOG.home_mahanakhon={key:'home_mahanakhon',kind:'home',name:'ตึกมหานคร',size:7,cost:500000,maint:0,residents:80,jobs:0,service:0,beds:0,stackedParking:true};
// Additional starter tiers; all existing building keys and saved plots remain intact.
const STARTER_PRICES={shop:[3000,40],restaurant:[5000,60],mall:[12000,100],office:[6000,70],factory:[8000,100],park:[2500,15],pub:[6000,70],casino:[30000,300],hotel:[2500,25]};
for(const [kind,[cost,maint]] of Object.entries(STARTER_PRICES)){
 const key=kind+'_starter',workplace=kind==='office'||kind==='factory',hotel=kind==='hotel';
 CATALOG[key]={key,kind,name:KINDS[kind].name+'เริ่มต้น',size:3,cost,maint,residents:0,
  jobs:workplace?6:1,service:workplace||hotel?0:5,beds:hotel?5:0,starterTier:true};
}
// New building occupancy schedule; hotel and costs are unchanged.
const CAPACITY_PLAN={"home_large":[20,0,0],"home_dual":[40,0,0],"home_grand":[60,0,0],"office_small":[0,15,0],"office_medium":[0,30,0],"office_large":[0,60,0],"factory_small":[0,20,0],"factory_medium":[0,40,0],"factory_large":[0,60,0],"shop_small":[0,2,8],"shop_medium":[0,4,16],"shop_large":[0,8,32],"restaurant_small":[0,3,10],"restaurant_medium":[0,6,20],"restaurant_large":[0,10,40],"mall_small":[0,3,12],"mall_medium":[0,6,24],"mall_large":[0,12,48],"park_small":[0,1,14],"park_medium":[0,2,28],"park_large":[0,4,56],"pub_small":[0,2,8],"pub_medium":[0,4,16],"pub_large":[0,8,32]};
for(const [key,[residents,jobs,service]] of Object.entries(CAPACITY_PLAN))Object.assign(CATALOG[key],{residents,jobs,service});
for(const t of Object.values(CATALOG))if(!t.starterTier&&((t.kind==='home'&&['home_large','home_dual'].includes(t.key))||(!['hotel','home'].includes(t.kind)))){t.plannedParking=true;t.modelTier=t.key==='home_large'?1:t.key==='home_dual'?2:t.key.endsWith('_small')?1:t.key.endsWith('_medium')?2:3;}
// The construction menu has exactly two civic tiers, with matching service and parking.
CATALOG.civic_starter={key:'civic_starter',kind:'civic',name:'พื้นที่เดิมจากเซฟเก่า',size:3,cost:15000,maint:100,residents:0,jobs:0,service:5,beds:0,starterTier:true,modelTier:1,legacyOnly:true};
CATALOG.civic_small={key:'civic_small',kind:'civic',name:'พื้นที่เดิมจากเซฟเก่า',size:4,cost:35000,maint:220,residents:0,jobs:0,service:20,beds:0,plannedParking:true,modelTier:2,legacyOnly:true};
// The former 60-space building survives strictly as a hidden legacy save tier.
CATALOG.civic_legacy={key:'civic_legacy',kind:'civic',name:'พื้นที่เดิมจากเซฟเก่า',size:6,cost:15000,maint:100,residents:0,jobs:0,service:60,beds:0,plannedParking:true,modelTier:1,legacyOnly:true};
const PARKING_VERSION=9,LOT_SPEED=1.35;
for(const t of Object.values(CATALOG)){
 t.parkingCapacity=t.starterTier?(t.kind==='civic'?5:6):t.beds||t.residents||t.jobs+t.service;
 t.parkingColumns=Math.ceil(t.parkingCapacity/2);
 t.parkingRows=1; // one double-sided bank = exactly two long parallel stall rows
 t.parkingPhysicalRows=2;
 t.parkingPitch=.55; // compact two-sided parallel rows
 t.parkingRowOffset=.94; // keep maneuvering clearance
 t.parkingAisle=t.size+2.13;
 t.plotWidth=Math.ceil(Math.max(t.size+2.5,2.45+t.parkingColumns*t.parkingPitch));
 t.plotHeight=Math.ceil(t.size+4.0);
 t.compactParking=false;
 t.parkingLayout=null;
 if(t.dualParking){t.parkingColumns=30;t.parkingRows=2;t.parkingPhysicalRows=2;t.parkingPitch=.59;t.parkingRowOffset=.88;t.plotWidth=20;t.plotHeight=11;t.parkingAisle=9.15;t.parkingUpperAisle=6.55;t.parkingExitA=18.95;t.parkingExitB=19.60;t.compactParking=true;}
 if(t.stackedParking){t.parkingColumns=15;t.parkingRows=2;t.parkingPhysicalRows=4;t.parkingPitch=.55;t.parkingRowOffset=.79;t.parkingAisle=4.90;t.parkingRearAisle=2.05;t.plotWidth=11;t.plotHeight=13;t.compactParking=true;t.frontageEntranceU=3.0;t.frontageExitU=8.0;t.frontageV=12.43;}
 // Four full-size rows of twenty vehicles on ONE ground level. Pitch .55
 // preserves actual maneuvering space and avoids compact 8x6 trapped bays.
 if(t.key==='home_mahanakhon'){
  t.parkingColumns=20;t.parkingRows=2;t.parkingPhysicalRows=4;
  t.parkingPitch=.55;t.parkingStartU=1.30;t.parkingRowOffset=.79;
  t.parkingAisle=4.90;t.parkingRearAisle=2.05;
  t.plotWidth=14;t.plotHeight=8;t.compactParking=true;
  t.frontageEntranceU=6.0;t.frontageExitU=8.0;t.frontageV=7.43;
  t.parkingWaitV=7.80;
 }
 if(t.starterTier){
  t.compactCottage=true;t.parkingColumns=t.kind==='civic'?5:6;t.parkingPhysicalRows=1;
  t.plotWidth=3;t.plotHeight=3;t.parkingStartU=.15;t.parkingPitch=.45;
  t.parkingAisle=2.70;t.parkingRowOffset=.80;
  t.frontageEntranceU=.20;t.frontageExitU=2.80;t.parkingExitU=2.80;
  if(t.key==='home_starter'){
   // Keep the complete car body inside the parcel while queued or turning.
   t.frontageExitU=2.65;t.parkingExitU=2.65;t.parkingAisle=2.50;t.parkingWaitV=2.65;
  }
 }
 if(t.plannedParking){
  // Parking is sized FIRST. Compare the one-bank and two-bank plot areas,
  // including real side-drive clearance. Building takes the other 50%.
  const candidate=banks=>{
   const columns=Math.ceil(t.parkingCapacity/(2*banks));
   const width=Math.max(6,Math.ceil(2.33+columns*.55));
   const height=banks===1?8:13;
   return {banks,columns,width,height,area:width*height};
  };
  const best=[candidate(1),candidate(2)].sort((a,b)=>a.area-b.area||a.banks-b.banks)[0];
  t.dualParking=false;t.stackedParking=true;t.compactParking=true;
  t.parkingRows=best.banks;t.parkingPhysicalRows=best.banks*2;
  t.parkingColumns=best.columns;t.parkingPitch=.55;t.parkingRowOffset=.79;
  t.parkingRearAisle=2.05;t.parkingAisle=best.banks===2?4.90:2.05;
  t.plotWidth=best.width;t.plotHeight=best.height;
  t.parkingZoneDepth=t.plotHeight/2;t.buildingZoneDepth=t.plotHeight/2;
  t.frontageEntranceU=+(t.plotWidth*.275).toFixed(2);
  t.frontageExitU=+(t.plotWidth-t.frontageEntranceU).toFixed(2);
  t.frontageV=t.plotHeight-.57;t.parkingLayout=null;
  // Large store: crop two cells of unused approach, preserving 40 full-size
  // stalls and both banks. Old saves retain their exact street-facing edge.
  if(t.key==='shop_large'){
   t.plotHeight=11;t.parkingZoneDepth=6.45;t.buildingZoneDepth=4.55;
   t.frontageV=t.plotHeight-.57;
  }
 }
}
// Older 8x6 plots remain available only for saves without room to enlarge.
// NEVER forcibly overwrite a neighbour or road. No new player can build this
// old footprint through the catalogue, and its 80 resident cars are retained.
CATALOG.home_mahanakhon_compact={...CATALOG.home_mahanakhon,
 key:'home_mahanakhon_compact',name:'ตึกมหานคร (พื้นที่เดิม)',
 legacyOnly:true,plotWidth:8,plotHeight:6,
 parkingPitch:.32,parkingStartU:.80,parkingRowOffset:.65,
 parkingAisle:3.80,parkingRearAisle:1.42,
 frontageEntranceU:3.0,frontageExitU:5.0,frontageV:5.43,
 parkingWaitV:5.80,parkingLayout:null};

function lotPoint(b,u,v){const t=CATALOG[b.key];let x=u,y=v;switch(b.rotation||0){case 1:x=t.plotHeight-v;y=u;break;case 2:x=t.plotWidth-u;y=t.plotHeight-v;break;case 3:x=v;y=t.plotWidth-u;break;}return{x:b.x+x+.5,y:b.y+y+.5,...(b.key==='home_mahanakhon_compact'?{tightParking:true}:{})};}
function lotSlots(b){
 const t=CATALOG[b.key];if(t.parkingLayout)return t.parkingLayout;
 const slots=[];
 for(let n=0;n<t.parkingCapacity;n++){
  const row=Math.floor(n/t.parkingColumns),col=n%t.parkingColumns;
  const stackedBank=t.stackedParking?Math.floor(row/2):0;
  const aisle=t.stackedParking?(stackedBank?t.parkingAisle:t.parkingRearAisle):t.dualParking&&row?t.parkingUpperAisle:t.parkingAisle;
  const rowSide=t.stackedParking?row%2:row;
  slots.push({index:n,u:(t.parkingStartU??(t.dualParking?1:1.42))+(col+.5)*t.parkingPitch,
   v:aisle+(t.dualParking?-t.parkingRowOffset:rowSide?t.parkingRowOffset:-t.parkingRowOffset),
   aisle,row,zone:t.stackedParking?(stackedBank?'front':'rear'):t.dualParking?(row?'B':'A'):null});
 }
 return t.parkingLayout=slots;
}

function parkingVisuals(b){
 const t=CATALOG[b.key],rects=[];
 const rect=(u,v,w,h,color)=>rects.push({u,v,w,h,color});
 if(t.key==='home_mahanakhon'||t.key==='home_mahanakhon_compact'){
  // Asphalt is continuous under every tower support: no pale old podium.
  rect(t.plotWidth/2,t.plotHeight/2,t.plotWidth-.08,t.plotHeight-.08,'#515f62');
  for(const aisle of [t.parkingRearAisle,t.parkingAisle]){
   rect(t.plotWidth/2,aisle,t.plotWidth-.12,.66,'#58666a');
   for(let u=1.0;u<t.plotWidth-1.0;u+=1.50){
    rect(u,aisle,.36,.023,'#c5d2c2');
    rect(u+.12,aisle-.09,.15,.020,'#c5d2c2');
    rect(u+.12,aisle+.09,.15,.020,'#c5d2c2');
   }
  }
  for(const slot of lotSlots(b)){
   rect(slot.u-t.parkingPitch/2,slot.v,.018,1.06,'#e9e6cc');
   rect(slot.u+t.parkingPitch/2,slot.v,.018,1.06,'#e9e6cc');
   rect(slot.u,slot.v+(slot.row%2?.53:-.53),t.parkingPitch-.032,.023,'#e9e6cc');
  }
  // Side lanes are INTERNAL only; both city-road gates are center-front.
  const front=t.frontageV;
  for(const u of [.45,t.plotWidth-.45])
   rect(u,(t.parkingRearAisle+front)/2,.64,front-t.parkingRearAisle+.06,'#58666a');
  rect(t.plotWidth/2,front,t.plotWidth-.12,.65,'#58666a');
  for(const [u,color]of [[t.frontageEntranceU,'#94d9aa'],[t.frontageExitU,'#f3ca88']]){
   rect(u,(front+t.plotHeight-.045)/2,.59,t.plotHeight-front+.04,'#58666a');
   rect(u,t.plotHeight-.15,.47,.045,color);
  }
  for(const u of [1.6,4.0,6.4]){
   rect(u,front,.35,.024,'#c5d2c2');
   rect(u+.12,front-.09,.15,.02,'#c5d2c2');
   rect(u+.12,front+.09,.15,.02,'#c5d2c2');
  }
  return rects;
 }
 // Stop the underlay at the true outer edge of the rear parking bank.
 // The previous full-plot backing exposed a pale ~0.6-cell strip behind
 // every current model. This crops only that backing, never stalls or lanes.
 if(t.compactCottage){
  // Ground-level home behind a separate, single row of six compact bays.
  // Cars keep their usual size; only lateral clearance between bays is tighter.
  rect(1.5,.625,2.95,1.20,'#96af8f');
  const bayFront=t.parkingAisle-t.parkingRowOffset+.62,bayCenter=(1.28+bayFront)/2,bayDepth=bayFront-1.28;
  rect(1.5,bayCenter,2.70,bayDepth,'#515f62');
  rect(1.5,t.parkingAisle,2.94,.55,'#58666a');
  const bays=t.parkingColumns,start=t.parkingStartU,pitch=t.parkingPitch;
  for(let col=0;col<=bays;col++)rect(start+col*pitch,bayCenter,.025,bayDepth,'#e9e6cc');
  rect(start+bays*pitch/2,1.28,bays*pitch,.025,'#e9e6cc');
  for(const u of [t.frontageEntranceU,t.frontageExitU])rect(u,2.93,.34,.14,'#58666a');
  return rects;
 }
 const rearEdge=t.stackedParking?Math.max(.025,t.parkingRearAisle-t.parkingRowOffset-.64):.025;
 if(t.plannedParking){
  const end=t.parkingZoneDepth-.025;
  rect(t.plotWidth/2,(rearEdge+end)/2,t.plotWidth-.05,end-rearEdge,'#9baaa0');
  rect(t.plotWidth/2,t.parkingZoneDepth+t.buildingZoneDepth/2,t.plotWidth-.05,t.buildingZoneDepth-.05,'#96af8f');
 }else{
  const end=t.plotHeight-.025;
  rect(t.plotWidth/2,(rearEdge+end)/2,t.plotWidth-.05,end-rearEdge,t.key==='home_starter'?'#96af8f':'#bdc6ae');
 }
 if(t.stackedParking){
  // Shared grand-house banks, one for compact or two for large lots.
  const rear=t.parkingRearAisle,front=t.parkingRows>1?t.parkingAisle:t.parkingRearAisle;
  const aisles=t.parkingRows>1?[rear,front]:[rear];
  for(const aisle of aisles){
   const bottom=aisle-t.parkingRowOffset-.64,top=aisle+t.parkingRowOffset+.64;
   rect(t.plotWidth/2,(bottom+top)/2,t.plotWidth-.12,top-bottom,'#515f62');
  }
  // Both original side spines STOP at the new frontage road. They used
  // to extend all the way to the street, leaving orphan strips of the OLD
  // entrance/exit beside the new centered city-road gates.
  const forecourt=t.frontageV,sideL=.45,sideR=t.plotWidth-.45;
  for(const u of [sideL,sideR]){
   rect(u,(rear+forecourt)/2,.72,forecourt-rear+.08,'#58666a');
  }
  for(const [bank,aisle] of aisles.entries()){
   const rowStart=bank*2;
   for(let row=0;row<2;row++)for(let col=0;col<t.parkingColumns;col++){
    const slot=lotSlots(b)[(rowStart+row)*t.parkingColumns+col];
    if(!slot)continue; // the last row can be partly filled
    rect(slot.u-t.parkingPitch/2,slot.v,.025,1.24,'#e9e6cc');
    rect(slot.u+t.parkingPitch/2,slot.v,.025,1.24,'#e9e6cc');
    rect(slot.u,slot.v+(row?.62:-.62),t.parkingPitch-.04,.025,'#e9e6cc');
   }
   for(let u=1.1;u<t.plotWidth-1.1;u+=2.1){
    rect(u,aisle,.58,.035,'#c5d2c2');
    rect(u+.21,aisle-.11,.20,.03,'#c5d2c2');
    rect(u+.21,aisle+.11,.20,.03,'#c5d2c2');
   }
  }
  // Dedicated frontage connector: this SINGLE asphalt course joins the
  // side roads, while two short gate necks alone reach the main street.
  // Its ends align with the outer edges of the side lanes (no ragged tabs).
  const entranceU=t.frontageEntranceU,gateOut=t.frontageExitU;
  rect(t.plotWidth/2,forecourt,t.plotWidth-.18,.71,'#58666a');
  const gateEnd=t.plotHeight-.045; // keep the rendered road inside the plot
  for(const u of [entranceU,gateOut])
   rect(u,(gateEnd+forecourt)/2,.69,gateEnd-forecourt+.04,'#58666a');
  // Curbs on the long approach to the facade, broken where parking rows and
  // the turn into the frontage actually meet. Do NOT stripe the lane center.
  const curbStart=front+t.parkingRowOffset+.74,curbEnd=forecourt-.48;
  if(curbEnd>curbStart){
   for(const u of [sideL+.39,sideR-.39])
    rect(u,(curbStart+curbEnd)/2,.026,curbEnd-curbStart,'#bbc9b9');
  }
  // Inside corner radii are paved with the same material as the driveway,
  // giving a readable soft turn instead of a hard 90-degree road junction.
  for(const [u,dir] of [[sideL,1],[sideR,-1]]){
   for(let n=0;n<4;n++){
    const z=(n+.5)/4,spread=.17*Math.sqrt(1-z*z);
    rect(u+dir*(.36+spread/2),forecourt-.34+z*.34,spread+.014,.105,'#58666a');
   }
  }
  // Neat continuous curb above the forecourt, with clear openings at both
  // turning radii; a matching road-edge line only between the two gate necks.
  rect((sideL+entranceU)/2,forecourt-.39,entranceU-sideL-.72,.035,'#bbc9b9');
  rect((gateOut+sideR)/2,forecourt-.39,sideR-gateOut-.72,.035,'#bbc9b9');
  rect(t.plotWidth/2,forecourt+.39,gateOut-entranceU-.95,.032,'#bbc9b9');
  // Pavement striping follows actual travel direction (right-to-left along
  // this forecourt) and the real centered entrance and exit.
  for(const u of [Math.max(1.3,entranceU-.7),Math.min(t.plotWidth-1.3,gateOut+.7)]){
   rect(u,forecourt,.34,.027,'#c5d2c2');
   rect(u-.12,forecourt-.085,.13,.025,'#c5d2c2');
   rect(u-.12,forecourt+.085,.13,.025,'#c5d2c2');
  }
  // The middle frontage between the two street gates is decorative only.
  // Replace the visually-unused road patch with a lit welcome island and
  // planting bed while keeping the working entry and exit carriageways clear.
  const islandMid=(entranceU+gateOut)/2,islandGap=Math.max(0,gateOut-entranceU-1.30),islandTop=t.plotHeight-.10;
  if(islandGap>.25){
   rect(islandMid,(forecourt+islandTop)/2,islandGap,islandTop-forecourt-.12,'#d7cfbc');
   rect(islandMid,(forecourt+islandTop)/2,islandGap-.18,islandTop-forecourt-.24,'#e5ded0');
   rect(islandMid,forecourt+.17,islandGap-.36,.032,'#bbc9b9');
   rect(islandMid,islandTop-.16,islandGap-.46,.032,'#bbc9b9');
   rect(islandMid,(forecourt+islandTop)/2,islandGap-1.08,.28,'#7ea072');
   rect(islandMid,(forecourt+islandTop)/2,Math.max(.08,islandGap-1.46),.10,'#d7b38c');
   for(const u of [islandMid-1.05,islandMid+1.05])rect(u,(forecourt+islandTop)/2,.22,.22,'#f1ca85');
  }
  rect(entranceU,forecourt-.06,.17,.13,'#94d9aa');
  rect(gateOut,forecourt-.06,.17,.13,'#f3ca88');
  const exitU=t.plotWidth-.45;
  // Replace the old internal traffic-light stop bars with calmer threshold
  // markings so the junction stays readable without visible red/green lights.
  rect(exitU-.88,front,.26,.055,'#e5e6d0');
  rect(exitU,front-.86,.40,.055,'#e5e6d0');
  // Gate markers belong to the street-facing entry and exit.
  rect(entranceU,t.plotHeight-.18,.48,.050,'#94d9aa');
  rect(gateOut,t.plotHeight-.18,.48,.050,'#f3ca88');
  return rects;
 }
 if(t.dualParking){
  // TRUE independent parking zones: two vertical stall rows of 30, each with
  // its OWN eastbound aisle. Only the left-hand driveway is shared.
  const slots=lotSlots(b);
  for(const zone of ['A','B']){
   const aisle=zone==='A'?t.parkingAisle:t.parkingUpperAisle;
   const end=zone==='A'?t.parkingExitA:t.parkingExitB;
   const color=zone==='A'?'#515f62':'#465e65';
   rect((.78+end)/2,aisle,end-.78,1.02,color);
   // Painted longitudinal boundaries and directional arrows visibly divide zones.
   rect((.78+end)/2,aisle-.55,end-.78,.028,'#c5d2c2');
   rect((.78+end)/2,aisle+.55,end-.78,.028,'#c5d2c2');
   for(const slot of slots)if(slot.zone===zone){
    rect(slot.u-t.parkingPitch/2,slot.v,.023,1.05,'#e9e6cc');
    rect(slot.u+t.parkingPitch/2,slot.v,.023,1.05,'#e9e6cc');
    rect(slot.u,slot.v-.53,t.parkingPitch-.04,.024,'#e9e6cc');
   }
   for(let u=1.2;u<end-1;u+=2.1){
    rect(u,aisle,.46,.028,'#c5d2c2');
    rect(u+.18,aisle-.10,.19,.024,'#c5d2c2');
    rect(u+.18,aisle+.10,.19,.024,'#c5d2c2');
   }
   // Colour-coded A/B route markers at the shared driveway fork.
   rect(1.15,aisle, .35,.24,zone==='A'?'#f1ca85':'#86d1dc');
  }
  rect(.45,(t.parkingUpperAisle+t.plotHeight)/2,.67,t.plotHeight-t.parkingUpperAisle+.08,'#58666a');
  rect(.45,t.plotHeight-.43,.50,.09,'#94d9aa');
  // Zone B exit runs OUTSIDE the full end of Zone A's aisle, so the paths
  // remain parallel and never cross one another after the shared entrance.
  for(const [u,aisle,zone] of [[t.parkingExitA,t.parkingAisle,'A'],[t.parkingExitB,t.parkingUpperAisle,'B']]){
   rect(u,(aisle+t.plotHeight)/2,.52,t.plotHeight-aisle+.08,'#58666a');
   rect(u,(aisle+t.plotHeight)/2,.026,t.plotHeight-aisle,'#bbc9b9');
   rect(u,t.plotHeight-.43,.50,.09,'#f3ca88');
   rect(u,aisle,.31,.20,zone==='A'?'#f1ca85':'#86d1dc');
  }
  return rects;
 }
 const front=t.size+.22,bottom=t.plotHeight-.12,aisle=t.parkingAisle;
 rect(t.plotWidth/2,(front+bottom)/2,t.plotWidth-.12,bottom-front,'#515f62');
 // Exactly two perimeter stall rows. The center lane is a single continuous
 // eastbound aisle, with no crossroads, internal parking banks or crossovers.
 for(const row of (t.singleParkingRow?[0]:[0,1])){
  const rowV=aisle+(row?t.parkingRowOffset:-t.parkingRowOffset);
  for(let col=0;col<t.parkingColumns;col++){
   const stall=lotSlots(b)[row*t.parkingColumns+col];if(!stall)continue;
   rect(stall.u-t.parkingPitch/2,rowV,.025,1.24,'#e9e6cc');
   rect(stall.u+t.parkingPitch/2,rowV,.025,1.24,'#e9e6cc');
   rect(stall.u,rowV+(row?.62:-.62),t.parkingPitch-.04,.025,'#e9e6cc');
  }
 }
 // Directional lane markings and very long uninterrupted sight lines.
 for(let u=1.1;u<t.plotWidth-1.1;u+=2.1){
  rect(u,aisle,.58,.035,'#c5d2c2');
  rect(u+.21,aisle-.11,.20,.03,'#c5d2c2');
  rect(u+.21,aisle+.11,.20,.03,'#c5d2c2');
 }
 // Short lead-ins at opposite ends link the central strip to one road frontage.
 for(const u of [.45,t.plotWidth-.45]){
  rect(u,(aisle+t.plotHeight)/2,.85,t.plotHeight-aisle+.08,'#58666a');
  rect(u,(aisle+t.plotHeight)/2,.026,t.plotHeight-aisle,'#bbc9b9');
 }
 rect(.45,t.plotHeight-.45,.52,.08,'#94d9aa');
 rect(t.plotWidth-.45,t.plotHeight-.45,.52,.08,'#f3ca88');
 for(const u of [1.05,t.plotWidth-1.05])rect(u,t.plotHeight-.66,.12,.38,'#e5e6d0');
 return rects;
}

export { CATALOG,KINDS,lotPoint,lotSlots,parkingVisuals };
export const SOURCE_REVISION='9e076c0c73f801fa77a5118240042ffa10fe3cb1';

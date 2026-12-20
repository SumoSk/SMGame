import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {TOURIST_TAXI_COLOR,vehicleMotionKind} from '../core/vehicle-visuals.js';
import {createCoreRuntime} from '../core/worker-runtime.js?v=gw4ghost';
import {PHASE,PATH_STATE,allocateVehicleSlot,insertOccSorted,tryCommitLaneChange,stepTrafficKernelTwoPhase,sampleVehicleWorldPose,CAR_LENGTH,CAR_MIN_GAP} from '../core/traffic-kernel.js?v=gw4ghost';
import {makeAudit} from '../render/diagnostics.js?v=gw4ghost';
for(const [file,end] of [['play/city.js','function readParking']])test(file+' early worker frame preserves displayed position and angle',()=>{
 const source=readFileSync(new URL('../'+file,import.meta.url),'utf8');
 const section=source.slice(source.indexOf('let prevPos='),source.indexOf(end));
 let now=0;const c=vm.createContext({roadLab:false,TOURIST_TAXI_COLOR,vehicleMotionKind,performance:{now:()=>now},paused:false,busy:false});
 vm.runInContext(section,c);
 function frame(t,x,a){now=t;const f=new Float32Array(6),u=new Uint32Array(f.buffer);f[0]=x;f[1]=4;f[2]=a;u[5]=123;c.receivePoses(f,u,1,[12],{simSeconds:t/1000});}
 frame(100,0,0);frame(133,.3,Math.PI/6);
 const before={...c.pose(12,.3,4,Math.PI/6,0,123,149)};
 frame(149,.6,Math.PI/3);const after={...c.pose(12,.6,4,Math.PI/3,0,123,149)};
 assert.ok(Math.hypot(after.x-before.x,after.y-before.y)<1e-7);assert.ok(Math.abs(after.angle-before.angle)<1e-7);
 const last={...c.pose(12,.6,4,Math.PI/3,0,123,249)};assert.ok(Math.abs(last.x-.6)<1e-7);assert.ok(Math.abs(last.angle-Math.PI/3)<1e-7);
});
for(const roadType of ['medium','large'])test(roadType+' blocked side recovery remains safe and limits angular jumps',()=>{
 const rt=createCoreRuntime(),{soa:s,pool}=rt;
 rt.handleMessage({type:'editBatch',ops:[{op:'addNode',id:1,x:0,y:0},{op:'addNode',id:2,x:80,y:0},{op:'addEdge',id:1,roadType,startNodeId:1,endNodeId:2}]},()=>{});
 const n=rt.getNet(),[l,m]=n.edgeGroups[0].lanes.map(i=>n.lanes[i]);const audit=makeAudit();let seq=0;
 function car(lane,pos){let i=allocateVehicleSlot(s,++seq);s.phase[i]=PHASE.DRIVING;s.pathState[i]=PATH_STATE.READY;s.groupPaths[i]=Int32Array.of(0);s.groupPathIdx[i]=0;s.s[i]=pos;s.laneId[i]=lane.id;s.speedMul[i]=1;s.primaryOcc[i]=insertOccSorted(pool,n,i,lane.id,s.s[i],false);return i;}
 const ego=car(l,10),front=car(l,10+CAR_LENGTH+CAR_MIN_GAP),hooks={...rt.hooks,allowLaneChange:()=>false,limitPosition:(i,x)=>i===front||i===ego?s.s[i]:x};
 assert.ok(tryCommitLaneChange(s,pool,n,ego,m.id));let last=sampleVehicleWorldPose(s,n,ego,{}).angle,finish=0;
 for(let t=1;t<=60;t++){stepTrafficKernelTwoPhase(s,pool,n,rt.pathQueue,1/30,t,t/30,hooks);const a=sampleVehicleWorldPose(s,n,ego,{}).angle,delta=Math.atan2(Math.sin(a-last),Math.cos(a-last));assert.ok(Math.abs(delta)*180/Math.PI<=11);last=a;const q=audit(rt,t/30,true);assert.equal(q.links+q.gap+q.invalid+q.unexpectedOverlaps+q.unexpectedConflicts+q.stoppedOverlaps,0);if(!finish&&s.changeFromLaneId[ego]<0)finish=t;}
 assert.ok(finish>0&&finish<=45);assert.equal(s.ghostOcc[ego],-1);assert.equal(s.laneId[ego],m.id);
});

test('Road Lab ramp height stays in sync with position across early worker frames',()=>{
 const source=readFileSync(new URL('../play/city.js',import.meta.url),'utf8');
 const section=source.slice(source.indexOf('let prevPos='),source.indexOf('function readParking'));
 let now=0;
 const c=vm.createContext({roadLab:true,TOURIST_TAXI_COLOR,vehicleMotionKind,performance:{now:()=>now}});
 vm.runInContext(section,c);
 for(const sign of [-1,1]){
  c.resetMotion();
  const frame=(t,x)=>{
   now=t;
   const f=new Float32Array([x,4,0,sign*x/16,0,0]),u=new Uint32Array(f.buffer);
   u[5]=123;c.receivePoses(f,u,1,[12],{simSeconds:t/1000});
  };
  const sample=(t,x)=>({...c.pose(12,x,4,0,0,123,t,undefined,sign*x/16)});
  frame(100,0);frame(133,.5);
  const before=sample(149,.5);
  assert.ok(before.x>0&&before.x<.5);
  assert.equal(before.roadHeight,sign*before.x/16);
  frame(149,1);
  assert.equal(sample(149,1).roadHeight,before.roadHeight);
  assert.equal(sample(249,1).roadHeight,sign/16);
 }
});

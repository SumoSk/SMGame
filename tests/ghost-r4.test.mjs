// Node 22. Run from the root with node --test tests/ghost-r4.test.mjs
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createCoreRuntime} from '../core/worker-runtime.js?v=gw4ghost';
import {
  TL_STATE, PHASE, PATH_STATE, allocateVehicleSlot, freeVehicleSlot,
  insertOccSorted, tryCommitLaneChange, stepTrafficKernelTwoPhase,
  isGhostPassPair
} from '../core/traffic-kernel.js?v=gw4ghost';
import {makeAudit} from '../render/diagnostics.js?v=gw4ghost';
import {createLaneIntelligenceState,evaluateMOBILLaneChange} from '../core/lane-intelligence.js?v=gw4ghost';

// Use actual occupancy buckets and signals. Disable autonomous changes so
// each test controls the start of a single maneuver, including near the end.
function fixture(roadType, junction=false) {
  const rt=createCoreRuntime(), {soa:s,pool}=rt, audit=makeAudit();
  const ops=[{op:'addNode',id:1,x:0,y:0}];
  const arms=junction?[[-80,0],[80,0],[0,80],[0,-80]]:[[-80,0]];
  arms.forEach(([x,y],k)=>{
    const id=k+2;
    ops.push({op:'addNode',id,x,y},{
      op:'addEdge',id:k+1,roadType,
      startNodeId:k===1?1:id,endNodeId:k===1?id:1
    });
  });
  rt.handleMessage({type:'editBatch',ops},()=>{});
  const n=rt.getNet(), lanes=n.edgeGroups[0].lanes.map(id=>n.lanes[id]);
  const hooks={...rt.hooks,allowLaneChange:()=>false};
  let counter=0;
  function car(lane,pos,v,path=[0]) {
    const i=allocateVehicleSlot(s,++counter);
    s.phase[i]=PHASE.DRIVING;
    s.pathState[i]=PATH_STATE.READY;
    s.groupPaths[i]=Int32Array.from(path);
    s.groupPathIdx[i]=0;
    s.s[i]=pos;
    s.laneId[i]=lane.id;
    s.speed[i]=v;
    s.speedMul[i]=1;
    s.canOvertake[i]=0;
    s.primaryOcc[i]=insertOccSorted(pool,n,i,lane.id,s.s[i],false);
    return i;
  }
  function tick(t,permitGhost=false) {
    stepTrafficKernelTwoPhase(s,pool,n,rt.pathQueue,1/30,t,t/30,hooks);
    const a=audit(rt,t/30,true);
    assert.equal(a.links+a.gap+a.jumps+a.invalid+a.stoppedOverlaps,0,'invalid movement at '+t);
    assert.equal(a.unexpectedOverlaps+a.unexpectedConflicts,0,'conflict at '+t);
    if(!permitGhost)assert.equal(a.overlaps+a.conflicts,0,'raw overlap at '+t);
    return a;
  }
  return {rt,n,s,pool,lanes,car,tick,hooks};
}
function green(n,c) {
  const j=n.junctions[c.junctionIdx];
  j.mode='manual';
  j.currentGroup=c.approachIndex;
  j.state=TL_STATE.ONGOING;
  return j;
}

for(const speed of [1,2.2,3.5,5])for(const dist of [.81,1.1,1.605]){
  test('edge to connector, v='+speed+', remaining='+dist,()=>{
    const {n,s,pool,lanes:[l,m],car,tick,hooks}=fixture('medium',true);
    const c=n.lanes[m.outgoingByTargetGroup.get(2)];
    green(n,c);
    const front=car(c,.1,0,[0,2]),ego=car(l,l.length-dist,speed,[0,2]);
    hooks.limitPosition=(i,x)=>i===front?s.s[i]:x;
    assert(tryCommitLaneChange(s,pool,n,ego,m.id));
    for(let t=1;t<=900;t++)tick(t);
    assert.equal(s.laneId[ego],m.id);
    assert.equal(s.changeFromLaneId[ego],-1);
    assert(m.length-s.s[ego]+s.s[front]>=.78-1e-5);
    delete hooks.limitPosition;
    for(let t=901;t<=1010;t++)tick(t);
    assert.notEqual(s.laneId[ego],m.id);
    assert(s.active[ego]);
  });
}

for(const from of [0,2]){
  test('exclusive target from lane '+from,()=>{
    const {n,s,pool,lanes,car,tick,hooks}=fixture('large');
    const m=lanes[1], a=car(lanes[from],10,0), b=car(lanes[2-from],10,0);
    const parked=car(m,10,0), commit=i=>tryCommitLaneChange(s,pool,n,i,m.id);
    assert(!commit(a));
    freeVehicleSlot(s,pool,n,parked);
    assert(commit(a));
    assert(!commit(b));
    hooks.limitPosition=i=>s.s[i];
    for(let t=1;t<=60;t++)tick(t);
    assert.equal(s.changeFromLaneId[a],-1);
    assert.equal(s.laneId[a],m.id);
    assert.equal(s.laneId[b],lanes[2-from].id);
    assert(!commit(b));
  });
}

test('denied arrival records real waiting time and can resume',()=>{
  const {n,s,lanes:[l],car,tick,hooks}=fixture('medium');
  const i=car(l,10,0);
  s.toPortalId[i]=77;
  n.portals.set(77,{id:77,entryGroupId:l.groupId,entryLaneId:l.id,entryS:10});
  let calls=0;
  hooks.canArrive=()=>{calls++;return false;};
  for(let t=1;t<=910;t++)tick(t);
  assert(calls>900);
  assert(s.waitSeconds[i]>=30);
  hooks.canArrive=()=>true;
  tick(911);
  assert.equal(s.active[i],0);
});

for(const gap of [.78,1.2,1.3,1.4,1.6,1.8]){
  const escape=gap===.78, caps=escape?[0]:[3,4,5,6,7,8,9,10];
  if([1.3,1.6,1.8].includes(gap))caps.push(0);
  for(const cap of caps)test('change gap='+gap+', cap tick='+cap,()=>{
    const {n,s,pool,lanes:[l,m],car,tick,hooks}=fixture('medium');
    const v=escape?0:2.2, ego=car(l,10,v),front=car(escape?l:m,10+gap,v);
    car(l,7,v);
    s.canOvertake[ego]=1;
    if(escape)assert(evaluateMOBILLaneChange(s,pool,n.bucketTable,n,
      createLaneIntelligenceState(),ego,m.id,1,10).allow);
    assert(tryCommitLaneChange(s,pool,n,ego,m.id));
    let t=0,released=0,ended=0;
    hooks.limitSpeed=(i,x)=>i===front?(escape||(!cap&&t>=5)?0:2.2):x;
    hooks.limitPosition=(i,x)=>i===front&&(escape||(cap&&t>=cap))?s.s[i]:x;
    for(t=1;t<=300;t++){
      tick(t);
      if(!released&&s.ghostOcc[ego]<0)released=t;
      if(!ended&&s.changeFromLaneId[ego]<0){
        assert.equal(s.laneId[ego],m.id);
        ended=t;
      }
    }
    assert(released>0&&released<=ended&&ended<=300);
  });
}

for(const mode of ['go','late','release','blocked','red','another']){
  test('crossing with a stalled vehicle / '+mode,()=>{
    const {rt,n,s,pool,car,tick,hooks}=fixture('medium',true);
    const c=n.lanes[17],approach=n.lanes[8],cross=n.lanes[approach.outgoingByTargetGroup.get(7)];
    const j=green(n,c), exit=n.lanes[cross.nextLaneId];
    const stuck=car(c,c.length*.52,0,[0,2]), v=car(approach,approach.length-.43,0,[4,7]);
    let barrier=-1;
    if(mode==='blocked')barrier=car(exit,.08,0,[7]);
    if(mode==='another')barrier=car(c,.03,0,[0,2]);
    let t=0,yieldAt=0,entered=0,passed=0,normal=0,overlapTicks=0;
    hooks.limitPosition=(i,x)=>{
      if(i===barrier||i===stuck&&t<=(mode==='release'?190:340))return s.s[i];
      if(mode==='late'&&i===v&&s.laneId[i]===cross.id&&t>=180&&t<220)return s.s[i];
      return x;
    };
    for(t=1;t<=410;t++){
      if(t===10&&mode!=='red')j.currentGroup=cross.approachIndex;
      if(t===270&&mode==='blocked'){freeVehicleSlot(s,pool,n,barrier);barrier=-1;}
      const prevS=s.s[v],prevLane=s.laneId[v],a=tick(t,true);
      if(c.yieldSlot===stuck&&!yieldAt)yieldAt=t;
      if(s.laneId[v]===cross.id&&!entered)entered=t;
      if(s.laneId[v]===exit.id&&!passed)passed=t;
      if(s.laneId[stuck]===c.nextLaneId&&!normal)normal=t;
      if(a.overlaps){
        assert(s.s[v]!==prevS||prevLane!==s.laneId[v]);
        assert.equal(a.ghostPassOverlaps,a.overlaps);
        assert(isGhostPassPair(s,n,v,stuck));
        if(!overlapTicks){
          // Inject a frozen pass and a stale trip generation separately.
          // Both must still trigger the original safety checks.
          const speed=s.speed[v],gen=s.tripGen[v];
          s.speed[v]=0;
          const frozen=makeAudit()(rt,t/30,true);
          assert.equal(frozen.stoppedOverlaps,1);
          assert.equal(frozen.unexpectedOverlaps,1);
          s.speed[v]=speed;
          s.tripGen[v]++;
          const stale=makeAudit()(rt,t/30,true);
          assert.equal(stale.unexpectedOverlaps,1);
          assert(stale.unexpectedConflicts>0);
          s.tripGen[v]=gen;
        }
        overlapTicks+=a.overlaps;
      }
    }
    if(mode==='red'||mode==='another'){
      assert.equal(yieldAt+overlapTicks,0);
      if(mode==='red')assert.equal(entered,0);
    }else{
      assert(yieldAt>=150&&entered>yieldAt&&passed>entered&&normal>passed&&overlapTicks>0);
      if(mode==='blocked')assert(entered>=270);
    }
    if(mode==='another'){
      assert.equal(c.yieldSlot,barrier);
      freeVehicleSlot(s,pool,n,barrier);
    }
    assert.equal(j.yieldCount,0);
    assert.equal(cross.passSlot,-1);
  });
}

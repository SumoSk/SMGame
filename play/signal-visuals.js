// Presentation only: six immutable batches (classic and AI × red/yellow/green).
export function signalVisualGroups(signals,sites,details,atlas){
 const groups=Array.from({length:6},()=>[]),packed=new Map();
 if(signals)for(let i=0;i<signals.nodeIds.length;i++)packed.set(signals.nodeIds[i],i);
 const info=new Map((details||[]).map(j=>[j.id,j]));
 // If a current ledger is available, it is authoritative about which nodes
 // actually have traffic lights. Without it, retain the packed-frame fallback.
 const ids=details?info.keys():packed.keys();
 for(const id of ids){
  const poles=sites?.get(id);if(!poles?.length)continue;
  const j=info.get(id),i=packed.get(id),active=i===undefined?-1:signals.activeEdgeIds[i];
  if(!j&&active<0)continue;
  const matching=poles.some(s=>s.edge===active),smart=j?.smart||j?.mode==='smart';
  for(const s of poles){
   if(Math.abs(s.x-atlas.x)>atlas.d*.5+3||Math.abs(s.y-atlas.y)>atlas.d*.5+3)continue;
   // Never hide all physical lights during a missing/stale frame. If no
   // matching edge is available, use conservative all-red presentation.
   const phase=matching&&s.edge===active?signals.lightCode[i]:0;
   const origin=smart?(s.center||j):s;
   const dx=smart?s.axisX??s.dx:s.dx,dy=smart?s.axisY??s.dy:s.dy;
   groups[(smart?3:0)+([0,1,2].includes(phase)?phase:0)].push(origin.x,origin.y,dy,-dx,1,1,1,0);
  }
 }
 return groups;
}

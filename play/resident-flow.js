// A bounded rolling hour in game minutes, saved with the existing ledger.
export function residentFlow(d){
 const rows=d.residentMinutes=Array.isArray(d.residentMinutes)?d.residentMinutes.slice(-60).filter(r=>
  Number.isSafeInteger(r?.minute)&&Number.isSafeInteger(r.entered)&&r.entered>=0&&Number.isSafeInteger(r.left)&&r.left>=0
  &&r.minute<=Math.floor(d.now)&&r.minute>Math.floor(d.now)-60):[];
 function expire(){
  const minute=Math.floor(d.now);
  while(rows.length&&rows[0].minute<=minute-60)rows.shift();
  return minute;
 }
 function record(direction){
  const minute=expire();
  let row=rows.at(-1);
  if(row?.minute!==minute){row={minute,entered:0,left:0};rows.push(row);}
  row[direction]++;
 }
 function read(){
  expire();
  let entered=0,left=0;
  for(const r of rows){entered+=r.entered;left+=r.left;}
  return {entered,left};
 }
 return {record,read};
}

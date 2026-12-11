// Match the game's existing credential sources without copying tokens into URLs.
export function readStudioToken(storage){
 const simple=storage.getItem('smcity-simple-session-v1');
 if(typeof simple==='string'&&/^[a-f0-9]{64}$/i.test(simple))return simple;
 const raw=storage.getItem('smgame-sumoweb-auth');
 if(!raw)return null;
 try{
  const session=JSON.parse(raw);
  const token=session?.access_token;
  return typeof token==='string'&&token.length<=16384&&/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(token)?token:null;
 }catch{return null;}
}

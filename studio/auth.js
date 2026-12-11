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

// A game-initiated navigation uses its live verified session, not a guess about persisted storage format.
export function readStudioBridge(storage,now=Date.now()){
 try{
  const v=JSON.parse(storage.getItem('smcity-studio-auth-bridge-v1')||'null');
  if(v&&typeof v.token==='string'&&v.token.length<=16384&&/^(?:[a-f0-9]{64}|[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/i.test(v.token)&&Number.isFinite(v.expiresAt)&&v.expiresAt>now&&v.expiresAt<=now+3600000)return v.token;
  storage.removeItem?.('smcity-studio-auth-bridge-v1');
 }catch{}
 return null;
}

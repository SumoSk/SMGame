// Per-asset browser drafts, no remote writes. IndexedDB avoids localStorage's small quota.
// A completed write means the transaction committed, not just that a request was queued.
export function openDraftDB(factory=globalThis.indexedDB){
 return new Promise((resolve,reject)=>{if(!factory)return reject(Error('IndexedDB unavailable'));const req=factory.open('smcity-asset-studio-local-v1',1);
 req.onupgradeneeded=()=>{if(!req.result.objectStoreNames.contains('drafts'))req.result.createObjectStore('drafts',{keyPath:'key'})};
 req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error||Error('Cannot open local drafts'));req.onblocked=()=>reject(Error('Local draft database blocked'));});
}
export function draftKey(source,asset){return source+':'+asset}
export async function readLocalDraft(db,key){
 return new Promise((resolve,reject)=>{const tx=db.transaction('drafts','readonly'),r=tx.objectStore('drafts').get(key);r.onsuccess=()=>resolve(r.result??null);r.onerror=()=>reject(r.error);tx.onabort=()=>reject(tx.error||Error('Read aborted'))});
}
export async function writeLocalDraft(db,record){
 return new Promise((resolve,reject)=>{const tx=db.transaction('drafts','readwrite');tx.oncomplete=()=>resolve(record);tx.onerror=()=>reject(tx.error||Error('Write failed'));tx.onabort=()=>reject(tx.error||Error('Write aborted'));tx.objectStore('drafts').put(record);});
}

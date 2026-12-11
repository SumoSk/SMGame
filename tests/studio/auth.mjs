import {readStudioToken,readStudioBridge} from '../../studio/auth.js';
const read=o=>readStudioToken({getItem:k=>o[k]??null});
const simple='a'.repeat(64),jwt='eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.signature';
const old={'smgame-sumoweb-auth':JSON.stringify({access_token:jwt})};
const cases=[
 [old,jwt],
 [{...old,'smcity-simple-session-v1':simple},simple],
 [{'smcity-simple-session-v1':simple},simple],
 [{},null],
 [{'smgame-sumoweb-auth':'not json'},null],
 [{'smgame-sumoweb-auth':JSON.stringify({access_token:'bad'})},null],
 [{...old,'smcity-simple-session-v1':'bad'},jwt]
];
for(const [o,expected] of cases)if(read(o)!==expected)throw Error('Auth storage compatibility failure');

const now=1000;
const bridge=(value)=>({getItem:()=>JSON.stringify(value),removeItem:()=>{}});
for(const [value,expected] of [[{token:simple,expiresAt:now+5000},simple],[{token:jwt,expiresAt:now+5000},jwt],[{token:jwt,expiresAt:now},null],[{token:'bad',expiresAt:now+5000},null],[{token:jwt,expiresAt:now+3600001},null],[null,null]])if(readStudioBridge(bridge(value),now)!==expected)throw Error('Bridge compatibility failure');

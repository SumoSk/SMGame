import {readStudioToken} from '../../studio/auth.js';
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

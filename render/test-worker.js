import {runTests} from './regression.js?v=gw4ghost';
self.onmessage=e=>{if(e.data.type==='run'){runTests(result=>self.postMessage({type:'result',result}));self.postMessage({type:'done'});}};

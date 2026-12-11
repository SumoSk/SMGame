import {cameraDragMode} from '../../studio/camera-input.js';
for(const [buttons,shiftKey,expected] of [[1,false,"orbit"],[2,false,"pan"],[3,false,"pan"],[4,false,"pan"],[1,true,"pan"],[1,false,"orbit"]])if(cameraDragMode({pointerType:'mouse',buttons,shiftKey},{pan:false})!==expected)throw Error('mouse mode '+buttons);
if(cameraDragMode({pointerType:'touch',buttons:1,shiftKey:false},{pan:false})!=='orbit')throw Error('touch mode');
if(cameraDragMode({pointerType:'mouse',buttons:1,shiftKey:false},{pan:true})!=='orbit')throw Error('release chord');

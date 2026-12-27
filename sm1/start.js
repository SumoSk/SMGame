import './city-sound.js?v=r44.19';
import './demand-scroll.js?v=r44.19';
import {onboard} from './onboarding.js?v=r44.21';
try{document.documentElement.classList.toggle('smcity-gray-ui',localStorage.getItem('smcity-theme-light-default-v1')!=='light')}catch{document.documentElement.classList.add('smcity-gray-ui')}
async function boot(){const game=await import('../play/city.js?v=r44.39-online-save');let lesson=false;try{if(new URLSearchParams(location.search).get('roadlab')!=='1')lesson=await onboard();}catch(e){console.warn('SM City onboarding unavailable',e);}
 if(lesson)game.startOnboardingLesson();}
boot().catch(e=>{console.error(e);const el=document.getElementById('engine-error');el.hidden=false;el.textContent='เปิดเกมไม่ได้ · '+e.message;});

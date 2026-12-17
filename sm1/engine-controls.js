const controls=new Map();
const aliases={'map':'world','city-clock':'clock','save-note':'toast','skip-day':'skip','legacy-bottom':'__bottom','control-deck':'__deck','toggle-dock':'toggleDock','error':'engine-error','erase-shortcut':'__erase','quick-close':'__quickClose'};
const make=(id,tag='button')=>{const e=document.createElement(tag);e.id='engine-'+id;e.hidden=true;controls.set(id,e);return e;};
for(const id of ['build','erase','lot-build','lot-catalog','lot-tabs','lot-items','dock-idle','lanes','save-city','load-city','save-menu','local-save','cloud-open','cloud-shortcut','cloud-save-menu','exit-land','land-tool','grid-toggle','graphics-retry','graphics-message','graphics-status','road-confirm','road-confirm-text','road-confirm-yes','road-confirm-no','road-confirm-icon','road-confirm-caption','lot-confirm','lot-confirm-yes','lot-confirm-no','lot-confirm-icon','lot-confirm-text','__erase','__quickClose'])make(id);
for(const key of ['small','medium','large']){const e=document.createElement('input');e.type='radio';e.name='lanes';e.value=key;e.checked=key==='small';controls.get('lanes').append(e);}
export function get(id){if(id==='__bottom'||id==='legacy-bottom')return document.querySelector('.bottom');if(id==='__deck'||id==='control-deck')return document.querySelector('.control-deck');const k=aliases[id]||id;return controls.get(k)||document.getElementById(k)||make(k);}
export function query(sel){if(sel==='input[name="lanes"]:checked')return controls.get('lanes').querySelector(':checked');if(sel.startsWith('#')&&!sel.includes(' '))return get(sel.slice(1));return document.querySelector(sel);}
export function queryAll(sel){return document.querySelectorAll(sel==='#speed-controls button'?'.playback [data-speed]':sel);}
export function selectLane(key){for(const e of controls.get('lanes').children)e.checked=e.value===key;}
export function readLane(){return query('input[name="lanes"]:checked')?.value||'small';}

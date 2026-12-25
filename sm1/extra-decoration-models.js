// Static legacy-style prop kits for SM CITY R44.20.
// Geometry IDs reference the shared low-poly primitives in decoration-models.js.
// Local units match the existing decoration atlas; every piece is collision-free.
const rgb=h=>[parseInt(h.slice(1,3),16)/255,parseInt(h.slice(3,5),16)/255,parseInt(h.slice(5,7),16)/255];
// The city tile is 8 m wide. Recipes below are authored in metres, then
// converted to world units so furniture remains proportional to a 1.70 m person.
const UNIT=.2; // 1.6 m per world unit; model coordinates are deliberately compact.
const part=(geo,x,y,z,w,h,d,color)=>{
 const sx=geo===2?w*UNIT/1.9:w*UNIT, sy=h*UNIT, sz=geo===2?d*UNIT/2:d*UNIT;
 x*=UNIT;y*=UNIT;z*=UNIT;
 return [geo,[sx,0,0,0,0,sy,0,0,0,0,sz,0,x,y,z,1],
  [1/sx,0,0,0,1/sy,0,0,0,1/sz],rgb(color)];
};
const box=(x,y,z,w,h,d,c)=>part(6,x,y,z,w,h,d,c);
const round=(x,y,z,w,h,d,c)=>part(2,x,y,z,w,h,d,c);
const sphere=(x,y,z,w,h,d,c)=>part(7,x,y,z,w,h,d,c);
const make=(...p)=>p;
export function extraDecorationModels(){
 return {
  // Outdoor restaurant: table set, plates, menu board and warm lantern.
  restaurant_table:make(
   box(0,.47,0,.82,.075,.62,"#79563b"),box(0,.42,0,.72,.035,.53,"#b88b5c"),
   ...[-.32,.32].flatMap(x=>[-.23,.23].map(z=>box(x,.22,z,.055,.42,.055,"#4d5558"))),
   round(-.22,.525,-.08,.15,.018,.15,"#f4eee1"),round(.22,.525,.08,.15,.018,.15,"#f4eee1"),
   round(-.22,.55,-.08,.045,.012,.045,"#d5a64d"),round(.22,.55,.08,.045,.012,.045,"#d5a64d"),
   ...[-.56,.56].flatMap(x=>[
    box(x,.22,0,.055,.42,.055,"#4b5559"),box(x,.43,0,.34,.06,.34,"#314b4d"),
    box(x,.66,.14,.34,.48,.055,"#314b4d")
   ])
  ),
  restaurant_menu:make(
   box(0,.56,0,.12,1.05,.12,"#4d5960"),box(0,1.13,0,.68,.58,.09,"#263f4a"),
   box(0,1.13,.052,.56,.46,.012,"#e9dfc9"),
   box(-.12,1.23,.062,.3,.035,.012,"#c77b42"),box(.1,1.12,.062,.23,.025,.012,"#638d83"),
   box(-.08,1.02,.062,.34,.018,.012,"#6b7780"),box(.12,1.02,.062,.19,.018,.012,"#6b7780")
  ),
  restaurant_lantern:make(
   box(0,.05,0,.07,.1,.07,"#35434a"),box(0,.63,0,.055,1.08,.055,"#5c6260"),
   box(0,1.17,0,.34,.34,.34,"#a66d39"),box(0,1.17,0,.25,.25,.25,"#ffcf7b"),
   box(0,1.38,0,.4,.055,.4,"#35434a"),box(0,.96,0,.4,.055,.4,"#35434a")
  ),
  // Mall rooftop solar installation and HVAC.
  mall_solar_panels:make(
   box(0,.12,0,2.25,.12,1.35,"#66747b"),
   ...[-.72,0,.72].flatMap(x=>[
    box(x,.29,0,.66,.055,1.08,"#243d59"),
    box(x,.323,0,.61,.012,1.02,"#477e9e"),
    box(x,.334,0,.025,.014,1.02,"#b9d5dc"),
    ...[-.34,0,.34].map(z=>box(x,.337,z,.61,.014,.018,"#b9d5dc"))
   ]),
   ...[-.9,.9].map(x=>box(x,.23,-.62,.07,.28,.07,"#a7b4b7"))
  ),
  mall_air_conditioner:make(
   box(0,.27,0,.9,.5,.58,"#c7d0d1"),box(0,.53,0,.82,.06,.52,"#e5ebea"),
   round(-.2,.28,.3,.27,.27,.06,"#788b91"),round(.2,.28,.3,.27,.27,.06,"#788b91"),
   round(-.2,.28,.34,.18,.18,.035,"#b7c7c8"),round(.2,.28,.34,.18,.18,.035,"#b7c7c8"),
   box(0,.12,-.31,.78,.12,.06,"#6d7d82")
  ),
  // Pub: bar counter, stage, neon sign, dance floor, drinks kiosk, speakers, DJ deck.
  pub_bar:make(
   box(0,.46,0,1.75,.82,.48,"#392d39"),box(0,.9,0,1.82,.12,.55,"#b77b4e"),
   box(0,.53,.25,1.58,.34,.025,"#62434a"),
   ...[-.58,0,.58].map(x=>box(x,1.05,-.08,.34,.2,.25,"#7b4b48")),
   ...[-.6,0,.6].map(x=>round(x,1.19,-.08,.08,.08,.08,"#e6b76c"))
  ),
  pub_stage:make(
   box(0,.12,0,2.25,.24,1.35,"#252c42"),box(0,.27,0,2.1,.08,1.2,"#3f4761"),
   box(0,.98,-.5,2.15,1.35,.12,"#302b4c"),
   box(0,1.7,-.5,2.28,.12,.2,"#bb4c9d"),
   ...[-.82,0,.82].map(x=>box(x,1.15,-.39,.08,.88,.06,"#50dbe8")),
   ...[-.72,.72].map(x=>box(x,.47,.48,.18,.58,.18,"#353d5b"))
  ),
  pub_neon_sign:make(
   box(0,.58,0,.1,1.1,.1,"#33374c"),box(0,1.28,0,1.25,.65,.09,"#211f3d"),
   box(0,1.3,.055,1.08,.48,.025,"#f04dbb"),
   box(-.29,1.3,.075,.055,.32,.018,"#7bf4ff"),
   box(0,1.48,.075,.52,.035,.018,"#7bf4ff"),
   box(.28,1.18,.075,.48,.035,.018,"#7bf4ff"),
   box(0,.94,0,.5,.06,.1,"#a34d93")
  ),
  pub_dance_floor:make(
   box(0,.035,0,2.4,.07,2.1,"#202a43"),
   ...[-.8,0,.8].flatMap(x=>[-.65,0,.65].map(z=>box(x,.079,z,.72,.025,.57,
    (Math.round((x+z)*10)%3===0)?"#49c8df":(Math.round((x-z)*10)%2===0)?"#a04ee1":"#e24d9c"))),
   ...[-1.08,1.08].map(x=>box(x,.12,0,.045,.18,1.85,"#5ce9f4"))
  ),
  pub_drink_kiosk:make(
   box(0,.42,0,.82,.78,.55,"#3d3448"),box(0,.84,0,.92,.12,.64,"#d18a58"),
   box(0,.52,.29,.7,.42,.025,"#654b61"),
   ...[-.24,0,.24].map(x=>box(x,.97,-.08,.1,.18,.1,"#7fe4e8")),
   box(0,1.12,0,.75,.08,.48,"#ad4b9c")
  ),
  pub_speaker:make(
   box(0,.58,0,.54,1.12,.42,"#222b3d"),
   round(0,.72,.225,.34,.34,.045,"#0e1525"),
   round(0,.72,.255,.22,.22,.025,"#4b6b86"),
   round(0,.3,.225,.17,.17,.045,"#111a2b"),
   box(0,1.18,0,.42,.08,.34,"#6d7189")
  ),
  pub_dj_table:make(
   box(0,.48,0,1.25,.72,.52,"#30334b"),box(0,.88,0,1.32,.12,.58,"#8b4c8b"),
   box(0,.96,0,.94,.035,.38,"#20283c"),
   ...[-.34,.34].map(x=>round(x,1.01,0,.38,.045,.34,"#55d9e7")),
   ...[-.15,.15].map(x=>box(x,1.035,.08,.055,.025,.12,"#f4d278")),
   box(0,1.04,-.13,.22,.025,.08,"#d95bba")
  ),
  // Shop: illuminated product showcase and multi-tier retail shelf.
  shop_display_case:make(
   box(0,.12,0,1.18,.22,.66,"#47535b"),box(0,.48,0,1.12,.5,.6,"#9ac3c7"),
   box(0,.48,0,1.02,.42,.52,"#d8e7e4"),
   box(0,.75,0,1.15,.045,.64,"#4a606a"),
   ...[-.38,0,.38].map(x=>box(x,.57,.04,.16,.16,.14,"#d2a66d")),
   box(0,.91,0,1.2,.045,.68,"#3e535e")
  ),
  shop_product_shelf:make(
   ...[.15,.58,1.01].map(y=>box(0,y,0,1.3,.055,.38,"#9b7650")),
   ...[-.61,.61].map(x=>box(x,.58,0,.055,1.18,.4,"#5c6570")),
   ...[-.42,-.14,.14,.42].flatMap(x=>[.29,.72].map(y=>box(x,y,.04,.12,.18,.14,
    (Math.round((x+y)*100)%2)?"#d68a52":"#6e9d9a"))),
   box(0,1.2,0,1.34,.08,.42,"#53636a")
  ),
  shop_rest_bench:make(
   box(0,.38,0,1.25,.12,.4,"#a77b50"),
   ...[-.48,.48].map(x=>box(x,.2,0,.07,.38,.34,"#505d63")),
   box(0,.67,-.16,1.2,.42,.07,"#8d6849"),
   ...[-.4,0,.4].map(x=>box(x,.7,-.11,.045,.28,.035,"#4f5b60"))
  ),
  // Factory staff rest pavilion, distinct from the factory's functional plant.
  industrial_pavilion:make(
   ...[-.78,.78].flatMap(x=>[-.48,.48].map(z=>box(x,.78,z,.09,1.52,.09,"#79583d"))),
   box(0,1.58,0,1.82,.14,1.28,"#654b37"),
   box(0,1.69,0,1.94,.12,1.38,"#8e6d4a"),
   box(0,1.42,0,1.55,.08,1.02,"#d0b080"),
   box(0,.28,0,1.12,.08,.36,"#6f986c"),
   ...[-.42,.42].map(x=>box(x,.55,0,.06,.55,.06,"#79583d"))
  )
 };
}

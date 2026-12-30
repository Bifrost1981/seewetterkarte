'use strict';
{
/* Wird von werkzeug/fassung.py gesetzt */
const FASSUNG='9a3cc053';
const $=i=>document.getElementById(i),KN=1,H=36e5,PI=Math.PI;
const esc=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const komma=(v,n=0)=>v.toFixed(n).replace('.',',');
const DIR=['N','NNO','NO','ONO','O','OSO','SO','SSO','S','SSW','SW','WSW','W','WNW','NW','NNW'];
const ri=g=>DIR[Math.round(((g%360)+360)%360/22.5)%16];
const UP=[1,4,7,11,17,22,28,34,41,48,56,64],bft=k=>{let i=0;while(i<12&&k>=UP[i])i++;return i};

/* ---------- Farben ---------- */
/* Jede Skala: Stützstellen [Wert, Farbe]. Dazwischen wird in OKLab gemischt, damit die Übergänge gleichmäßig wirken. */
const SK={
 wind:{e:'kn',s:[[0,'#f2f6f4'],[4,'#d3eaea'],[7,'#a2d6db'],[11,'#66b9c9'],[17,'#5fb79f'],[22,'#f3d480'],[28,'#f2a65f'],[34,'#e36a52'],[41,'#bd355c'],[48,'#7d2869'],[56,'#43205a']]},
 welle:{e:'m',s:[[0,'#f1f6f4'],[.5,'#cfe9e2'],[1,'#98d3cd'],[1.5,'#66bcc4'],[2,'#48a0bd'],[2.5,'#4484b4'],[3,'#5268a8'],[4,'#704b99'],[6,'#9c3079'],[8,'#5f1745']]},
 strom:{e:'kn',s:[[0,'#f3f5f2'],[.2,'#d9ebe4'],[.4,'#aedccd'],[.7,'#6fc0b3'],[1,'#3b9c9f'],[1.5,'#f0c274'],[2,'#ea8f5c'],[3,'#c9415a'],[4,'#7c2560']]},
 wasser:{e:'°C',f:['#3b4a9b','#3f78bb','#62a6cb','#9accd3','#d3e6d5','#f6e7b4','#f5c583','#e99463','#cf5d51']},
 /* Gewöhnliche Windsee in der Ostsee liegt bei 0,031–0,038 und bleibt deshalb kühl; warm wird erst, was darüber hinausgeht */
 steil:{e:'',g:[.012,.022,.039,.048],t:['flach','lang','normal','steil','Brecher'],s:[[0,'#eef5f3'],[.012,'#d3e9e5'],[.022,'#aad6d8'],[.036,'#7fbcc6'],[.041,'#f3cf80'],[.048,'#e5785a'],[.065,'#a92a5b']]}};
const EB=[
 {id:'wind',n:'Wind',sk:'wind',pf:'wind'},{id:'boeen',n:'Böen',sk:'wind',pf:'wind'},{id:'welle',n:'Welle',sk:'welle',pf:'welle'},
 {id:'duenung',n:'Dünung',sk:'welle',pf:'duenung'},{id:'strom',n:'Strom',sk:'strom',pf:'strom'},{id:'steil',n:'Steile See',sk:'steil',pf:'strom'},{id:'wasser',n:'Wassertemperatur',sk:'wasser',pf:null}];
const rgb=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16));
const lin=c=>(c/=255)<=.04045?c/12.92:((c+.055)/1.055)**2.4,gam=c=>255*Math.max(0,Math.min(1,c<=.0031308?12.92*c:1.055*c**(1/2.4)-.055));
const lab=h=>{const[r,g,b]=rgb(h).map(lin),l=Math.cbrt(.4122214708*r+.5363325363*g+.0514459929*b),m=Math.cbrt(.2119034982*r+.6806995451*g+.1073969566*b),q=Math.cbrt(.0883024619*r+.2817188376*g+.6299787005*b);return[.2104542553*l+.793617785*m-.0040720468*q,1.9779984951*l-2.428592205*m+.4505937099*q,.0259040371*l+.7827717662*m-.808675766*q]};
const ausLab=([L,a,b])=>{const l=(L+.3963377774*a+.2158037573*b)**3,m=(L-.1055613458*a-.0638541728*b)**3,q=(L-.0894841775*a-1.291485548*b)**3;return[4.0767416621*l-3.3077115913*m+.2309699292*q,-1.2684380046*l+2.6097574011*m-.3413193965*q,-.0041960863*l-.7034186147*m+1.707614701*q].map(c=>Math.round(gam(c)))};
const mix=(a,b,w)=>a.map((x,i)=>x+(b[i]-x)*w),NL=768,LUTS=new Map();
function lut(n){const k=n+S.modus+(n==='wasser'?S.revier:'');if(LUTS.has(k))return LUTS.get(k);const s=stufen(n).map(q=>lab(q[1])),L=new Uint8Array(NL*3);
 for(let i=0;i<NL;i++){const p=i/(NL-1)*(s.length-1),j=Math.min(p|0,s.length-2);let c=mix(s[j],s[j+1],p-j);
  if(S.modus==='daemmer'){c=[.22+c[0]*.48,c[1]*.95,c[2]*.95];if(n!=='wasser')c=mix(lab('#1f3f4d'),c,Math.min(1,p/(s.length-1)*3.4))}
  if(S.modus==='nacht'){const w=p/(s.length-1);c=lab('#1d0503').map((x,i)=>x+(lab('#d9452f')[i]-x)*w**.9)}
  L.set(ausLab(c),i*3)}
 LUTS.set(k,L);return L}
function stufen(n){const q=SK[n];if(n!=='wasser')return q.s;if(q.r===S.revier)return q.s;let lo=99,hi=-99;for(const v of D.g.temperatur.f.wasser)if(v===v){if(v<lo)lo=v;if(v>hi)hi=v}lo=Math.floor(lo);const st=Math.max(.5,Math.ceil((hi-lo)/8*2)/2);q.r=S.revier;return q.s=q.f.map((f,i)=>[lo+st*i,f])}
/* Lage auf der Skala 0…1: Die Stützstellen stehen in gleichem Abstand */
const pos=(s,v)=>{const n=s.length-1;if(v<=s[0][0])return 0;let i=1;while(i<n&&v>=s[i][0])i++;return Math.min(1,(i-1+(v-s[i-1][0])/(s[i][0]-s[i-1][0]))/n)};
const ton=(n,v)=>{const L=lut(n),i=Math.round(pos(stufen(n),v)*(NL-1))*3;return[L[i],L[i+1],L[i+2]]};
const css=c=>`rgb(${c})`,textAuf=c=>S.modus==='nacht'?(c[0]>150?'#120303':'#ff8a78'):(.3*c[0]+.59*c[1]+.11*c[2]>140?'#13242e':'#fff');

/* ---------- Zustand ---------- */
const S={revier:'kanaren',ebene:'wind',modus:'tag',t:0,utc:false,auto:true,punkte:{},linien:!matchMedia('(prefers-reduced-motion:reduce)').matches,iso:false,duese:true,gitter:false,gAn:true,gw:20,gb:28,gh:2};
try{Object.assign(S,JSON.parse(localStorage.getItem('swk:einstellungen')||'{}'),{t:0})}catch(e){}
const merke=()=>{try{const{t,p,...r}=S;localStorage.setItem('swk:einstellungen',JSON.stringify(r))}catch(e){}};
const REV={
 kanaren:{name:'Kanarische Inseln',tz:'Atlantic/Canary',p:[28.12,-15.95],start:[28.4,-15.75],helm:'kanaren',
  orte:[['Lanzarote',29.04,-13.66,0,1],['Fuerteventura',28.42,-14.02,0,1],['Gran Canaria',27.95,-15.6,0,1],['Teneriffa',28.27,-16.62,0,1],['La Gomera',28.12,-17.24,0,1],['La Palma',28.67,-17.86,0,1],['El Hierro',27.74,-18.02,0,1],['La Graciosa',29.25,-13.51,260,1],
   ['Las Palmas',28.13,-15.425,0],['Santa Cruz',28.47,-16.243,0],['Arrecife',28.96,-13.54,95],['Puerto del Rosario',28.497,-13.857,110],['Los Cristianos',28.047,-16.718,110],['San Sebastián',28.089,-17.108,130],['Santa Cruz de la Palma',28.677,-17.765,110],['Morro Jable',28.05,-14.36,130],['Mogán',27.817,-15.763,150],['La Restinga',27.64,-17.98,140],['Corralejo',28.74,-13.86,180],['Playa Blanca',28.858,-13.835,220],['Pasito Blanco',27.747,-15.62,260],['Agaete',28.1,-15.709,220],['Radazul',28.402,-16.325,260],['Garachico',28.373,-16.762,240],['Tazacorte',28.643,-17.945,200],['Valle Gran Rey',28.08,-17.332,260],['La Estaca',27.783,-17.902,220],['Gran Tarajal',28.21,-14.022,200]],
  /* Mittellinie in Windrichtung (Nordostpassat): [Breite, Länge, halbe Breite in Grad]. m: im Modell erkennbar */
  duesen:[
   {n:'Kanal Teneriffa–Gran Canaria',m:1,a:[[28.6,-15.82,.05],[28.42,-15.9,.15],[28.15,-16.04,.21],[27.88,-16.28,.2],[27.6,-16.58,.16],[27.35,-16.88,.09],[27.2,-17.08,.02]]},
   {n:'Kanal La Palma–La Gomera',m:1,a:[[28.64,-17.42,.04],[28.5,-17.5,.12],[28.28,-17.68,.16],[28.05,-17.92,.13],[27.92,-18.15,.08],[27.85,-18.32,.02]]},
   {n:'Südosten von Gran Canaria (Gando bis Maspalomas)',m:1,a:[[28.06,-15.27,.03],[27.92,-15.27,.08],[27.7,-15.36,.12],[27.5,-15.56,.13],[27.3,-15.82,.09],[27.17,-16.0,.02]]},
   {n:'Kanal Teneriffa–La Gomera',m:0,a:[[28.42,-16.98,.02],[28.28,-16.98,.07],[28.1,-16.98,.095],[27.92,-17.07,.09],[27.74,-17.22,.05],[27.65,-17.32,.015]]},
   {n:'Kanal Fuerteventura–Gran Canaria (vor Jandía)',m:0,a:[[28.28,-14.6,.03],[28.14,-14.64,.11],[27.95,-14.74,.14],[27.75,-14.89,.1],[27.6,-15.03,.02]]},
   {n:'Bocayna-Straße (Lanzarote–Fuerteventura)',m:0,a:[[28.88,-13.68,.035],[28.81,-13.85,.05],[28.73,-14.03,.06],[28.62,-14.2,.03]]},
   {n:'El Río (La Graciosa–Lanzarote)',m:0,a:[[29.27,-13.42,.02],[29.22,-13.5,.02],[29.12,-13.62,.03]]}]},
 'w-ostsee':{name:'Westliche Ostsee',tz:'Europe/Berlin',p:[54.6,11.0],start:[54.85,11.6],helm:'ostsee',
  orte:[['Kopenhagen',55.69,12.6,0],['Kiel',54.33,10.15,0],['Göteborg',57.695,11.93,0],['Rostock',54.15,12.1,0],['Aarhus',56.155,10.22,0],['Malmö',55.61,12.99,0],['Travemünde',53.96,10.87,0],['Stralsund',54.317,13.1,0],['Flensburg',54.795,9.435,0],['Rügen',54.45,13.42,60,1],['Bornholm',55.13,14.92,0,1],['Fehmarn',54.455,11.13,70,1],['Lolland',54.78,11.35,60,1],['Seeland',55.5,11.9,0,1],['Fünen',55.32,10.35,0,1],
   ['Helsingborg',56.045,12.69,80],['Rønne',55.1,14.69,80],['Sassnitz',54.51,13.645,85],['Korsør',55.33,11.13,90],['Grenaa',56.41,10.925,85],['Trelleborg',55.37,13.155,90],['Ystad',55.425,13.825,85],['Halmstad',56.665,12.85,80],['Varberg',57.11,12.24,80],['Anholt',56.71,11.52,90,1],['Læsø',57.27,11.0,80,1],['Samsø',55.86,10.61,110,1],['Møn',54.98,12.35,120,1],['Falster',54.82,11.93,120,1],['Langeland',54.95,10.8,200,1],['Ærø',54.88,10.37,200,1],['Svendborg',55.057,10.615,110],['Kalundborg',55.677,11.09,110],['Nyborg',55.306,10.79,130],['Gedser',54.573,11.925,110],['Wismar',53.9,11.455,110],['Heiligenhafen',54.373,10.985,130],['Kolding',55.492,9.5,130],['Sønderborg',54.912,9.783,120],['Fredericia',55.56,9.755,150],['Helsingør',56.035,12.617,160],['Simrishamn',55.557,14.355,120],['Greifswald',54.1,13.45,120],['Świnoujście',53.91,14.26,100],['Kappeln',54.663,9.935,160],['Eckernförde',54.475,9.84,170],['Laboe',54.402,10.215,300],['Burgstaaken',54.418,11.19,220],['Großenbrode',54.36,11.085,300],['Grömitz',54.14,10.95,220],['Neustadt',54.1,10.81,260],['Kühlungsborn',54.153,11.77,200],['Barth',54.37,12.725,220],['Marstal',54.853,10.525,200],['Rudkøbing',54.937,10.708,240],['Faaborg',55.093,10.235,200],['Nakskov',54.83,11.135,200],['Kerteminde',55.45,10.665,210],['Juelsminde',55.715,10.015,200],['Ebeltoft',56.195,10.673,200],['Vordingborg',55.005,11.905,200],['Klintholm',54.953,12.465,240],['Rødvig',55.253,12.373,240],['Køge',55.455,12.198,190],['Lauterbach',54.342,13.5,260],['Vitte',54.568,13.108,280],['Glowe',54.572,13.463,320],['Nexø',55.06,15.135,200],['Ballen',55.817,10.643,260],['Skanör',55.417,12.83,240],['Frederikshavn',57.435,10.545,75]],duesen:[]}};

/* ---------- Speicher ---------- */
/* Eigene Datenbank statt Cache-Speicher: Seewetter und EuroHelm liegen unter derselben Adresse und räumen bei ihren Aktualisierungen fremde Caches ab. */
const QUELLE='https://raw.githubusercontent.com/Bifrost1981/seewetterkarte/daten/daten/';
let dbv=null;const db=()=>dbv??=new Promise((ok,nein)=>{const r=indexedDB.open('seewetterkarte',1);r.onupgradeneeded=()=>{for(const n of['huelle','daten'])if(!r.result.objectStoreNames.contains(n))r.result.createObjectStore(n)};r.onsuccess=()=>{r.result.onversionchange=()=>{r.result.close();dbv=null};ok(r.result)};r.onerror=()=>nein(r.error);r.onblocked=()=>nein(Error('Datenbank gesperrt'))}).catch(e=>{dbv=null;throw e});
const dbTu=async(art,f)=>{const d=await db();return new Promise((ok,nein)=>{const t=d.transaction('daten',art),q=f(t.objectStore('daten'));t.oncomplete=()=>ok(q?.result);t.onerror=t.onabort=()=>nein(t.error||Error('Speichern abgebrochen'))})};
const hol=id=>dbTu('readonly',s=>s.get(id)).catch(()=>null),leg=(id,v)=>dbTu('readwrite',s=>s.put(v,id)),weg0=id=>dbTu('readwrite',s=>s.delete(id));

/* ---------- Pakete laden ---------- */
const TEILE=['wetter','strom'],umfang=k=>TEILE.reduce((s,n)=>s+k[n].gepackt,0),MB=n=>komma(n/1e6,1)+' MB';
/* Netz mit Frist: hängende Verbindungen im Hafen-WLAN sollen nicht ewig blockieren */
async function netz(url,frist,o={}){const a=new AbortController();let u=setTimeout(()=>a.abort(),frist);const r=await fetch(url,{...o,signal:a.signal});if(!r.ok)throw Error('HTTP '+r.status);return{r,weiter:()=>{clearTimeout(u);u=setTimeout(()=>a.abort(),frist)},fertig:()=>clearTimeout(u)}}
async function koepfe(id){const n=await netz(QUELLE+id+'.json',15000,{cache:'no-cache'});try{const k=await n.r.json();for(const t of TEILE)if(k[t]?.format!==1||!/^[a-z]+-[0-9a-f]{10}\.bin\.gz$/.test(k[t].datei))throw Error('unbekanntes Format');return k}finally{n.fertig()}}
const gleich=(a,b)=>!!a&&!!b&&TEILE.every(n=>a[n].datei===b[n].datei);
/* Lädt beide Teile, prüft Länge und Prüfsumme und liefert erst dann. Unveränderte Teile kommen aus dem Speicher. */
async function hole(id,k,alt,fort){
 const teile={},ganz=umfang(k);let da=0;
 for(const t of TEILE){const e=k[t];if(alt&&alt.k[t].datei===e.datei){teile[t]=alt.teile[t];da+=e.gepackt;continue}
  const n=await netz(QUELLE+id+'/'+e.datei,30000),L=n.r.body.getReader(),st=[];let m=0;
  try{for(;;){const{done,value}=await L.read();if(done)break;n.weiter();st.push(value);m+=value.length;fort(da+Math.min(m,e.gepackt),ganz)}}finally{n.fertig()}
  if(m!==e.gepackt)throw Error('unvollständig');
  const b=await new Blob(st).arrayBuffer();
  const h=[...new Uint8Array(await crypto.subtle.digest('SHA-256',b))].map(x=>x.toString(16).padStart(2,'0')).join('');
  if(!e.datei.includes(h.slice(0,10)))throw Error('Prüfsumme falsch');
  teile[t]=b;da+=m}
 return{k,teile,geholt:Date.now()}}

/* ---------- Pakete lesen ---------- */
const LANDG=new Map();
async function land(id){
 if(LANDG.has(id))return LANDG.get(id);
 const a=await fetch('land/'+id+'.json');if(!a.ok)throw Error('Küste '+a.status);const j=await a.json(),o={};
 for(const s of['grob','fein']){const K=new Map();for(const q of j[s]){let x=0,y=0,a=1e9,b=-1e9,c=1e9,d=-1e9;const P=[];for(let i=0;i<q.length;i+=2){x+=q[i];y+=q[i+1];const X=x/1e4,Y=-merc(y/1e4);P.push(X,Y);a=Math.min(a,X);b=Math.max(b,X);c=Math.min(c,Y);d=Math.max(d,Y)}const k=P.length>1500?Symbol():(a/.5|0)+'/'+(c/.8|0);let g=K.get(k);if(!g)K.set(k,g={p:new Path2D(),b:[1e9,-1e9,1e9,-1e9]});g.b=[Math.min(g.b[0],a),Math.max(g.b[1],b),Math.min(g.b[2],c),Math.max(g.b[3],d)];for(let i=0;i<P.length;i+=2)i?g.p.lineTo(P[i],P[i+1]):g.p.moveTo(P[0],P[1]);g.p.closePath()}o[s]=[...K.values()]}
 LANDG.set(id,o);return o}
async function entpacke(id,p){
 const D={id,g:{},k:p.k,erzeugt:Date.parse(p.k.wetter.erzeugt),...await land(id)};
 for(const t of TEILE){
  const roh=new Uint8Array(await new Response(new Blob([p.teile[t]]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  for(const[name,e]of Object.entries(p.k[t].gruppen)){
   const G=p.k[t].gitter[name],nt=e.zeiten.length,m=G.ny*G.nx,o={...G,z:e.zeiten.map(x=>Date.parse(x)),modell:e.modell,laeufe:e.laeufe,m,f:{}};
   for(const[f,x]of Object.entries(e.felder)){
    const N=nt*m,u=new Uint16Array(N),w=new Float32Array(N),A=x.ab,B=x.ab+N,q=x.faktor;
    for(let i=0;i<N;i++){let v=roh[A+i]|roh[B+i]<<8;if(i>=m)v=v+u[i-m]&65535;u[i]=v;const s=v<<16>>16;w[i]=s===-32768?NaN:s*q}
    o.f[f]=w;await null}
   if(o.f.richtung){const q=o.f.richtung,U=new Float32Array(q.length),V=new Float32Array(q.length);for(let i=0;i<q.length;i++){U[i]=-Math.sin(q[i]*PI/180);V[i]=-Math.cos(q[i]*PI/180)}o.f.u=U;o.f.v=V;delete o.f.richtung} /* u,v = wohin */
   D.g[name]=o}}
 D.t0=D.g.wind.z[0];D.n=Math.round((D.g.wind.z.at(-1)-D.t0)/H);
 return D}

/* ---------- Abfrageschicht ---------- */
let D=null;const spei=new Map();
/* Feld zu einem Zeitpunkt als Gitter; Böen sind Höchstwerte des Zeitraums und werden nicht gemittelt */
function gitter(gr,f,t){
 const k=gr+f+t.toFixed(2);if(spei.has(k))return spei.get(k);
 const g=D.g[gr],ms=D.t0+t*H;let i=g.z.findIndex(z=>z>=ms);
 if(i<0||ms<g.z[0]-6*H)return null;
 let a;const F=g.f[f],m=g.m;
 if(i===0||g.z[i]===ms||f==='boeen')a=F.subarray(i*m,i*m+m);
 else{const w=(ms-g.z[i-1])/(g.z[i]-g.z[i-1]);a=new Float32Array(m);for(let k=0,p=(i-1)*m,q=i*m;k<m;k++)a[k]=F[p+k]*(1-w)+F[q+k]*w}
 const o={a,sued:g.sued,west:g.west,s:g.schritt,ny:g.ny,nx:g.nx};
 if(spei.size>60)spei.delete(spei.keys().next().value);spei.set(k,o);return o}
/* Zwischenwert; nur wo der nächste Modellpunkt Wasser ist */
function probe(o,la,lo){
 if(!o)return NaN;const y=(la-o.sued)/o.s,x=(lo-o.west)/o.s;if(y<0||x<0||y>o.ny-1||x>o.nx-1)return NaN;
 const i=Math.min(y|0,o.ny-2),j=Math.min(x|0,o.nx-2),dy=y-i,dx=x-j,p=i*o.nx+j,a=o.a;
 if(a[(dy<.5?i:i+1)*o.nx+(dx<.5?j:j+1)]!==a[(dy<.5?i:i+1)*o.nx+(dx<.5?j:j+1)])return NaN;
 let s=0,g=0;for(const[q,w]of[[p,(1-dy)*(1-dx)],[p+1,(1-dy)*dx],[p+o.nx,dy*(1-dx)],[p+o.nx+1,dy*dx]])if(a[q]===a[q]){s+=a[q]*w;g+=w}
 return g?s/g:NaN}
const wert=(gr,f,la,lo,t)=>probe(gitter(gr,f,t),la,lo);
function betrag(gr,t){const u=gitter(gr,'u',t),v=gitter(gr,'v',t);if(!u)return null;const k='B'+gr+t.toFixed(2);if(spei.has(k))return spei.get(k);const a=new Float32Array(u.a.length);for(let i=0;i<a.length;i++)a[i]=Math.hypot(u.a[i],v.a[i]);const o={...u,a};spei.set(k,o);return o}
/* Steilheit = signifikante Höhe / Wellenlänge (Tiefwasser, 1,56·T²). Kleine Wellen brechen harmlos: unter 0,5 m flach, „Brecher“ erst um 1 m Höhe. */
const steilheit=(h,p,f=1)=>{const k=h/(1.56*p*p)*f*Math.max(0,Math.min(1,(h-.3)/.2));return Math.min(k,.047+Math.max(0,h-.8)*.04)};
/* Wirkung des Stroms auf Höhe und Länge (lineare Theorie, Tiefwasser): U = Strom in Laufrichtung der Wellen. Über 1 = steiler */
function stromF(p,a,b,u,v){const n=Math.hypot(a,b);if(!(n>0)||u!==u||!(p>0))return 1;const m=(u*a+v*b)/n/(1.56*p*1.943844),q=1+4*m;if(q<=0)return 2.5;const k=.5*(1+Math.sqrt(q)),e=k*(k+2*m);return e<=0?2.5:Math.max(.5,Math.min(2.5,1/Math.sqrt(e)/(k*k)))}
const stromBis=()=>D.g.strom.z.at(-1);
function steil(t){const key='S'+t.toFixed(2);if(spei.has(key))return spei.get(key);const h=gitter('welle','hoehe',t),p=gitter('welle','periode',t);if(!h)return null;const a=gitter('welle','u',t),b=gitter('welle','v',t),u=gitter('strom','u',t),v=gitter('strom','v',t),A=new Float32Array(h.a.length),W=new Float32Array(h.a.length);
 for(let i=0;i<A.length;i++){if(h.a[i]!==h.a[i]){A[i]=W[i]=NaN;continue}const la=h.sued+(i/h.nx|0)*h.s,lo=h.west+i%h.nx*h.s,f=u?stromF(p.a[i],a.a[i],b.a[i],probe(u,la,lo),probe(v,la,lo)):1;W[i]=h.a[i]<.5?1:f;A[i]=steilheit(h.a[i],p.a[i],f)}
 const o={...h,a:A,w:{...h,a:W}};spei.set(key,o);return o}
/* Wind gegen oder quer zur See: ab 12 kn. Verglichen wird mit der Dünung (ab 0,5 m und einem Drittel der Gesamthöhe) und mit der ganzen Welle; es zählt der größere Winkel. Nur ein Hinweis, geht nicht in die Steilheit ein. */
function gegen(la,lo,t){const q=(g,f)=>wert(g,f,la,lo,t),u=q('wind','u'),v=q('wind','v'),w=Math.hypot(u,v),h=q('welle','hoehe');if(!(w>=12)||!(h>=.5))return null;let o=null;
 for(const[g,H]of[['duenung',q('duenung','hoehe')],['welle',h]]){if(!(H>=.5)||H<h/3)continue;const a=q(g,'u'),b=q(g,'v'),n=Math.hypot(a,b);if(!(n>0))continue;const k=Math.acos(Math.max(-1,Math.min(1,(a*u+b*v)/n/w)))*180/PI;if(!o||k>o.k+5)o={k,g,a:a/n,b:b/n,u:u/w,v:v/w}}return o}
const feld=(e,t)=>e==='wind'?betrag('wind',t):e==='boeen'?gitter('wind','boeen',t):e==='strom'?betrag('strom',t):e==='steil'?steil(t):e==='wasser'?gitter('temperatur','wasser',t):gitter(e,'hoehe',t);

/* ---------- Karte ---------- */
const K=$('karte'),cF=$('cF'),cP=$('cP'),cL=$('cL'),cG=$('cG'),xG=cG.getContext('2d'),xF=cF.getContext('2d'),xP=cP.getContext('2d'),xL=cL.getContext('2d');
let W=0,Ho=0,dpr=1,A={la:28,lo:-16,z:80};/* z: Pixel je Längengrad */
const merc=la=>Math.log(Math.tan(PI/4+la*PI/360))*180/PI,inv=y=>(2*Math.atan(Math.exp(y*PI/180))-PI/2)*180/PI;
const X=lo=>W/2+(lo-A.lo)*A.z,Y=la=>Ho/2-(merc(la)-merc(A.la))*A.z,LO=x=>A.lo+(x-W/2)/A.z,LA=y=>inv(merc(A.la)-(y-Ho/2)/A.z);
function halte(){const g=D.g.wind,o=g.west+(g.nx-1)*g.schritt,n=g.sued+(g.ny-1)*g.schritt;A.z=Math.max(Math.min(W/(o-g.west),Ho/(merc(n)-merc(g.sued))),Math.min(A.z,1400));
 const hw=W/2/A.z,hh=Ho/2/A.z,mi=(a,b,h,v)=>b-a<=2*h?(a+b)/2:Math.max(a+h,Math.min(b-h,v));A.lo=mi(g.west,o,hw,A.lo);A.la=inv(mi(merc(g.sued),merc(n),hh,merc(A.la)))}
function skala(){const n=EB.find(e=>e.id===S.ebene).sk,q=SK[n],s=stufen(n),L=lut(n),N=s.length-1,st=[];for(let i=0;i<=48;i++){const k=Math.round(i/48*(NL-1))*3;st.push(`rgb(${L[k]},${L[k+1]},${L[k+2]}) ${(i/48*100).toFixed(1)}%`)}
 $('skala').style.background=`linear-gradient(90deg,${st})`;
 const z=q.t?q.t.map((t,i)=>{const b=[0,...q.g,.065];return[pos(s,(b[i]+b[i+1])/2),t]}):s.slice(0,-1).map(([v],i)=>[i/N,i?komma(v,v%1?1:0):q.e]);
 $('skala').innerHTML=z.map(([p,t],i)=>{const k=Math.round(p*(NL-1))*3;return`<span style="left:${i||q.t?p*100+'%':'14px'};color:${textAuf([L[k],L[k+1],L[k+2]])}">${t}</span>`}).join('')+'<i id="zeiger"></i>'}
function malFeld(){
 const q=2,w=Math.ceil(W/q),h=Math.ceil(Ho/q);if(cF.width!==w||cF.height!==h){cF.width=w;cF.height=h}
 const o=feld(S.ebene,S.t),im=xF.createImageData(w,h),d=im.data;let m='';
 if(o){const{a,nx,ny}=o,n=EB.find(e=>e.id===S.ebene).sk,s0=stufen(n),L=lut(n),fx=new Float32Array(w);for(let x=0;x<w;x++)fx[x]=(LO(x*q+1)-o.west)/o.s;
  for(let y=0;y<h;y++){const py=(LA(y*q+1)-o.sued)/o.s;if(py<-.0||py>ny-1)continue;const i=Math.min(py|0,ny-2),dy=py-i,r=i*nx;
   for(let x=0;x<w;x++){const px=fx[x];if(px<0||px>nx-1)continue;const j=Math.min(px|0,nx-2),dx=px-j,p=r+j;
    const A0=a[p],B0=a[p+1],C0=a[p+nx],D0=a[p+nx+1];let v=A0*(1-dy)*(1-dx)+B0*(1-dy)*dx+C0*dy*(1-dx)+D0*dy*dx;
    let al=255;if(v!==v){let s=0,k=0;const wA=(1-dy)*(1-dx),wB=(1-dy)*dx,wC=dy*(1-dx),wD=dy*dx;if(A0===A0){s+=A0*wA;k+=wA}if(B0===B0){s+=B0*wB;k+=wB}if(C0===C0){s+=C0*wC;k+=wC}if(D0===D0){s+=D0*wD;k+=wD}if(k<.04)continue;v=s/k;al=Math.min(255,k*430)}
    const c=(pos(s0,v)*(NL-1)+.5|0)*3,k=(y*w+x)*4;d[k]=L[c];d[k+1]=L[c+1];d[k+2]=L[c+2];d[k+3]=al}}}
 else{const gr=S.ebene==='wasser'?'temperatur':S.ebene,z=D.g[gr]?.z.at(-1);m=`Keine ${S.ebene==='strom'?'Strömungsdaten':'Daten'} für diesen Zeitpunkt${z?`. Sie reichen bis ${tag(z)}, ${uhr(z)}.`:'.'}`}
 xF.putImageData(im,0,0);if($('meldung').textContent!==m)$('meldung').textContent=m}
const C=n=>getComputedStyle(document.documentElement).getPropertyValue('--'+n).trim();
let F={};const fz=()=>{for(const n of['papier','tinte','leise','linie','see','land','ufer','saum','halo','magenta','flaeche','gut'])F[n]=C(n)};
function pfeil(c,x,y,u,v,l){const s=Math.hypot(u,v);if(!s)return;const a=Math.atan2(-v,u);c.save();c.translate(x,y);c.rotate(a);c.beginPath();c.moveTo(-l/2,0);c.lineTo(l/2,0);c.moveTo(l/2-6,-4.5);c.lineTo(l/2,0);c.lineTo(l/2-6,4.5);c.stroke();c.restore()}
function malOben(){
 const c=xL;c.setTransform(dpr,0,0,dpr,0,0);c.clearRect(0,0,W,Ho);const g=D.g.wind;
 /* Gradnetz */
 c.strokeStyle=F.tinte;c.globalAlpha=.16;c.lineWidth=1;c.beginPath();const sz=A.z>220?.5:1;
 for(let o=Math.ceil(LO(0)/sz)*sz;o<LO(W);o+=sz){c.moveTo(X(o),0);c.lineTo(X(o),Ho)}for(let l=Math.ceil(LA(Ho)/sz)*sz;l<LA(0);l+=sz){c.moveTo(0,Y(l));c.lineTo(W,Y(l))}c.stroke();c.globalAlpha=1;
 if(S.iso)isobaren(c);
 if(S.gitter){const e=EB.find(e=>e.id===S.ebene),G=D.g[{wind:'wind',boeen:'wind',steil:'welle',wasser:'temperatur'}[e.id]||e.id];const wahr=e.id==='strom'?1:1;c.fillStyle=F.tinte;c.globalAlpha=.7;
  for(let i=0;i<G.ny;i++){const y=Y(G.sued+i*G.schritt);if(y<0||y>Ho)continue;for(let j=0;j<G.nx;j++){const x=X(G.west+j*G.schritt);if(x>0&&x<W)c.fillRect(x-.8,y-.8,1.7*wahr,1.7)}}c.globalAlpha=1}
 const eb=EB.find(e=>e.id===S.ebene),mitPf=eb.pf&&!S.linien;
 if(mitPf){const u=gitter(eb.pf,'u',S.t),v=gitter(eb.pf,'v',S.t),wt=feld(S.ebene,S.t),st=58;if(u){c.lineWidth=1.8;c.font='600 13px "Barlow Semi Condensed",sans-serif';c.textAlign='center';
  const o0=((A.lo*A.z)%st+st)%st,l0=((merc(A.la)*A.z)%st+st)%st;
  for(let y=Ho/2%st+l0-st;y<Ho+st;y+=st)for(let x=W/2%st-o0;x<W+st;x+=st){const la=LA(y),lo=LO(x),a=probe(u,la,lo),b=probe(v,la,lo),w=probe(wt,la,lo);if(a!==a||w!==w)continue;
   c.strokeStyle=c.fillStyle=textAuf(ton(eb.sk,w));pfeil(c,x,y-5,a,b,22);if(S.ebene!=='steil')c.fillText(komma(w,['welle','duenung','strom'].includes(S.ebene)?1:0),x,y+16)}}}
 if(S.ebene==='steil'){let zs=0,zw=0;const o=steil(S.t);if(o){/* nach dem Seekartenzeichen für Stromkabbelung: versetzte Reihen kleiner Wellen, kräftiger bei stärkerer Wirkung */
  c.lineCap='round';c.lineJoin='round';const dx=27,dy=13,ox=((A.lo*A.z)%dx+dx)%dx,oy=((merc(A.la)*A.z)%(2*dy)+2*dy)%(2*dy);
  for(let n=0,y=Ho/2%(2*dy)+oy-4*dy;y<Ho+dy;y+=dy,n++)for(let x=W/2%dx-ox-dx+(n%2)*dx/2;x<W+dx;x+=dx){const la=LA(y),lo=LO(x),f=probe(o.w,la,lo);if(!(f>1.08))continue;zs=1;const k=Math.min(1,(f-1.08)/.22);
   c.globalAlpha=.25+.7*k;c.lineWidth=1.2+.8*k;c.strokeStyle=textAuf(ton('steil',probe(o,la,lo)));const e=6+1.5*k,h=3+2*k;c.beginPath();c.moveTo(x-e*1.5,y+h/2);for(const m of[-1,0,1]){const z=x+m*e;c.quadraticCurveTo(z-e*.05,y+h/2,z+e*.12,y-h/2);c.quadraticCurveTo(z+e*.12,y+h/2,z+e*.5,y+h/2)}c.stroke()}c.globalAlpha=1;c.lineCap='butt'}
  /* Wind gegen See: gerader Pfeil = Wind, gewellter = See, beide in ihrer wahren Richtung aufeinander zu */
  c.lineCap='round';c.lineJoin='round';const g=46,px=((A.lo*A.z)%g+g)%g,py=((merc(A.la)*A.z)%g+g)%g;
  const arm=(x,y,u,v,well)=>{c.save();c.translate(x,y);c.rotate(Math.atan2(-v,u));c.beginPath();if(well){c.moveTo(-19,0);c.bezierCurveTo(-17,-4.5,-14.5,-4.5,-13,0);c.bezierCurveTo(-11.5,4.5,-9,4.5,-7,0);c.lineTo(-2.5,0)}else{c.moveTo(-19,0);c.lineTo(-2.5,0)}c.moveTo(-6.5,-3.6);c.lineTo(-2.5,0);c.lineTo(-6.5,3.6);c.stroke();c.restore()};
  for(let y=Ho/2%g+py-g;y<Ho+g;y+=g)for(let x=W/2%g-px;x<W+g;x+=g){const la=LA(y),lo=LO(x),q=gegen(la,lo,S.t);if(!q||q.k<90)continue;zw=1;for(const[b,f]of[[4.5,F.halo],[1.7,F.tinte]]){c.lineWidth=b;c.strokeStyle=f;arm(x,y,q.u,q.v,0);arm(x,y,q.a,q.b,1)}}c.lineCap='butt';
  $('linien').textContent=[D.t0+S.t*H>stromBis()?'Stromdaten fehlen':(S.linien?'Linien':'Pfeile')+': Strom',zs&&'Wellen: Strom gegen See',zw&&'Pfeilpaar: Wind gegen See'].filter(Boolean).join(', ')}
 if(duesenAn())malDuesen(c);
}
/* Land, Namen und gewählter Punkt ändern sich nur beim Bewegen der Karte und haben deshalb eine eigene Ebene */
function malLand(){const c=xG,g=D.g.wind;c.setTransform(dpr,0,0,dpr,0,0);c.clearRect(0,0,W,Ho);
 const fein=A.z>150,x0=LO(0)-.05,x1=LO(W)+.05,y0=-merc(LA(0))-.05,y1=-merc(LA(Ho))+.05,L=(fein?D.fein:D.grob).filter(({b})=>b[1]>x0&&b[0]<x1&&b[3]>y0&&b[2]<y1);
 c.save();c.translate(W/2-A.lo*A.z,Ho/2+merc(A.la)*A.z);c.scale(A.z,A.z);c.lineJoin='round';
 c.strokeStyle=F.saum;c.lineWidth=7/A.z;for(const l of L)c.stroke(l.p);c.fillStyle=F.land;for(const l of L)c.fill(l.p,'nonzero');c.strokeStyle=F.ufer;c.lineWidth=(fein?1:.8)/A.z;for(const l of L)c.stroke(l.p);c.restore();
 /* Rand des Reviers */
 c.strokeStyle=F.magenta;c.lineWidth=1;c.setLineDash([8,5]);const xx=X(g.west),yy=Y(g.sued+(g.ny-1)*.1);c.strokeRect(xx,yy,X(g.west+(g.nx-1)*.1)-xx,Y(g.sued)-yy);c.setLineDash([]);
 /* Namen nach Rang; was sich überdecken würde, entfällt. Häfen mit Punkt, Inseln und Landschaften ohne. */
 c.lineJoin='round';c.textBaseline='middle';const belegt=[[X(S.p[1])-14,Y(S.p[0])-14,X(S.p[1])+14,Y(S.p[0])+14]],frei=b=>b[0]>2&&b[2]<W-2&&b[1]>2&&b[3]<Ho-2&&!belegt.some(q=>b[0]<q[2]&&b[2]>q[0]&&b[1]<q[3]&&b[3]>q[1]);
 for(const[n,la,lo,ab,insel]of REV[S.revier].orte){if(ab>A.z)continue;const x=X(lo),y=Y(la);if(x<(insel?6:-20)||x>W+(insel?-6:20)||y<-20||y>Ho+20)continue;c.font=(insel?'italic 600 15px':ab?'500 13.5px':'600 14px')+' "Barlow Semi Condensed",sans-serif';const w=c.measureText(n).width;
  const lagen=insel?[0,15,-15,28].map(d=>[Math.max(5,Math.min(W-w-5,x-w/2)),y+d]):[[x+7,y],[x-7-w,y],[x-w/2,y-13],[x-w/2,y+13]];const p=lagen.find(([a,b])=>frei([a-3,b-8,a+w+3,b+8]));if(!p&&(insel||ab))continue;
  if(!insel){c.beginPath();c.arc(x,y,3.1,0,7);c.fillStyle=F.tinte;c.fill();c.strokeStyle=F.papier;c.lineWidth=1.3;c.stroke();belegt.push([x-4,y-4,x+4,y+4])}
  if(!p)continue;belegt.push([p[0]-3,p[1]-8,p[0]+w+3,p[1]+8]);c.textAlign='left';c.strokeStyle=F.halo;c.lineWidth=3.4;c.strokeText(n,...p);c.fillStyle=insel?F.leise:F.tinte;c.fillText(n,...p)}
 c.textBaseline='alphabetic';
 /* Gewählter Punkt, wie eine Seekarten-Position */
 const[pl,po]=S.p,x=X(po),y=Y(pl);for(const[w,f]of[[5,F.papier],[2.4,F.magenta]]){c.strokeStyle=f;c.lineWidth=w;c.beginPath();c.arc(x,y,9,0,7);c.moveTo(x-16,y);c.lineTo(x-4,y);c.moveTo(x+4,y);c.lineTo(x+16,y);c.moveTo(x,y-16);c.lineTo(x,y-4);c.moveTo(x,y+4);c.lineTo(x,y+16);c.stroke()}
}
/* ---------- Düsen ---------- */
/* Umriss aus der Mittellinie, in gleichen Maßstab für Breite und Länge gebracht */
function umriss(z){if(z.u)return z.u;const k=Math.cos(28.2*PI/180),L=[],Q=[],a=z.a,P=[];
 for(let i=0;i<a.length-1;i++)for(let t=0;t<1;t+=.125){const p0=a[Math.max(0,i-1)],p1=a[i],p2=a[i+1],p3=a[Math.min(a.length-1,i+2)];P.push(p1.map((_,n)=>.5*(2*p1[n]+(p2[n]-p0[n])*t+(2*p0[n]-5*p1[n]+4*p2[n]-p3[n])*t*t+(3*p1[n]-p0[n]-3*p2[n]+p3[n])*t**3)))}P.push(a.at(-1));
 P.forEach((p,i)=>{const v=P[Math.max(0,i-1)],n=P[Math.min(P.length-1,i+1)],dy=n[0]-v[0],dx=(n[1]-v[1])*k,l=Math.hypot(dx,dy);L.push([p[0]+dx/l*p[2],p[1]-dy/l*p[2]/k]);Q.unshift([p[0]-dx/l*p[2],p[1]+dy/l*p[2]/k])});
 z.mitte=P;return z.u=[...L,...Q]}
/* Die Düsen gelten für Passat: Wind nördlich der Inseln aus N bis O, ab 10 kn */
function passat(){const u=wert('wind','u',29.95,-16.5,S.t),v=wert('wind','v',29.95,-16.5,S.t),g=(grad(u,v)+180)%360;return Math.hypot(u,v)>=10&&(g>=345||g<=80)}
const duesenAn=()=>S.duese&&REV[S.revier].duesen.length&&['wind','boeen'].includes(S.ebene)&&passat();
function duese(la,lo){if(!REV[S.revier].duesen.length||!passat())return null;return REV[S.revier].duesen.find(z=>{const p=umriss(z);let d=false;for(let i=0,j=p.length-1;i<p.length;j=i++)if(p[i][0]>la!==p[j][0]>la&&lo<(p[j][1]-p[i][1])*(la-p[i][0])/(p[j][0]-p[i][0])+p[i][1])d=!d;return d})}
function malDuesen(c){for(const z of REV[S.revier].duesen){const p=umriss(z),F2=new Path2D();p.forEach(([l,o],i)=>i?F2.lineTo(X(o),Y(l)):F2.moveTo(X(o),Y(l)));F2.closePath();
  c.save();c.clip(F2);c.strokeStyle=F.magenta;c.lineWidth=1;c.globalAlpha=.55;const xs=p.map(q=>X(q[1])),ys=p.map(q=>Y(q[0])),x0=Math.min(...xs),x1=Math.max(...xs),y0=Math.min(...ys),y1=Math.max(...ys),h=y1-y0;c.beginPath();for(let x=x0-h;x<x1;x+=7){c.moveTo(x,y0);c.lineTo(x+h,y1)}c.stroke();c.restore();
  c.strokeStyle=F.magenta;c.lineWidth=1.8;c.setLineDash(z.m?[]:[5,4]);c.stroke(F2);c.setLineDash([])}}
function isobaren(c){const o=gitter('wind','druck',S.t),g=o.a,m={};let lo=1e9,hi=-1e9;for(const v of g){lo=Math.min(lo,v);hi=Math.max(hi,v)}
 c.strokeStyle=F.tinte;c.fillStyle=F.tinte;c.lineWidth=1.4;c.font='700 13px "Barlow Semi Condensed",sans-serif';c.textAlign='center';
 for(let p=Math.ceil(lo/2)*2;p<=hi;p+=2){c.beginPath();const pts=[];for(let i=0;i<o.ny-1;i++)for(let j=0;j<o.nx-1;j++){const q=i*o.nx+j,e=[[q,q+1,0,0,0,1],[q+1,q+o.nx+1,0,1,1,1],[q+o.nx,q+o.nx+1,1,0,1,1],[q,q+o.nx,0,0,1,0]],k=[];for(const[a,b,i1,j1,i2,j2]of e)if(g[a]>p!==g[b]>p){const f=(p-g[a])/(g[b]-g[a]);k.push([X(o.west+(j+j1+(j2-j1)*f)*o.s),Y(o.sued+(i+i1+(i2-i1)*f)*o.s)])}
   for(let n=0;n+1<k.length;n+=2){c.moveTo(...k[n]);c.lineTo(...k[n+1]);pts.push(k[n])}}c.stroke();
  const s=pts.filter(q=>q[0]>70&&q[0]<W-30&&q[1]>30&&q[1]<Ho-30);if(s.length>12){const q=s[s.length*((p/2%3+3)%3+1)/4.5|0];c.strokeStyle=F.papier;c.lineWidth=5;c.strokeText(1000+p,q[0],q[1]+4);c.fillText(1000+p,q[0],q[1]+4);c.strokeStyle=F.tinte;c.lineWidth=1.4}}}

/* ---------- Bewegte Linien ---------- */
let P=[];
function strich(){const pf=EB.find(e=>e.id===S.ebene).pf;return S.linien&&(pf==='wind'||pf==='strom')?pf:null}
function linienSchritt(){const pf=strich(),c=xP;if(!pf)return;const u=gitter(pf,'u',S.t),v=gitter(pf,'v',S.t);if(!u){c.clearRect(0,0,W,Ho);return}
 const n=Math.min(1100,W*Ho/260|0);while(P.length<n)P.push({a:0});P.length=n;
 c.setTransform(dpr,0,0,dpr,0,0);c.globalCompositeOperation='destination-in';c.fillStyle='rgba(0,0,0,.93)';c.fillRect(0,0,W,Ho);c.globalCompositeOperation='source-over';
 c.strokeStyle=S.modus==='tag'?'rgba(19,36,46,.62)':S.modus==='nacht'?'rgba(255,120,100,.6)':'rgba(240,248,250,.7)';c.lineWidth=1.25;c.beginPath();const k=pf==='wind'?.055:.85;
 for(const p of P){if(p.a--<=0){p.x=Math.random()*W;p.y=Math.random()*Ho;p.a=30+Math.random()*70}
  const la=LA(p.y),lo=LO(p.x),a=probe(u,la,lo),b=probe(v,la,lo);if(a!==a){p.a=0;continue}const x=p.x+a*k,y=p.y-b*k;c.moveTo(p.x,p.y);c.lineTo(x,y);p.x=x;p.y=y;if(x<0||y<0||x>W||y>Ho)p.a=0}
 c.stroke()}
/* Wellen sind kein fließendes Wasser: statt Bahnen ziehen kurze Kämme quer zur Laufrichtung. Breite nach Höhe, Tempo nach Periode. */
let Q=[];
const kamm=()=>{const pf=EB.find(e=>e.id===S.ebene).pf;return S.linien&&(pf==='welle'||pf==='duenung')?pf:null};
function kaemme(ms){const pf=kamm(),c=xP;if(!pf)return;c.setTransform(dpr,0,0,dpr,0,0);c.clearRect(0,0,W,Ho);const u=gitter(pf,'u',S.t),v=gitter(pf,'v',S.t),h=gitter(pf,'hoehe',S.t),T=gitter(pf,'periode',S.t);if(!u)return;
 const n=Math.min(240,W*Ho/1500|0);while(Q.length<n)Q.push({a:9,l:1});Q.length=n;c.lineCap='round';
 const L=lut('welle'),s0=stufen('welle');
 for(const q of Q){q.a+=ms/1000;if(q.a>=q.l){q.x=Math.random()*W;q.y=Math.random()*Ho;q.l=2.2+Math.random()*2.4;q.a=q.neu?0:Math.random()*q.l;q.neu=1}
  const la=LA(q.y),lo=LO(q.x),a=probe(u,la,lo),b=probe(v,la,lo),H0=probe(h,la,lo),n0=Math.hypot(a,b);if(!(H0>.08)||!n0){q.a=q.l;continue}
  const dx=a/n0,dy=-b/n0,p=probe(T,la,lo),t=(5+1.5*p)*ms/1000;q.x+=dx*t;q.y+=dy*t;if(q.x<-20||q.y<-20||q.x>W+20||q.y>Ho+20){q.a=q.l;continue}
  const e=4.5+Math.min(8,H0*2.3),w=q.a/q.l,k=Math.min(1,w*5,(1-w)*3),i=Math.round(pos(s0,H0)*(NL-1))*3,hell=S.modus!=='tag'||(.3*L[i]+.59*L[i+1]+.11*L[i+2])<165;
  c.strokeStyle=S.modus==='nacht'?'#ff9a88':hell?'#fff':'#2b6f86';
  for(const[z,o,b0]of[[0,hell?.8:.6,1.5]]){c.globalAlpha=k*o;c.lineWidth=b0;const x=q.x+dx*z,y=q.y+dy*z,m=z?.72:1;c.beginPath();c.moveTo(x-dy*e*m-dx*e*.3,y+dx*e*m-dy*e*.3);c.quadraticCurveTo(x+dx*e*.38,y+dy*e*.38,x+dy*e*m-dx*e*.3,y-dx*e*m-dy*e*.3);c.stroke()}}
 c.globalAlpha=1;c.lineCap='butt'}
const leer=()=>{xP.setTransform(1,0,0,1,0,0);xP.clearRect(0,0,cP.width,cP.height)};

/* ---------- Zeit ---------- */
const fmt={};const dt=(o,ms)=>{const k=S.revier+S.utc+JSON.stringify(o);return(fmt[k]??=new Intl.DateTimeFormat('de-DE',{timeZone:S.utc?'UTC':REV[S.revier].tz,...o})).format(ms)};
const tag=ms=>dt({weekday:'short'},ms).replace('.','')+' '+dt({day:'numeric',month:'numeric'},ms),uhr=ms=>dt({hour:'2-digit',minute:'2-digit'},ms),std=ms=>+dt({hour:'2-digit',hourCycle:'h23'},ms).slice(0,2);
function nacht(ms,la,lo){const d=ms/864e5+10957.5-21915+.0,n=ms/864e5-10957.5,L=(280.46+.9856474*n)*PI/180,g=(357.528+.9856003*n)*PI/180,l=L+(1.915*Math.sin(g)+.02*Math.sin(2*g))*PI/180,e=23.439*PI/180,de=Math.asin(Math.sin(e)*Math.sin(l)),ra=Math.atan2(Math.cos(e)*Math.sin(l),Math.cos(l)),st=(280.46062+360.98564737*n+lo)*PI/180-ra;return Math.asin(Math.sin(la*PI/180)*Math.sin(de)+Math.cos(la*PI/180)*Math.cos(de)*Math.cos(st))<-.0145}
let B=null;
function reihe(){const[la,lo]=S.p,r=[];for(let t=0;t<=D.n;t++){const ms=D.t0+t*H,u=wert('wind','u',la,lo,t),v=wert('wind','v',la,lo,t);r.push({ms,w:Math.hypot(u,v),u,v,b:wert('wind','boeen',la,lo,t),h:wert('welle','hoehe',la,lo,t),n:nacht(ms,la,lo),s:std(ms)})}
 B=r;fenster()}
let FE=[];
function fenster(){FE=[];let a=-1;for(let t=0;t<=D.n+1;t++){const q=B[t],ok=q&&q.w<=S.gw&&q.b<=S.gb&&q.h<=S.gh;if(ok&&a<0)a=t;if(!ok&&a>=0){if(t-1-a>=3)FE.push([a,t-1]);a=-1}}}
const cB=$('cB'),xB=cB.getContext('2d'),PX=13;
function malBand(){
 const w=cB.clientWidth,h=cB.clientHeight,c=xB;if(cB.width!==w*dpr|0||cB.height!==(h*dpr|0)){cB.width=w*dpr;cB.height=h*dpr}
 c.setTransform(dpr,0,0,dpr,0,0);c.fillStyle=F.papier;c.fillRect(0,0,w,h);
 const m=w/2,x=t=>m+(t-S.t)*PX,a=Math.max(0,Math.floor(S.t-m/PX)-1),b=Math.min(D.n,Math.ceil(S.t+m/PX)+1);
 const oben=36,wl=Math.round(h*.7),un=h-4,sw=(wl-oben)/Math.max(35,...B.map(q=>q.b||0)),sh=(un-wl-3)/Math.max(2,...B.map(q=>q.h||0)),kl=v=>ton('wind',v),kw=v=>ton('welle',v);
 c.fillStyle=F.flaeche;for(let t=a;t<=b;t++)if(B[t].n)c.fillRect(x(t)-PX/2,20,PX+.6,h-20);
 for(let t=a;t<=b;t++){const q=B[t];c.globalAlpha=t>168?.45:1;c.fillStyle=css(kl(q.w));c.fillRect(x(t)-PX/2,wl-q.w*sw,PX+.6,q.w*sw);if(q.h===q.h){c.fillStyle=css(kw(q.h));c.fillRect(x(t)-PX/2,wl+2,PX+.6,q.h*sh)}}
 c.globalAlpha=1;
 /* Umriss Mittelwind und Böenlinie */
 for(const[key,lw,dash]of[['w',1,[]],['b',2,[]]]){c.beginPath();c.lineWidth=lw;c.strokeStyle=F.tinte;c.setLineDash(dash);for(let t=a;t<=b;t++){const y=wl-B[t][key]*sw;t===a?c.moveTo(x(t)-PX/2,y):c.lineTo(x(t)-PX/2,y);c.lineTo(x(t)+PX/2,y)}c.stroke()}c.setLineDash([]);
 c.fillStyle=F.tinte;c.fillRect(Math.max(0,x(0)-PX/2),wl,Math.min(w,x(D.n)+PX/2)-Math.max(0,x(0)-PX/2),2);
 c.textAlign='center';
 for(let t=a;t<=b;t++){const q=B[t];
  if(q.s===0){c.fillStyle=F.tinte;c.fillRect(x(t)-PX/2-.5,0,1.4,h)}
  if(q.s%6===3||q.s%6===0&&false){c.strokeStyle=c.fillStyle=textAuf(kl(q.w));if(q.w*sw>32){c.font='700 14px "Barlow Semi Condensed",sans-serif';c.lineWidth=1.8;c.fillText(Math.round(q.w),x(t),wl-5);pfeil(c,x(t),wl-25,q.u,q.v,15)}else{c.strokeStyle=c.fillStyle=F.tinte;c.lineWidth=1.8;c.font='700 14px "Barlow Semi Condensed",sans-serif';const y=wl-q.b*sw-6;c.fillText(Math.round(q.w),x(t),Math.max(y,oben+20))}
   if(q.h===q.h){c.font='600 13px "Barlow Semi Condensed",sans-serif';c.lineWidth=3.5;c.strokeStyle=F.papier;const y=q.h*sh>18?wl+16:Math.min(un,wl+q.h*sh+14);if(q.h*sh<=18)c.strokeText(komma(q.h,1),x(t),y);c.fillStyle=q.h*sh>18?textAuf(kw(q.h)):F.tinte;c.fillText(komma(q.h,1),x(t),y)}}
  if(q.s===12||q.s===6||q.s===18){c.fillStyle=F.leise;c.font='500 13px "Barlow Semi Condensed",sans-serif';if(q.s!==12||true)c.fillText(q.s,x(t),32)}}
 /* Tagesnamen bleiben im Bild */
 c.font='700 14.5px "Barlow Semi Condensed",sans-serif';c.textAlign='left';let t=a;while(t<=b){let e=t;while(e<b&&B[e+1].s!==0)e++;const l=Math.max(6,x(t)-PX/2+6),r=x(e)+PX/2,s=tag(B[t].ms)+(t>=162?'  Trend':'');if(r-l>c.measureText(s).width+4){c.fillStyle=F.tinte;c.fillText(s,l,15)}t=e+1}
 if(S.gAn)for(const[p,q]of FE){const l=x(p)-PX/2,r=x(q)+PX/2;if(r<0||l>w)continue;c.fillStyle=F.gut;c.fillRect(l+1,18.5,r-l-2,4)}
 const jz=(Date.now()-D.t0)/H;if(jz>=0&&jz<=D.n){c.strokeStyle=F.magenta;c.lineWidth=1.4;c.setLineDash([3,3]);c.beginPath();c.moveTo(x(jz),24);c.lineTo(x(jz),h);c.stroke();c.setLineDash([])}
 c.fillStyle=F.magenta;c.fillRect(m-1.2,18,2.4,h-18);c.beginPath();c.moveTo(m-7,17);c.lineTo(m+7,17);c.lineTo(m,27);c.fill()}

/* ---------- Anzeige ---------- */
const kompass=(g,s=26)=>`<svg width="${s}" height="${s}" viewBox="0 0 24 24" style="transform:rotate(${Math.round(g)}deg)" aria-hidden="true"><path d="M12 21V3M6 9l6-6 6 6"/></svg>`;
const grad=(u,v)=>(Math.atan2(u,v)*180/PI+360)%360;
const ort=([la,lo])=>`${komma(Math.abs(la),2)}° ${la>=0?'N':'S'}, ${komma(Math.abs(lo),2)}° ${lo>=0?'O':'W'}`;
function werte(){const[la,lo]=S.p,t=S.t,q=(g,f)=>wert(g,f,la,lo,t),u=q('wind','u'),v=q('wind','v'),a=q('strom','u'),b=q('strom','v');
 return{w:Math.hypot(u,v),wg:grad(u,v),b:q('wind','boeen'),d:q('wind','druck')+1000,h:q('welle','hoehe'),p:q('welle','periode'),hg:grad(q('welle','u'),q('welle','v')),dh:q('duenung','hoehe'),dp:q('duenung','periode'),dg:grad(q('duenung','u'),q('duenung','v')),s:Math.hypot(a,b),sg:grad(a,b),wa:q('temperatur','wasser')}}
function malPunkt(){const q=werte(),ms=D.t0+S.t*H;
 $('punkt').innerHTML=`<span class="wind">${kompass(q.wg)}<span>${Math.round(q.w)}<small> kn</small></span></span><span class="k">${ri(q.wg+180)} ${bft(q.w)} Bft<span>Böen ${Math.round(q.b)}</span></span><span class="k">${q.h===q.h?`${komma(q.h,1)} m, ${Math.round(q.p)} s`:'Keine Seedaten'}<span>${q.s===q.s?`Strom ${komma(q.s,1)} kn`:ms>D.g.strom.z.at(-1)&&q.h===q.h?'Strom: keine Daten':q.h===q.h?'Strom: keine Daten':'an oder zu nah an Land'}</span></span><svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 15l6-6 6 6"/></svg>`;
 $('uhr').innerHTML=`${tag(ms)}, ${uhr(ms)} ${S.t>168?'<small>Trend</small>':''}`;
 const e=EB.find(e=>e.id===S.ebene),zw=e.id==='steil'?probe(steil(S.t),...S.p):{wind:q.w,boeen:q.b,welle:q.h,duenung:q.dh,strom:q.s,wasser:q.wa}[e.id],zg=$('zeiger');if(zg){zg.style.display=zw===zw?'':'none';if(zw===zw)zg.style.left=Math.max(.6,Math.min(99.4,pos(stufen(e.sk),zw)*100))+'%'}
 const l=$('lauf');l.setAttribute('aria-valuenow',Math.round(S.t));l.setAttribute('aria-valuetext',`${tag(ms)} ${uhr(ms)}, Wind ${Math.round(q.w)} Knoten`)}
function zeigPunkt(){const q=werte(),ms=D.t0+S.t*H,[la,lo]=S.p,see=q.h===q.h,k='keine Daten',l=REV[S.revier];$('hPunkt').textContent=ort(S.p);
 const so=steil(S.t),st=probe(so,la,lo),fs=so?probe(so.w,la,lo):1,sn=SK.steil.g.filter(g=>st>=g).length;
 const ge=gegen(la,lo,S.t),gn=ge&&(ge.g==='welle'?'See':'Dünung'),gz=ge&&ge.k>=60?[ge.k>=120?`Wind gegen ${gn}`:ge.k>=90?`Wind schräg gegen ${gn}`:'Kreuzsee',`${Math.round(ge.k/5)*5}° Winkel`,`Der Wind weht nach ${ri(q.wg)}, die ${gn} läuft nach ${ri(ge.g==='welle'?q.hg:q.dg)}. ${ge.k>=120?'Die See wird unruhig und kurz':'Zwei Seen laufen durcheinander'}. In der Steilheit nicht enthalten.`]:null;
 const z=[['Wind',`aus ${ri(q.wg+180)}, ${Math.round(q.w)} kn (${bft(q.w)} Bft)`],['Böen',`bis ${Math.round(q.b)} kn (${bft(q.b)} Bft)`,'Höchstwert des Zeitraums'],
  ['Welle',see?`${komma(q.h,1)} m aus ${ri(q.hg+180)}, ${Math.round(q.p)} s`:k,see?`Einzelne Wellen bis etwa ${komma(q.h*2,1)} m`:''],['Dünung',q.dh===q.dh?`${komma(q.dh,1)} m aus ${ri(q.dg+180)}, ${Math.round(q.dp)} s`:k],
  ['Steilheit',see?(sn===4?'sehr steil, Brecher möglich':{normal:'normale Windsee',flach:'flach',lang:'lange, flache See',steil:'steil'}[SK.steil.t[sn]]):k,see?(fs>=1.05?`Der Strom setzt nach ${ri(q.sg)}, die Welle läuft nach ${ri(q.hg)}: Das macht sie rund ${Math.round((fs-1)*20)*5} % steiler. `:fs<=.95?`Der Strom läuft mit der Welle und macht sie rund ${Math.round((1-fs)*20)*5} % flacher. `:'')+'Schätzung für tiefes Wasser':''],...(gz?[gz]:[]),['Strom',q.s===q.s?`setzt nach ${ri(q.sg)}, ${komma(q.s,1)} kn`:k],['Wasser',q.wa===q.wa?`${komma(q.wa,1)} °C`:k],['Luftdruck',`${Math.round(q.d)} hPa`]];
 const dz=duese(la,lo);if(dz)z.splice(2,0,['Düse',dz.n,dz.m?'Das Modell zeigt sie, unterschätzt sie aber oft':'Fehlt im Modell: mit mindestens 10 kn mehr rechnen']);
 $('lPunkt').innerHTML=`<p>${tag(ms)}, ${uhr(ms)} ${S.utc?'UTC':`Ortszeit ${l.tz==='Atlantic/Canary'?'Kanaren':'Deutschland'}`}</p><dl>${z.map(([a,b,c])=>`<dt>${a}</dt><dd>${esc(b)}${c?`<small>${esc(c)}</small>`:''}</dd>`).join('')}</dl><div class="links"><a href="https://bifrost1981.github.io/seewetter/#p${la.toFixed(3)}_${lo.toFixed(3)}" target="_blank" rel="noopener">Seewetter-Bericht für diesen Punkt</a><a href="https://bifrost1981.github.io/eurohelm/?revier=${l.helm}" target="_blank" rel="noopener">Seekarte in EuroHelm</a></div><p>Modelle: Wind, Böen und Welle ECMWF (9 km), Dünung und Wassertemperatur Météo-France (8 km), Strom ${D.g.strom.modell==='meteofrance_currents'?'ersatzweise Météo-France (8 km)':'Copernicus Marine (hier auf rund 5 km zusammengefasst)'}. Der Bericht nutzt das Mittel mehrerer Modelle und kann abweichen. Kleine Inseln und Kaps löst das Modell nicht auf.</p>`;
 $('dPunkt').showModal()}

/* ---------- Ablauf ---------- */
let offen=0;const NEU=(z=15)=>{if(!offen)requestAnimationFrame(()=>{const o=offen;offen=0;if(!D)return;if(o&1){malFeld();malOben()}if(o&8)malLand();if(o&2)malBand();if(o&4)malPunkt()});offen|=z};
const lf=$('lauf');
const setT=(t,scroll=true)=>{S.t=Math.max(0,Math.min(D.n,t));if(scroll){lf.scrollLeft=S.t*PX}NEU(7)};
lf.addEventListener('scroll',()=>{if(!D)return;if(Math.abs(lf.scrollLeft-S.t*PX)<1.5)return;spiel(false);S.t=Math.max(0,Math.min(D.n,lf.scrollLeft/PX));NEU(7)},{passive:true});
lf.addEventListener('wheel',e=>{if(Math.abs(e.deltaY)>Math.abs(e.deltaX)){e.preventDefault();lf.scrollLeft+=e.deltaY}},{passive:false});
lf.addEventListener('keydown',e=>{const d={ArrowLeft:-1,ArrowRight:1,PageUp:-24,PageDown:24}[e.key];if(d){e.preventDefault();setT(Math.round(S.t)+d)}});
let zieh=null;lf.addEventListener('pointerdown',e=>{if(e.pointerType==='mouse'){zieh=[e.clientX,lf.scrollLeft];lf.setPointerCapture(e.pointerId)}});lf.addEventListener('pointermove',e=>{if(zieh)lf.scrollLeft=zieh[1]-(e.clientX-zieh[0])});lf.addEventListener('pointerup',()=>zieh=null);
let an=false;const spiel=v=>{an=v;$('pPlay').setAttribute('d',v?'M7 4h3.5v16H7zM13.5 4H17v16h-3.5z':'M7 4l13 8-13 8z');$('bPlay').setAttribute('aria-label',v?'Anhalten':'Abspielen')};
$('bPlay').onclick=()=>{if(!an&&S.t>=D.n-1)setT(0);spiel(!an)};
$('bZur').onclick=()=>{spiel(false);setT(Math.ceil(S.t)-1)};$('bVor').onclick=()=>{spiel(false);setT(Math.floor(S.t)+1)};
const jetzt=()=>{const t=(Date.now()-D.t0)/H;return t>=0&&t<=D.n?t:null};
$('bJetzt').onclick=()=>{spiel(false);setT(jetzt()??0)};
let vor=0;(function takt(z){requestAnimationFrame(takt);if(!D||document.hidden)return;const d=Math.min(60,z-vor);vor=z;if(an){const t=S.t+d/1000*5;if(t>=D.n)spiel(false);setT(t)}linienSchritt();kaemme(d)})(0);

/* Karte bewegen */
const Z=new Map();let weg=0;
K.addEventListener('pointerdown',e=>{if(!D)return;K.setPointerCapture(e.pointerId);Z.set(e.pointerId,[e.offsetX,e.offsetY]);if(Z.size===1)weg=0;else weg=99});
const lage=e=>{const r=K.getBoundingClientRect();return[e.clientX-r.left,e.clientY-r.top]};
K.addEventListener('pointermove',e=>{if(!Z.has(e.pointerId))return;const a=Z.get(e.pointerId),b=lage(e);if(Z.size===1){weg+=Math.hypot(b[0]-a[0],b[1]-a[1]);if(weg>6){A.lo-=(b[0]-a[0])/A.z;A.la=inv(merc(A.la)+(b[1]-a[1])/A.z);Z.set(e.pointerId,b);halte();leer();NEU(9)}}
 else{const o=[...Z].find(([i])=>i!==e.pointerId)[1],f=Math.hypot(b[0]-o[0],b[1]-o[1])/Math.max(20,Math.hypot(a[0]-o[0],a[1]-o[1]));zoom(f,(b[0]+o[0])/2,(b[1]+o[1])/2);Z.set(e.pointerId,b)}});
function zoom(f,x,y){const lo=LO(x),m=merc(LA(y));A.z*=f;halte();A.lo=lo-(x-W/2)/A.z;A.la=inv(m+(y-Ho/2)/A.z);halte();leer();NEU(9)}
const los=e=>{if(!Z.has(e.pointerId))return;Z.delete(e.pointerId);if(e.type==='pointerup'&&weg<=6){const[x,y]=lage(e);S.p=[LA(y),LO(x)];const g=D.g.wind;S.p[0]=Math.max(g.sued,Math.min(g.sued+(g.ny-1)*.1,S.p[0]));S.p[1]=Math.max(g.west,Math.min(g.west+(g.nx-1)*.1,S.p[1]));S.punkte[S.revier]=S.p.map(v=>+v.toFixed(4));merke();reihe();NEU()}};
K.addEventListener('pointerup',los);K.addEventListener('pointercancel',los);
K.addEventListener('wheel',e=>{e.preventDefault();if(D)zoom(Math.exp(-e.deltaY*.0015),...lage(e))},{passive:false});

function groesse(){const w=K.clientWidth,h=K.clientHeight;dpr=Math.min(3,devicePixelRatio||1);if(!w)return;W=w;Ho=h;for(const c of[cP,cL,cG]){c.width=w*dpr;c.height=h*dpr}if(D){halte();lf.firstElementChild.style.width=lf.clientWidth+D.n*PX+'px';lf.scrollLeft=S.t*PX;NEU()}}
const ro=new ResizeObserver(groesse);ro.observe(K);
function ebenen(){$('ebenen').innerHTML=EB.map(e=>`<button data-e="${e.id}" aria-pressed="${e.id===S.ebene}">${e.n}</button>`).join('')}
$('ebenen').onclick=e=>{const b=e.target.closest('button');if(!b)return;S.ebene=b.dataset.e;for(const x of $('ebenen').children)x.setAttribute('aria-pressed',x===b);b.scrollIntoView({inline:'center',block:'nearest',behavior:'smooth'});merke();skala();linie();leer();NEU()};
const MODELL={ecmwf_ifs:'ECMWF IFS, 9 km',ecmwf_wam:'ECMWF WAM, 9 km',meteofrance_wave:'Météo-France, 8 km',meteofrance_sea_surface_temperature:'Météo-France, 8 km'};
const kopfzeile=()=>{const g=D.g[{boeen:'wind',steil:'welle',wasser:'temperatur'}[S.ebene]||S.ebene],m=MODELL[g.modell]||(g.modell==='meteofrance_currents'?'Météo-France SMOC, 8 km':g.modell.includes('ibi')?'Copernicus IBI, 3 km':g.modell.includes('bal')?'Copernicus Baltic, 2 km':g.modell),z=g.laeufe&&Date.parse(g.laeufe[0].lauf);
 $('stand').textContent=S.ebene==='steil'?'Aus ECMWF WAM und Copernicus':m+(z?`, Lauf ${tag(z)}, ${uhr(z)}`:`, geladen ${tag(D.erzeugt)}, ${uhr(D.erzeugt)}`)};
const linie=()=>{if(D)kopfzeile();if(S.ebene==='steil')return;const p=strich()||kamm();$('linien').textContent={wind:'Linien: Wind',strom:'Linien: Strom',welle:'Wellenkämme',duenung:'Dünungskämme'}[p]||''};
const MO=['tag','daemmer','nacht'];
function modus(){document.documentElement.dataset.modus=S.modus;fz();if(D){skala();leer();NEU()}}
$('bModus').onclick=()=>{S.modus=MO[(MO.indexOf(S.modus)+1)%3];merke();modus()};
$('punkt').onclick=()=>D&&zeigPunkt();$('bMenu').onclick=()=>$('dMenu').showModal();
for(const d of document.querySelectorAll('dialog')){d.querySelector('.zu').onclick=()=>d.close();d.addEventListener('click',e=>{if(e.target===d)d.close()})}
for(const[i,k]of[['gAn','gAn'],['oLinien','linien'],['oIso','iso'],['oDuese','duese'],['oGitter','gitter'],['oUtc','utc'],['oAuto','auto']]){$(i).checked=S[k];$(i).onchange=e=>{S[k]=e.target.checked;merke();linie();leer();if(k==='utc'&&D)reihe();NEU()}}
const GR=[['gw','Wind bis',' kn',1,5,50],['gb','Böen bis',' kn',1,5,60],['gh','Welle bis',' m',.25,.25,6]];
const grenzen=()=>$('grenzen').innerHTML=GR.map(([k,n,e],i)=>`<div class="zeile"><span>${n}</span><div class="wert"><button data-g="${i},-1" aria-label="${n} verringern">−</button><output>${komma(S[k],k==='gh'?2:0)}${e}</output><button data-g="${i},1" aria-label="${n} erhöhen">+</button></div></div>`).join('');
$('grenzen').onclick=e=>{const b=e.target.closest('button');if(!b)return;const g=b.dataset.g,[i,r]=g.split(',').map(Number),[k,,,s,lo,hi]=GR[i];S[k]=Math.max(lo,Math.min(hi,S[k]+r*s));grenzen();$('grenzen').querySelector(`[data-g="${g}"]`).focus();merke();if(D){fenster();NEU(2)}};
/* ---------- Revier öffnen, erneuern, speichern ---------- */
let P0=null,neuK=null,ladend=null,geprueft=0,netzweg=false; /* P0: gezeigtes Paket, neuK: Beschreibung einer neueren Vorhersage */
const alterText=ms=>{const h=Math.max(0,(Date.now()-ms)/H);return h<1?'gerade eben':h<36?`vor ${Math.round(h)} Stunde${Math.round(h)===1?'':'n'}`:`vor ${Math.round(h/24)} Tagen`};
const ueberlagert=(t,b,k)=>{$('lade').style.display='grid';$('ladetext').textContent=t;$('ladebalken').hidden=!b;$('bNochmal').hidden=!k};
function hinweis(t,knopf,tat){const h=$('hinweis');h.hidden=!t;h.innerHTML=t?`<span>${esc(t)}</span>${knopf?`<button>${esc(knopf)}</button>`:''}`:'';if(knopf)h.querySelector('button').onclick=tat}
/* Genau ein Hinweis, der wichtigste zuerst */
function lagebericht(){if(!D)return;const alt=(Date.now()-D.erzeugt)/H,ende=jetzt()===null&&Date.now()>D.t0;
 if(ladend)hinweis(ladend);
 else if(ende)hinweis(`Diese Vorhersage ist abgelaufen, erstellt ${alterText(D.erzeugt)}.`,'Neu laden',()=>erneuere(true));
 else if(neuK)hinweis(`Neue Vorhersage verfügbar, ${MB(TEILE.reduce((s,n)=>s+(P0.k[n].datei===neuK[n].datei?0:neuK[n].gepackt),0))}`,'Laden',()=>erneuere(true));
 else if(alt>=18)hinweis(`Vorhersage erstellt ${alterText(D.erzeugt)}${netzweg?', gerade kein Netz':''}.`,'Neu laden',()=>erneuere(true));
 else hinweis('')}
function zeig(n,frisch){const ms=D&&D.id===n.id&&!frisch?D.t0+S.t*H:null;D=n;spei.clear();const r=REV[n.id];delete SK.wasser.r;LUTS.clear();
 if(frisch){const g=D.g.wind,q=S.punkte[n.id]||r.p;S.p=[Math.max(g.sued,Math.min(g.sued+(g.ny-1)*g.schritt,q[0])),Math.max(g.west,Math.min(g.west+(g.nx-1)*g.schritt,q[1]))];A={la:r.start[0],lo:r.start[1],z:0};groesse();A.z=Math.max(A.z,n.id==='kanaren'?Math.min(W/5.1,Ho/4.3):Ho/7.5);halte()}else groesse();
 $('bJetzt').textContent=jetzt()===null?'Anfang':'Jetzt';lf.setAttribute('aria-valuemax',D.n);skala();linie();reihe();setT(ms===null?jetzt()??0:(ms-D.t0)/H);$('lade').style.display='none';leer();lagebericht()}
async function starte(id){
 spiel(false);S.revier=id;merke();const r=REV[id];$('rname').textContent=r.name;$('stand').textContent='Vorhersage wird geladen …';$('zDuese').style.display=r.duesen.length?'':'none';
 D=null;P0=null;neuK=null;hinweis('');ueberlagert(r.name+' wird geöffnet',false,false);leer();
 const p=await hol(id);if(S.revier!==id)return;
 if(p)try{const n=await entpacke(id,p);if(S.revier!==id)return;P0=p;zeig(n,true)}catch(e){console.error(e)}
 await erneuere(!P0)}
/* Fragt nach einer neuen Vorhersage. Die gezeigte bleibt stehen, bis die neue vollständig geprüft ist. */
let laeuft=null;
function erneuere(laden){if(laeuft)return laeuft;const id=S.revier;return laeuft=(async()=>{
 const zuerst=!P0;
 try{if(zuerst)ueberlagert(REV[id].name+': Verbindung wird aufgebaut',true,false);
  const k=await koepfe(id);netzweg=false;geprueft=Date.now();
  if(S.revier!==id)return;
  if(P0&&(gleich(P0.k,k)||Date.parse(k.wetter.erzeugt)<=Date.parse(P0.k.wetter.erzeugt))){neuK=null;return}
  if(!laden&&!S.auto){neuK=k;return}
  const p=await hole(id,k,P0,(n,g)=>{if(S.revier!==id)return;if(zuerst){$('ladebalken').value=n/g*100;$('ladetext').textContent=`${REV[id].name}: ${komma(n/1e6,1)} von ${MB(g)} geladen`}else{ladend=`Neue Vorhersage wird geladen, ${Math.round(n/g*100)} %`;lagebericht()}});
  const n=await entpacke(id,p);
  await leg(id,p).catch(e=>{console.warn('Speichern nicht möglich',e);speicherweg=true});
  if(S.revier!==id)return;P0=p;neuK=null;zeig(n,zuerst)}
 catch(e){console.warn(e);netzweg=true;if(S.revier===id&&!P0){$('stand').textContent='Keine Vorhersage geladen';ueberlagert(navigator.onLine===false?`Kein Netz, und ${REV[id].name} ist noch nicht gespeichert.`:'Die Vorhersage konnte nicht geladen werden. Prüfe die Verbindung.',false,true)}}
 finally{ladend=null;laeuft=null;if(S.revier===id)lagebericht();else erneuere(!P0)}})()}
let speicherweg=false;
$('bNochmal').onclick=()=>starte(S.revier);
/* Beim Zurückkehren in die App und wenn das Netz wieder da ist */
const wieder=()=>{if(document.hidden)return;if(D){lagebericht();NEU(2)}if(Date.now()-geprueft>15*6e4||netzweg)D?erneuere(false):$('bNochmal').hidden||starte(S.revier)};
document.addEventListener('visibilitychange',wieder);addEventListener('online',wieder);setInterval(wieder,5*6e4);

/* Revierliste mit Speicherverwaltung */
const ladeR={};
async function reviere(){const z=[];for(const id in REV){const p=await hol(id),a=id===S.revier,l=ladeR[id];
  z.push(`<div class="rev"><button class="wahl" data-r="${id}" aria-current="${a}">${esc(REV[id].name)}<small>${l||(p?`Gespeichert, ${MB(umfang(p.k))}, erstellt ${alterText(Date.parse(p.k.wetter.erzeugt))}`:speicherweg?'Speichern ist auf diesem Gerät nicht möglich':'Nicht gespeichert, rund 4 MB')}</small></button>${p?(a?'':`<button class="tat" data-weg="${id}" aria-label="${esc(REV[id].name)} aus dem Speicher löschen">Löschen</button>`):`<button class="tat" data-hol="${id}" ${l?'disabled':''} aria-label="${esc(REV[id].name)} speichern">Speichern</button>`}</div>`)}
 $('reviere').innerHTML=z.join('')}
$('revier').onclick=()=>{reviere();$('dRevier').showModal()};
$('reviere').onclick=async e=>{const b=e.target.closest('button');if(!b)return;const{r,weg:w,hol:h}=b.dataset;
 if(r){$('dRevier').close();if(r!==S.revier)starte(r)}
 else if(w){await weg0(w).catch(()=>{});reviere()}
 else if(h){if(ladeR[h])return;const nur=t=>{ladeR[h]=t;const q=$('reviere').querySelector(`[data-r="${h}"] small`);if(q)q.textContent=t};b.disabled=true;nur('Wird geladen …');navigator.storage?.persist?.().catch(()=>{});
  try{const k=await koepfe(h);await leg(h,await hole(h,k,null,(n,g)=>nur(`${komma(n/1e6,1)} von ${MB(g)} geladen`)));delete ladeR[h];reviere()}
  catch(e){console.warn(e);delete ladeR[h];await reviere();const q=$('reviere').querySelector(`[data-r="${h}"] small`);if(q)q.textContent='Nicht geladen. Prüfe die Verbindung und versuche es noch einmal.'}}};

/* ---------- Anfang ---------- */
/* Adresse #kanaren oder #p28.10_-15.40 öffnet Revier und Punkt */
const adresse=()=>{const h=decodeURIComponent(location.hash.slice(1)),m=h.match(/^p(-?\d+(?:\.\d+)?)_(-?\d+(?:\.\d+)?)$/);if(Object.hasOwn(REV,h)){S.revier=h;return true}
 if(m){const la=+m[1],lo=+m[2],id=Object.keys(REV).find(i=>{const g=REV[i].grenze;return la>=g[0]&&la<=g[1]&&lo>=g[2]&&lo<=g[3]});if(id){S.revier=id;S.punkte[id]=[la,lo];return true}}return false};
REV.kanaren.grenze=[26.5,30.5,-19,-12];REV['w-ostsee'].grenze=[53.5,58,9.5,15.5];
addEventListener('hashchange',()=>adresse()&&starte(S.revier));
if(!Object.hasOwn(REV,S.revier))S.revier='kanaren';if(!EB.some(e=>e.id===S.ebene))S.ebene='wind';if(!MO.includes(S.modus))S.modus='tag';
adresse();S.p=REV[S.revier].p;ebenen();grenzen();modus();document.fonts?.ready.then(()=>NEU());document.fonts?.addEventListener?.('loadingdone',()=>NEU());
if('serviceWorker'in navigator&&location.protocol!=='file:')navigator.serviceWorker.register('sw.js').catch(e=>console.warn('Offline-Betrieb nicht möglich',e));
$('fassung').textContent='Fassung '+FASSUNG;
window.swk={S,wert,setT,get D(){return D},erneuere};
starte(S.revier);

}

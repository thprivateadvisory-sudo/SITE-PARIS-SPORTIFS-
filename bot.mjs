// Robot Flair : tourne sur GitHub, jour et nuit. Aucune dépendance.
import fs from "node:fs";import zlib from "node:zlib";
const src=fs.readFileSync("index.html","utf8"),part=(a,b)=>{const i=src.indexOf(a),j=src.indexOf(b,i);if(i<0||j<0)throw Error("repère absent : "+a);return src.slice(i,j)};
const E=new Function(part("const LG={","/* ---------- PROTECTION")+part("const arr=c","/*</HIP>*/")+";return{LG,BIG,GR,grp,analyseMatch,best,picks,arr,has,feats,soft,dot,kind,rankRace,NF,DEF}")();
const D=process.env.DATA||"data",KEY=(process.env.ODDS_KEY||"").trim(),T0=Date.now(),MAX=+(process.env.MAX_MIN||35)*6e4,DAYS=+(process.env.DAYS||120);fs.mkdirSync(D,{recursive:true});
const rd=(f,d)=>{try{return JSON.parse(fs.readFileSync(D+"/"+f,"utf8"))}catch{return d}},wr=(f,o)=>fs.writeFileSync(D+"/"+f,JSON.stringify(o));
const pdate=t=>new Date(t).toLocaleDateString("fr-FR",{timeZone:"Europe/Paris",day:"2-digit",month:"2-digit",year:"numeric"}).replace(/\D/g,"");
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function j(u,n=2){for(let i=0;;i++)try{const r=await fetch(u,{headers:{"user-agent":"Mozilla/5.0 FlairPerso"},signal:AbortSignal.timeout(25e3)});if(r.status===204||r.status===404)return null;if(!r.ok)throw Error("HTTP "+r.status);j.h=r.headers;return await r.json()}catch(e){if(i>=n)throw Error(e.message);await sleep(1500*(i+1))}}
async function pool(A,n,fn){let i=0;await Promise.all([...Array(n)].map(async()=>{while(i<A.length){const x=A[i++];await fn(x)}}))}
const PMU="https://online.turfinfo.api.pmu.fr/rest/client/1/programme/",pmu=u=>j(PMU+u);
const FR=r=>(r.pays?.code||"FRA")==="FRA";
const slim=p=>Object.fromEntries(["nom","numPmu","age","statut","oeilleres","entraineur","deferre","driver","musique","nombreCourses","nombreVictoires","nombrePlaces","gainsParticipant","handicapPoids","placeCorde","handicapDistance","avisEntraineur","ordreArrivee"].filter(k=>p[k]!==undefined).map(k=>[k,k==="gainsParticipant"?{gainsCarriere:p[k].gainsCarriere,gainsAnneeEnCours:p[k].gainsAnneeEnCours}:p[k]]).concat(["dernierRapportDirect","dernierRapportReference"].filter(k=>p[k]).map(k=>[k,{rapport:p[k].rapport}])));

/* ---------- Archives et entraînement ---------- */
const AF=D+"/archive.json.gz";let A={days:[],R:[]};try{A=JSON.parse(zlib.gunzipSync(fs.readFileSync(AF)))}catch{}
async function archive(){let got=0;const want=[];for(let i=1;i<=DAYS;i++){const d=pdate(Date.now()-i*864e5);if(!A.days.includes(d))want.push(d)}
  for(const d of want){if(Date.now()-T0>MAX)break;let p;try{p=await pmu(d)}catch(e){console.log("jour",d,e.message);if(++got&&!A.R.length&&got>3)throw e;continue}
    const cs=(p?.programme?.reunions||[]).filter(FR).flatMap(r=>(r.courses||[]).map(c=>({R:c.numReunion||r.numOfficiel,C:c.numOrdre,t:c.heureDepart,q:E.has(c,"QUINTE_PLUS")?1:0,discipline:c.discipline,specialite:c.specialite,distance:c.distance})));let err=0;
    await pool(cs,3,async c=>{try{const P=(await pmu(`${d}/R${c.R}/C${c.C}/participants`))?.participants||[],on=P.filter(x=>x.statut==="PARTANT");
      if(on.length>=5&&on.every(x=>x.dernierRapportDirect?.rapport>1)&&on.filter(x=>x.ordreArrivee===1).length===1)A.R.push({...c,P:on.map(slim)})}catch{err++}});
    if(err>cs.length/2){console.log("trop d'erreurs",d);continue}A.days.push(d);got++}
  const lim=Date.now()-400*864e5;A.R=A.R.filter(r=>r.t>lim).sort((a,b)=>a.t-b.t);A.days=[...new Set(A.days)].slice(-420);
  fs.writeFileSync(AF,zlib.gzipSync(JSON.stringify(A)));console.log("archives :",A.days.length,"jours,",A.R.length,"courses");return got}
function prep(){const st={j:{},t:{}},X={P:[],T:[],O:[]};
  for(const r of A.R){const L=E.feats(r.P,r,st);if(!L)continue;const s=L.reduce((t,x)=>t+1/x.od,0);L.forEach(x=>x.pm=1/x.od/s);const y=L.findIndex(x=>x.oa===1);if(y<0)continue;
    X[E.kind(r)].push({x:L.map(h=>[Math.log(h.pm),...h.z]),y,o:L.map(h=>h.od),oa:L.map(h=>h.oa||99)});
    for(const h of L)for(const[k,n]of[["j",h.jock],["t",h.ent]])if(n){const v=st[k][n]||=[0,0];v[0]+=h.oa===1?1:0;v[1]+=h.pm}}
  return{X,st}}
function fit(D,mode,lam){ // mode : "m" cote seule, "x" cote + critères, "f" critères seuls
  const K=E.NF+1,w=Array(K).fill(0),p0=Array(K).fill(0);if(mode!=="f")w[0]=p0[0]=1;const on=[...Array(K).keys()].filter(k=>mode==="m"?k===0:mode==="f"?k>0:true),m=Array(K).fill(0),v=Array(K).fill(0);
  for(let it=1;it<=220;it++){const g=Array(K).fill(0);for(const k of on)g[k]=-(k?lam:5)*(w[k]-p0[k]);
    for(const r of D){const p=E.soft(r.x.map(z=>E.dot(w,z)));for(const k of on){let e=0;for(let i=0;i<p.length;i++)e+=p[i]*r.x[i][k];g[k]+=r.x[r.y][k]-e}}
    for(const k of on){const q=g[k]/D.length;m[k]=.9*m[k]+.1*q;v[k]=.99*v[k]+.01*q*q;w[k]+=.03/(1+it/80)*(m[k]/(1-.9**it))/(Math.sqrt(v[k]/(1-.99**it))+1e-8)}}
  return w}
function ev(D,w){const l=[];let t1=0,t3=0,fv=0,q=0,roi=0,nv=0,rv=0;for(const r of D){const p=E.soft(r.x.map(z=>E.dot(w,z))),o=p.map((_,i)=>i).sort((a,b)=>p[b]-p[a]);l.push(-Math.log(p[r.y]));if(o[0]===r.y){t1++;roi+=r.o[r.y]}if(o.slice(0,3).includes(r.y))t3++;if(r.o[r.y]===Math.min(...r.o))fv++;q+=o.slice(0,5).filter(i=>r.oa[i]<=5).length;p.forEach((x,i)=>{if(x*r.o[i]>1.1&&r.o[i]<=20){nv++;if(i===r.y)rv+=r.o[i]}})}
  const n=D.length;return{l,s:{n,ll:l.reduce((a,b)=>a+b,0)/n,t1:t1/n,t3:t3/n,fv:fv/n,q:q/n,roi:roi/n-1,nv,rv:nv?rv/nv-1:0}}}
function train(){const{X,st}=prep(),ty={};
  for(const k of["P","T","O"]){const D=X[k];if(D.length<150)continue;const a=Math.floor(D.length*.6),b=Math.floor(D.length*.8),tr=D.slice(0,a),va=D.slice(a,b),te=D.slice(b);
    const lam=[20,80,300].map(l=>[ev(va,fit(tr,"x",l)).s.ll,l]).sort((x,y)=>x[0]-y[0])[0][1],fitD=D.slice(0,b),mk=ev(te,fit(fitD,"m",lam)),md=ev(te,fit(fitD,"x",lam));
    const d=mk.l.map((x,i)=>x-md.l[i]),mu=d.reduce((s,x)=>s+x,0)/d.length,sd=Math.sqrt(d.reduce((s,x)=>s+(x-mu)**2,0)/(d.length-1)),t=mu/(sd/Math.sqrt(d.length)),win=t>1.64;
    const W=fit(D,win?"x":"m",lam),f=fit(D,"f",lam),R=x=>x.map(v=>+v.toFixed(4));ty[k]={a:+W[0].toFixed(4),b:R(W.slice(1)),f:R(f.slice(1)),win,t:+t.toFixed(2),lam,test:(win?md:mk).s,mk:mk.s,cand:md.s,n:D.length};
    console.log(k,"n",D.length,"cotes",mk.s.ll.toFixed(4),"critères",md.s.ll.toFixed(4),"t",t.toFixed(2),win?"ADOPTÉ":"rejeté","ROI1",(md.s.roi*100).toFixed(1)+"%","fav",(mk.s.roi*100).toFixed(1)+"%","valeur",md.s.nv,(md.s.rv*100).toFixed(1)+"%","top1",(md.s.t1*100).toFixed(1)+"%")}
  const keep=o=>Object.fromEntries(Object.entries(o).filter(([,v])=>v[1]>=1).map(([n,v])=>[n,[v[0],+v[1].toFixed(2)]]));
  if(Object.keys(ty).length)wr("model.json",{ty,j:keep(st.j),t:keep(st.t),n:A.R.length,days:A.days.length,at:Date.now()})}

/* ---------- Courses du jour ---------- */
async function today(){const M=rd("model.json",null),H=rd("hip.json",{J:[]}),J=H.J,now=Date.now(),d=pdate(now),p=await pmu(d);
  for(const r of(p?.programme?.reunions||[]).filter(FR))for(const c of r.courses||[]){const R=c.numReunion||r.numOfficiel,q=E.has(c,"QUINTE_PLUS"),id=d+R+"-"+c.numOrdre,dt=c.heureDepart-now;if(dt<12e4||dt>42*6e4)continue;
    try{const a=E.rankRace((await pmu(`${d}/R${R}/C${c.numOrdre}/participants`)).participants||[],c,M);if(!a?.odds)continue;const base={d,R,C:c.numOrdre,t:c.heureDepart,lab:c.libelle};
      if(q){const i=J.findIndex(x=>x.id===id),o={id,k:"hip",...base,pick:a.top[0].n+" "+a.top[0].nom,n:a.top[0].n,sel:a.top.map(x=>x.n),c:a.top[0].od};i<0?J.push(o):J[i].r===undefined&&(J[i]=o)}
      if(a.win)for(const x of a.L)if(x.od&&x.p*x.od>1.15&&x.od<=20&&!J.some(y=>y.id===id+"v"+x.n))J.push({id:id+"v"+x.n,k:"hipv",...base,pick:x.n+" "+x.nom,n:x.n,sel:[x.n],c:x.od})}catch(e){console.log("course",id,e.message)}}
  const w=J.filter(x=>x.r===undefined&&now>x.t+36e5),by={};for(const x of w)(by[`${x.d}/R${x.R}/C${x.C}`]||=[]).push(x);
  for(const u in by)try{const P=(await pmu(u+"/participants"))?.participants||[],o=P.filter(x=>x.ordreArrivee).sort((a,b)=>a.ordreArrivee-b.ordreArrivee).map(x=>x.numPmu);if(o.length<3)continue;
    for(const x of by[u]){const h=P.find(y=>y.numPmu===x.n);x.res=o.slice(0,5).join("-");if(x.k==="hip"){x.q=o.slice(0,5).filter(n=>x.sel.slice(0,5).includes(n)).length;x.t3=o.slice(0,3).every(n=>x.sel.slice(0,3).includes(n))}x.r=!h||h.statut!=="PARTANT"?0:h.ordreArrivee===1?(h.dernierRapportDirect?.rapport||x.c)-1:-1}}catch(e){console.log("arrivée",u,e.message)}
  wr("hip.json",{at:Date.now(),J:J.slice(-900)});console.log("hippique : journal",J.length)}

/* ---------- Sports ---------- */
const b64=b=>Buffer.from(b).toString("base64"),ky=async u=>crypto.subtle.importKey("raw",await crypto.subtle.digest("SHA-256",new TextEncoder().encode(KEY)),"AES-GCM",false,u);
async function seal(o){const iv=crypto.getRandomValues(new Uint8Array(12));return{iv:b64(iv),d:b64(new Uint8Array(await crypto.subtle.encrypt({name:"AES-GCM",iv},await ky(["encrypt"]),new TextEncoder().encode(JSON.stringify(o)))))}}
async function unseal(o){return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:"AES-GCM",iv:Buffer.from(o.iv,"base64")},await ky(["decrypt"]),Buffer.from(o.d,"base64"))))}
const nt=n=>n.normalize("NFD").replace(/[\u0300-\u036f.]/g,"").toLowerCase().replace("los angeles clippers","la clippers").trim();
const EP={NBA:"basketball/nba",NHL:"hockey/nhl",NFL:"football/nfl"};
async function context(g,X){if(X[g]&&Date.now()-X[g].at<3*36e5)return;const u="https://site.api.espn.com/apis/site/v2/sports/"+EP[g],o={at:Date.now(),inj:{},pl:[]};
  for(const t of(await j(u+"/injuries"))?.injuries||[])o.inj[nt(t.displayName)]=(t.injuries||[]).filter(i=>/^(out|injured reserve|suspension)/i.test(i.status||"")).map(i=>i.athlete?.displayName).filter(Boolean).slice(0,10);
  for(const k of[-2,-1,0,1]){const d=new Date(Date.now()+k*864e5).toISOString().slice(0,10).replace(/-/g,"");for(const e of(await j(`${u}/scoreboard?dates=${d}`))?.events||[])for(const c of e.competitions?.[0]?.competitors||[])o.pl.push([nt(c.team.displayName),+new Date(e.date)])}X[g]=o}
async function sports(){if(!KEY){console.log("sports : clé ODDS_KEY absente");return}
  let Z={L:{},J:[],P:{},X:{},SC:{},q:null};const old=rd("sports.json",null);if(old)try{Z={...Z,...await unseal(old)}}catch{console.log("clé changée, nouvel état")}
  if(Z.v!==2){Z.v=2;Z.L={}}
  const api=async u=>{const r=await j("https://api.the-odds-api.com/v4/"+u+(u.includes("?")?"&":"?")+"apiKey="+encodeURIComponent(KEY)),q=j.h.get("x-requests-remaining");if(q!==null)Z.q=+q;return r};
  const now=Date.now(),D0=new Date(),dl=Math.max(1,(Date.UTC(D0.getUTCFullYear(),D0.getUTCMonth()+1,1)-now)/864e5),day=pdate(now);
  const act=(await api("sports")).filter(s=>E.LG[s.key]||s.key.startsWith("tennis_")&&!s.has_outrights),ord=s=>E.BIG.indexOf(s.key)+1||({NBA:3,NHL:4}[E.grp(s.key)]||20);act.sort((a,b)=>ord(a)-ord(b));
  if(Z.day!==day||Z.cap===undefined){const ev=await api("sports/basketball_nba/events").catch(()=>0);Z.day=day;Z.used=0;Z.cap=Z.q===null?15:Math.max(4,Math.floor((Z.q-20)/dl))}
  const may=c=>Z.used+c<=Z.cap&&(Z.q===null||Z.q>15);
  for(const s of act)try{const l=s.key,evs=(await api(`sports/${l}/events`)||[]).map(e=>+new Date(e.commence_time)).filter(t=>t>now);const nx=Math.min(...evs),L=Z.L[l],age=L?now-L.at:1/0,tt=E.BIG.includes(l)||Z.cap>=40&&/^(NBA|NHL)$/.test(E.grp(l)),cost=tt?2:1,near=nx-now<3*36e5;
    // près du match on relève souvent ; loin du match on garde 40 % du budget du jour en réserve
    const due=near&&age>45*6e4||nx-now<14*36e5&&age>4*36e5||nx-now<48*36e5&&age>24*36e5;if(!due||!may(cost)||!near&&Z.used+cost>Math.max(4,Z.cap*.6))continue;
    const od=await api(`sports/${l}/odds?regions=eu&markets=${tt?"h2h,totals":"h2h"}&oddsFormat=decimal`),at=Date.now();Z.used+=cost;const g=E.grp(l);if(EP[g])await context(g,Z.X).catch(e=>console.log("contexte",g,e.message));
    Z.L[l]={at,list:od.filter(e=>{const t=+new Date(e.commence_time);return t>at&&t<at+48*36e5}).map(e=>E.analyseMatch(e,l,s.title)).filter(Boolean).map(m=>{m.at=at;const h=Z.P[m.id]||={t:m.t,a:m.p.map(x=>+x.toFixed(3))},b=m.alt;if(b){if(h.l!==b.tot){h.l=b.tot;h.b=b.p.map(x=>+x.toFixed(3))}if(b.p[b.bi]<h.b[b.bi]-.02){b.mvb=1;b.good=false;b.k=0}}if(m.p[m.bi]<h.a[m.bi]-.02){m.mvb=1;m.good=false;m.k=0}
      const X=Z.X[g];if(X){const c=n=>({o:X.inj[nt(n)]||[],b:X.pl.some(([t,d])=>t===nt(n)&&m.t-d>10*36e5&&m.t-d<30*36e5)?1:0});m.ctx={h:c(m.home),a:c(m.away)}}return m})}}catch(e){console.log(s.key,e.message.replace(KEY,"***"))}
  const list=Object.values(Z.L).flatMap(x=>x.list).filter(m=>m.t>now);for(const l in Z.L){Z.L[l].list=Z.L[l].list.filter(m=>m.t>now)}for(const i in Z.P)if(Z.P[i].t<now-864e5)delete Z.P[i];
  for(const x of Z.J){const m=list.find(m=>m.id===(x.eid||x.id));const v=x.tot?m?.alt?.tot===x.tot&&m.alt:m;if(v)x.pl=v.p[x.o]}
  for(const m of list.map(E.best).filter(m=>m.good).sort((a,b)=>b.k-a.k).slice(0,8))if(!Z.J.some(x=>x.id===m.id))Z.J.push({id:m.id,k:"foot",sport:m.sport,two:m.two,t:m.t,lab:m.home+" - "+m.away,pick:m.names[m.bi],tot:m.tot,o:m.bi,home:m.home,away:m.away,c:m.bet[m.bi],bk:m.bb?.[m.bi]});
  // choix du jour : trois par jour au plus, testés sans argent
  for(const m of E.picks(list))if(!Z.J.some(x=>x.id===m.id+"f")&&Z.J.filter(x=>x.k==="fav"&&pdate(x.t)===pdate(m.t)).length<3)Z.J.push({id:m.id+"f",eid:m.id,k:"fav",sport:m.sport,two:m.two,t:m.t,lab:m.home+" - "+m.away,pick:m.names[m.fi],o:m.fi,home:m.home,away:m.away,c:m.bet[m.fi],bk:m.bb?.[m.fi]});
  for(const sp of new Set(Z.J.filter(x=>x.r===undefined&&now>x.t+4*36e5).map(x=>x.sport))){const W=Z.J.filter(x=>x.sport===sp&&x.r===undefined);W.filter(x=>now-x.t>3*864e5).forEach(x=>x.r=null);if(now-(Z.SC[sp]||0)<12*36e5||!(Z.q===null||Z.q>10))continue;Z.SC[sp]=now;
    try{const S=await api(`sports/${sp}/scores?daysFrom=3`);Z.used+=2;for(const x of W){const e=S.find(y=>y.id===(x.eid||x.id));if(!e?.completed||!e.scores)continue;const v=n=>+e.scores.find(y=>y.name===n)?.score,h=v(x.home),a=v(x.away);if(isNaN(h+a))continue;x.res=h+"-"+a;x.r=x.tot?((h+a>x.tot?0:1)===x.o?x.c-1:-1):x.two&&h===a?0:(h>a?0:h===a?1:x.two?1:2)===x.o?x.c-1:-1}}catch(e){console.log("scores",sp,e.message.replace(KEY,"***"))}}
  Z.J=Z.J.slice(-900);Z.at=Date.now();Z.list=list;wr("sports.json",await seal(Z));const al=list.filter(m=>m.alt);console.log("plus/moins :",al.length,"matchs, positifs",al.filter(m=>m.alt.edge[m.alt.bi]>0).length,"retenus",al.filter(m=>m.alt.good).length);const wb=list.filter(m=>m.edge);console.log("cotes françaises :",wb.length+"/"+list.length,"meilleur écart",wb.length?(Math.max(...wb.map(m=>m.edge[m.bi]))*100).toFixed(1)+"%":"-","positifs",wb.filter(m=>m.edge[m.bi]>0).length);console.log("sports :",list.length,"matchs,",Z.J.length,"sélections, crédits",Z.q,"jour",Z.used+"/"+Z.cap)}

const run=async(n,f)=>{try{await f()}catch(e){console.log("ERREUR",n,(e.stack||e.message).replaceAll(KEY||"\0","***"))}};
await run("courses",today);await run("sports",sports);
await run("archives",async()=>{const n=await archive(),M=rd("model.json",null);if(A.R.length&&(n||!M||process.env.TRAIN))train()});
if(Date.now()-T0>15*6e4)await run("courses",today);
wr("vercel.json",{git:{deploymentEnabled:false}});

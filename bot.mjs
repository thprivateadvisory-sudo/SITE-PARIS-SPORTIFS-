// Robot Flair : tourne sur GitHub, jour et nuit. Aucune dépendance.
import fs from "node:fs";import zlib from "node:zlib";
const src=fs.readFileSync("index.html","utf8"),part=(a,b)=>{const i=src.indexOf(a),j=src.indexOf(b,i);if(i<0||j<0)throw Error("repère absent : "+a);return src.slice(i,j)};
const E=new Function(part("const LG={","/* ---------- PROTECTION")+part("const arr=c","/*</HIP>*/")+";return{CB,combos,LG,BIG,GR,grp,analyseMatch,best,picks,arr,has,feats,soft,dot,kind,ter,runs,hn,dayN,rankRace,plays,plc,NF,DEF}")();
const D=process.env.DATA||"data",KEY=(process.env.ODDS_KEY||"").trim(),T0=Date.now(),MAX=+(process.env.MAX_MIN||35)*6e4,DAYS=+(process.env.DAYS||365);fs.mkdirSync(D,{recursive:true});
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
// Une journée est « complète » quand elle a aussi l'hippodrome, le terrain et le passé des chevaux (v:2).
const saveA=()=>fs.writeFileSync(AF,zlib.gzipSync(JSON.stringify(A)));
async function archive(){let got=0,bad=0;A.v2||=[];const full=new Set(A.v2),lim0=A.R.length?+(process.env.FILL_MIN||6)*6e4:MAX,t0=Date.now();
  for(let i=1;i<=DAYS;i++){const d=pdate(Date.now()-i*864e5);if(full.has(d))continue;if(Date.now()-T0>MAX||Date.now()-t0>lim0)break;let p;
    try{p=await pmu(d)}catch(e){console.log("jour",d,e.message);if(++bad>3)break;continue}
    const cs=(p?.programme?.reunions||[]).filter(FR).flatMap(r=>(r.courses||[]).map(c=>({d,R:c.numReunion||r.numOfficiel,C:c.numOrdre,t:c.heureDepart,h:E.hn(r.hippodrome?.libelleLong),g:E.ter(c),q:E.has(c,"QUINTE_PLUS")?1:0,discipline:c.discipline,specialite:c.specialite,distance:c.distance})));let err=0;const N=[];
    await pool(cs,+(process.env.POOL||3),async c=>{try{const u=`${d}/R${c.R}/C${c.C}/`,[a,b]=await Promise.all([pmu(u+"participants"),pmu(u+"performances-detaillees/pretty").catch(()=>null)]),P=a?.participants||[],on=P.filter(x=>x.statut==="PARTANT");
      if(on.length>=5&&on.every(x=>x.dernierRapportDirect?.rapport>1)&&on.filter(x=>x.ordreArrivee===1).length===1){const k=E.runs(b);N.push({...c,P:on.map(x=>({...slim(x),k:k[x.numPmu]||[]}))})}}catch{err++}});
    if(err>cs.length/4){console.log("trop d'erreurs",d);if(++bad>3)break;continue}
    A.R=A.R.filter(r=>pdate(r.t)!==d).concat(N);A.v2.push(d);A.days.push(d);if(++got%15===0){A.R.sort((a,b)=>a.t-b.t);saveA();console.log("rattrapage",got,"jours")}}
  if(!got)return 0;
  const lim=Date.now()-400*864e5;A.R=A.R.filter(r=>r.t>lim).sort((a,b)=>a.t-b.t);A.days=[...new Set(A.days)].slice(-420);A.v2=A.v2.slice(-420);
  saveA();console.log("archives :",A.days.length,"jours,",A.v2.length,"complets,",A.R.length,"courses");return got}
function prep(){const st={j:{},t:{},g:{}},X={P:[],T:[],O:[]};
  for(const r of A.R)if(r.g)st.g[r.h+E.dayN(r.t)]=r.g;
  for(const r of A.R){const L=E.feats(r.P,r,st);if(!L)continue;const s=L.reduce((t,x)=>t+1/x.od,0);L.forEach(x=>x.pm=1/x.od/s);const y=L.findIndex(x=>x.oa===1);if(y<0)continue;
    X[E.kind(r)].push({x:L.map(h=>[Math.log(h.pm),...h.z]),y,o:L.map(h=>h.od),oa:L.map(h=>h.oa||99)});
    for(const h of L)for(const[k,n]of[["j",h.jock],["t",h.ent]])if(n){const v=st[k][n]||=[0,0];v[0]+=h.oa===1?1:0;v[1]+=h.pm}}
  return{X,st}}
function fit(D,mode,lam){ // mode : "m" cote seule, "x" cote + critères, "f" critères seuls
  const K=E.NF+1,w=Array(K).fill(0),p0=Array(K).fill(0);if(mode!=="f")w[0]=p0[0]=1;const on=[...Array(K).keys()].filter(k=>mode==="m"?k===0:mode==="f"?k>0:true),m=Array(K).fill(0),v=Array(K).fill(0);
  const N=D.reduce((t,r)=>t+r.x.length,0),X=new Float64Array(N*K),end=[],win=[];let c=0;for(const r of D){win.push(c+r.y);for(const z of r.x)X.set(z,K*c++);end.push(c)}
  const p=new Float64Array(N);for(let it=1;it<=220;it++){const g=Array(K).fill(0);for(const k of on)g[k]=-(k?lam:5)*(w[k]-p0[k]);
    for(let n=0,a=0;n<end.length;n++){const b=end[n];let M=-1/0,t=0;for(let i=a;i<b;i++){let v=0;for(const k of on)v+=w[k]*X[i*K+k];p[i]=v;if(v>M)M=v}for(let i=a;i<b;i++)t+=p[i]=Math.exp(p[i]-M);
      for(let i=a;i<b;i++){const q=(i===win[n]?1:0)-p[i]/t;for(const k of on)g[k]+=q*X[i*K+k]}a=b}
    for(const k of on){const q=g[k]/D.length;m[k]=.9*m[k]+.1*q;v[k]=.99*v[k]+.01*q*q;w[k]+=.03/(1+it/80)*(m[k]/(1-.9**it))/(Math.sqrt(v[k]/(1-.99**it))+1e-8)}}
  return w}
function ev(D,w){const l=[];let t1=0,t3=0,fv=0,q=0,roi=0,nv=0,rv=0,r2=0;for(const r of D){const p=E.soft(r.x.map(z=>E.dot(w,z))),o=p.map((_,i)=>i).sort((a,b)=>p[b]-p[a]);l.push(-Math.log(p[r.y]));if(o[0]===r.y){t1++;roi+=r.o[r.y]}if(o.slice(0,3).includes(r.y))t3++;if(r.o[r.y]===Math.min(...r.o))fv++;q+=o.slice(0,5).filter(i=>r.oa[i]<=5).length;p.forEach((x,i)=>{if(x*r.o[i]>1&&r.o[i]<=20){nv++;if(i===r.y){rv+=r.o[i];r2+=r.o[i]**2}}})}
  const n=D.length;return{l,s:{n,ll:l.reduce((a,b)=>a+b,0)/n,t1:t1/n,t3:t3/n,fv:fv/n,q:q/n,roi:roi/n-1,nv,rv:nv?rv/nv-1:0,r2}}}
// Contrôle strict : 5 périodes successives, chacune jugée par un moteur qui n'a vu que les courses d'avant.
// Les critères ne sont gardés que si le gain est net (t > 2,33) et présent sur au moins 4 périodes sur 5.
function control(D){const n=D.length,h=Math.floor(n*.5),g=Math.floor(n*.4),lam=[80,300,1000].map(l=>[ev(D.slice(g,h),fit(D.slice(0,g),"x",l)).s.ll,l]).sort((x,y)=>x[0]-y[0])[0][1],F=[];
  for(let i=0;i<5;i++){const a=Math.floor(n*(.5+i*.1)),b=Math.floor(n*(.6+i*.1)),tr=D.slice(0,a),te=D.slice(a,b);F.push([ev(te,fit(tr,"m",lam)),ev(te,fit(tr,"x",lam))])}
  const pool=k=>{const s=F.map(f=>f[k].s),N=s.reduce((t,x)=>t+x.n,0),nv=s.reduce((t,x)=>t+x.nv,0),o={n:N};for(const q of["ll","t1","t3","fv","q","roi"])o[q]=s.reduce((t,x)=>t+x[q]*x.n,0)/N;o.nv=nv;o.rv=nv?s.reduce((t,x)=>t+x.rv*x.nv,0)/nv:0;const S2=s.reduce((t,x)=>t+x.r2,0);o.re=nv?1.96*Math.sqrt(Math.max(0,S2/nv-(o.rv+1)**2)/nv):0;return o};
  const gs=F.map(([m,x])=>m.s.ll-x.s.ll),d=F.flatMap(([m,x])=>m.l.map((v,i)=>v-x.l[i])),mu=d.reduce((s,x)=>s+x,0)/d.length,sd=Math.sqrt(d.reduce((s,x)=>s+(x-mu)**2,0)/(d.length-1)),t=mu/(sd/Math.sqrt(d.length)),ok=gs.filter(x=>x>0).length;
  return{lam,t,ok,gs,win:t>2.33&&ok>=4,mk:pool(0),md:pool(1)}}
function train(){const{X,st}=prep(),ty={};
  for(const k of["P","T","O"]){const D=X[k];if(D.length<300)continue;const{lam,t,ok,win,mk,md}=control(D);
    const W=fit(D,win?"x":"m",lam),f=fit(D,"f",lam),R=x=>x.map(v=>+v.toFixed(4));ty[k]={a:+W[0].toFixed(4),b:R(W.slice(1)),f:R(f.slice(1)),win,ok,t:+t.toFixed(2),lam,test:win?md:mk,mk,cand:md,n:D.length};
    console.log(k,"n",D.length,"cotes",mk.ll.toFixed(4),"critères",md.ll.toFixed(4),"t",t.toFixed(2),"périodes",ok+"/5",win?"ADOPTÉ":"rejeté","ROI1",(md.roi*100).toFixed(1)+"%","fav",(mk.roi*100).toFixed(1)+"%","valeur",md.nv,(md.rv*100).toFixed(1)+"%","top1",(md.t1*100).toFixed(1)+"%")}
  const keep=o=>Object.fromEntries(Object.entries(o).filter(([,v])=>v[1]>=1).map(([n,v])=>[n,[v[0],+v[1].toFixed(2)]]));
  if(Object.keys(ty).length)wr("model.json",{ty,j:keep(st.j),t:keep(st.t),g:st.g,n:A.R.length,days:A.days.length,at:Date.now()})}

/* ---------- Courses du jour ---------- */
async function today(){const Y=rd("place.json",{J:[],n:0,w:0,g:0}),M=rd("model.json",null),H=rd("hip.json",{J:[]}),J=H.J,now=Date.now(),d=pdate(now),p=await pmu(d);
  for(const r of(p?.programme?.reunions||[]).filter(FR))for(const c of r.courses||[]){const R=c.numReunion||r.numOfficiel,q=E.has(c,"QUINTE_PLUS"),id=d+R+"-"+c.numOrdre,dt=c.heureDepart-now;if(dt<12e4||dt>42*6e4)continue;
    try{const u=`${d}/R${R}/C${c.numOrdre}/`,[P,b,rp]=await Promise.all([pmu(u+"participants"),pmu(u+"performances-detaillees/pretty").catch(()=>null),pmu(u+"rapports/E_SIMPLE_PLACE").catch(()=>null)]),k=E.runs(b),a=E.rankRace((P?.participants||[]).map(p=>({...p,k:k[p.numPmu]})),{...c,h:E.hn(r.hippodrome?.libelleLong)},M);if(!a?.odds)continue;const base={d,R,C:c.numOrdre,t:c.heureDepart,lab:c.libelle};
      // simple placé conseillé dans chaque course, avec les cotes vues avant le départ : le dernier passage compte
      const v=E.plays(a,E.plc(rp)).find(o=>o.k==="val");if(v){Y.J=Y.J.filter(x=>x.id!==id);Y.J.push({id,d,R,C:c.numOrdre,t:c.heureDepart,s:now,n:v.x.n,p:+v.p.toFixed(3),c:v.x.pc})}
      if(q){const i=J.findIndex(x=>x.id===id),o={id,k:"hip",...base,pick:a.top[0].n+" "+a.top[0].nom,n:a.top[0].n,sel:a.top.map(x=>x.n),c:a.top[0].od};i<0?J.push(o):J[i].r===undefined&&(J[i]=o)}
      if(a.win)for(const x of a.L)if(x.od&&x.p*x.od>1&&x.od<=20&&!J.some(y=>y.id===id+"v"+x.n))J.push({id:id+"v"+x.n,k:"hipv",...base,pick:x.n+" "+x.nom,n:x.n,sel:[x.n],c:x.od})}catch(e){console.log("course",id,e.message)}}
  const w=J.filter(x=>x.r===undefined&&now>x.t+36e5),by={};for(const x of w)(by[`${x.d}/R${x.R}/C${x.C}`]||=[]).push(x);
  for(const u in by)try{const P=(await pmu(u+"/participants"))?.participants||[],o=P.filter(x=>x.ordreArrivee).sort((a,b)=>a.ordreArrivee-b.ordreArrivee).map(x=>x.numPmu);if(o.length<3)continue;
    for(const x of by[u]){const h=P.find(y=>y.numPmu===x.n);x.res=o.slice(0,5).join("-");if(x.k==="hip"){x.q=o.slice(0,5).filter(n=>x.sel.slice(0,5).includes(n)).length;x.t3=o.slice(0,3).every(n=>x.sel.slice(0,3).includes(n))}x.r=!h||h.statut!=="PARTANT"?0:h.ordreArrivee===1?(h.dernierRapportDirect?.rapport||x.c)-1:-1}}catch(e){console.log("arrivée",u,e.message)}
  // résultat du simple placé : rapport internet payé par le PMU, remboursé si le cheval n'a pas couru
  for(const x of Y.J.filter(x=>x.r===undefined&&now>x.t+36e5))try{const u=`${x.d}/R${x.R}/C${x.C}/`,Q=(await pmu(u+"rapports-definitifs?specialisation=INTERNET"))?.find(z=>z.typePari==="E_SIMPLE_PLACE");
    if(!Q){if(now-x.t>2*864e5)x.r=null;continue}const h=(await pmu(u+"participants"))?.participants?.find(z=>z.numPmu===x.n);if(Q.rembourse||h?.statut!=="PARTANT"){x.r=null;continue}
    x.r=(Q.rapports.find(z=>z.combinaison===String(x.n))?.dividendePourUnEuro||0)/100;Y.n++;if(x.r>0)Y.w++;Y.g=+(Y.g+x.r).toFixed(2)}catch(e){console.log("placé",x.id,e.message)}
  Y.J=Y.J.slice(-3000);wr("place.json",Y);console.log("simple placé :",Y.n,"courses,",Y.n?(Y.g/Y.n*100).toFixed(1)+" € pour 100 €":"-");
  wr("hip.json",{at:Date.now(),pl:{n:Y.n,w:Y.w,g:Y.g},J:J.slice(-900)});console.log("hippique : journal",J.length)}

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
    // un relevé sans liens vers les bookmakers (ancienne version) est refait une fois
    const due=near&&age>45*6e4||nx-now<14*36e5&&age>4*36e5||nx-now<48*36e5&&(age>24*36e5||L.list.some(m=>m.t>now&&m.bet&&!m.lk));if(!due||!may(cost)||!near&&Z.used+cost>Math.max(4,Z.cap*.6))continue;
    // NetBet n'existe que dans la zone « fr » : on l'ajoute près du match, tant qu'il reste 20 % du budget du jour
    const fr=near&&may(cost*2)&&Z.used+cost*2<=Z.cap*.8,od=await api(`sports/${l}/odds?regions=${fr?"eu,fr":"eu"}&markets=${tt?"h2h,totals":"h2h"}&oddsFormat=decimal&includeLinks=true`),at=Date.now();Z.used+=fr?cost*2:cost;const g=E.grp(l);if(EP[g])await context(g,Z.X).catch(e=>console.log("contexte",g,e.message));
    Z.L[l]={at,list:od.filter(e=>{const t=+new Date(e.commence_time);return t>at&&t<at+48*36e5}).map(e=>E.analyseMatch(e,l,s.title)).filter(Boolean).map(m=>{m.at=at;const h=Z.P[m.id]||={t:m.t,a:m.p.map(x=>+x.toFixed(3))},b=m.alt;if(b){if(h.l!==b.tot){h.l=b.tot;h.b=b.p.map(x=>+x.toFixed(3))}if(b.p[b.bi]<h.b[b.bi]-.02){b.mvb=1;b.good=false;b.k=0}}if(m.p[m.bi]<h.a[m.bi]-.02){m.mvb=1;m.good=false;m.k=0}
      m.mv=m.p.map((x,i)=>+(x-h.a[i]).toFixed(3));if(b)b.mv=b.p.map((x,i)=>+(x-h.b[i]).toFixed(3));
      const X=Z.X[g];if(X){const c=n=>({o:X.inj[nt(n)]||[],b:X.pl.some(([t,d])=>t===nt(n)&&m.t-d>10*36e5&&m.t-d<30*36e5)?1:0});m.ctx={h:c(m.home),a:c(m.away)}}return m})}}catch(e){console.log(s.key,e.message.replace(KEY,"***"))}
  const list=Object.values(Z.L).flatMap(x=>x.list).filter(m=>m.t>now);for(const l in Z.L){Z.L[l].list=Z.L[l].list.filter(m=>m.t>now)}for(const i in Z.P)if(Z.P[i].t<now-864e5)delete Z.P[i];
  for(const x of Z.J){const m=list.find(m=>m.id===(x.eid||x.id));const v=x.tot?m?.alt?.tot===x.tot&&m.alt:m;if(v)x.pl=v.p[x.o]}
  for(const m of list.map(E.best).filter(m=>m.good).sort((a,b)=>b.k-a.k).slice(0,8))if(!Z.J.some(x=>x.id===m.id))Z.J.push({id:m.id,k:"foot",sport:m.sport,two:m.two,t:m.t,lab:m.home+" - "+m.away,pick:m.names[m.bi],tot:m.tot,o:m.bi,home:m.home,away:m.away,c:m.bet[m.bi],bk:m.bb?.[m.bi]});
  // choix du jour : trois par jour au plus, testés sans argent
  for(const m of E.picks(list))if(!Z.J.some(x=>x.id===m.id+"f")&&Z.J.filter(x=>x.k==="fav"&&pdate(x.t)===pdate(m.t)).length<3)Z.J.push({id:m.id+"f",eid:m.id,k:"fav",sport:m.sport,two:m.two,t:m.t,lab:m.home+" - "+m.away,pick:m.names[m.fi],o:m.fi,home:m.home,away:m.away,c:m.bet[m.fi],bk:m.bb?.[m.fi]});
  // combinés du jour : un par niveau de cote, notés à partir de 10 h, testés sans argent
  if(+new Date(now).toLocaleString("en-GB",{timeZone:"Europe/Paris",hour:"2-digit",hour12:false})>=10)E.combos(list,now).forEach((o,k)=>{const id="c"+k+day;if(o&&!Z.J.some(x=>x.id===id))Z.J.push({id,k:"c"+k,t:o.l.at(-1).m.t,lab:"Combiné "+E.CB[k][0].toLowerCase(),pick:o.l.map(l=>l.n+" ("+l.m.home+" - "+l.m.away+")").join(" + "),c:+o.c.toFixed(2),p:+o.p.toFixed(4),bk:o.bk,legs:o.l.map(l=>({id:l.m.id,sport:l.m.sport,two:l.m.two,t:l.m.t,tot:l.tot,o:l.i,home:l.m.home,away:l.m.away,c:l.c}))})});
  const cbs=Z.J.filter(x=>x.legs&&x.r===undefined),wt=[...Z.J.filter(x=>!x.legs),...cbs.flatMap(x=>x.legs)].filter(x=>x.r===undefined);
  for(const sp of new Set(wt.filter(x=>now>x.t+4*36e5).map(x=>x.sport))){const W=wt.filter(x=>x.sport===sp);W.filter(x=>now-x.t>3*864e5).forEach(x=>x.r=null);if(now-(Z.SC[sp]||0)<12*36e5||!(Z.q===null||Z.q>10))continue;
    // un sport présent seulement dans un combiné n'est vérifié que dans la limite du budget du jour
    if(!W.some(x=>x.k&&now>x.t+4*36e5)&&!may(2))continue;Z.SC[sp]=now;
    try{const S=await api(`sports/${sp}/scores?daysFrom=3`);Z.used+=2;for(const x of W){const e=S.find(y=>y.id===(x.eid||x.id));if(!e?.completed||!e.scores)continue;const v=n=>+e.scores.find(y=>y.name===n)?.score,h=v(x.home),a=v(x.away);if(isNaN(h+a))continue;x.res=h+"-"+a;x.r=x.tot?((h+a>x.tot?0:1)===x.o?x.c-1:-1):x.two&&h===a?0:(h>a?0:h===a?1:x.two?1:2)===x.o?x.c-1:-1}}catch(e){console.log("scores",sp,e.message.replace(KEY,"***"))}}
  // un combiné n'est compté que si tous ses matchs sont vérifiés, sinon les perdants seraient surreprésentés
  for(const x of cbs){if(x.legs.some(l=>l.r===undefined))continue;x.r=x.legs.some(l=>l.r===null)?null:+(x.legs.reduce((t,l)=>t*(1+l.r),1)-1).toFixed(2);if(x.r!==null)x.res=x.legs.filter(l=>l.r>=0).length+" sur "+x.legs.length}
  Z.J=Z.J.slice(-900);Z.at=Date.now();Z.list=list;wr("sports.json",await seal(Z));const al=list.filter(m=>m.alt);console.log("plus/moins :",al.length,"matchs, positifs",al.filter(m=>m.alt.edge[m.alt.bi]>0).length,"retenus",al.filter(m=>m.alt.good).length);const wb=list.filter(m=>m.edge);console.log("liens Betclic :",list.filter(m=>m.lk?.Betclic).length,"matchs, exemple",list.find(m=>m.lk?.Betclic)?.lk.Betclic[0]||"-");console.log("cotes françaises :",wb.length+"/"+list.length,"meilleur écart",wb.length?(Math.max(...wb.map(m=>m.edge[m.bi]))*100).toFixed(1)+"%":"-","positifs",wb.filter(m=>m.edge[m.bi]>0).length);console.log("sports :",list.length,"matchs,",Z.J.length,"sélections, crédits",Z.q,"jour",Z.used+"/"+Z.cap)}

const run=async(n,f)=>{try{await f()}catch(e){console.log("ERREUR",n,(e.stack||e.message).replaceAll(KEY||"\0","***"))}};
await run("courses",today);await run("sports",sports);
await run("archives",async()=>{const n=await archive(),M=rd("model.json",null);if(A.R.length&&(n||!M||process.env.TRAIN))train()});
if(Date.now()-T0>15*6e4)await run("courses",today);
wr("vercel.json",{git:{deploymentEnabled:false}});

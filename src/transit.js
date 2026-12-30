// Passages devant la Lune ou le Soleil. Calcul pur : ni affichage, ni réseau.
// Satellites : SGP4 (satellite.js) ; Lune, Soleil, planètes : Astronomy Engine.
const Transit=(A,S)=>{
const D=864e5,R=Math.PI/180,KM=149597870.7,Re=6378.137,F=1/298.257223563,E2=F*(2-F);
const RAD={Moon:1737.4,Sun:695700},MINALT=10;
const SATS=[{id:25544,n:'Station spatiale internationale (ISS)',m:109},{id:48274,n:'Station spatiale chinoise (Tiangong)',m:55},{id:20580,n:'Télescope spatial Hubble',m:13}];
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],len=a=>Math.hypot(...a),along=(a,u,k)=>[a[0]+u[0]*k,a[1]+u[1]*k,a[2]+u[2]*k];
const angle=(a,b)=>{const c=[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];return Math.atan2(len(c),dot(a,b))/R};
const site=(lat,lon,h=0)=>{const p=lat*R,l=lon*R,N=Re/Math.sqrt(1-E2*Math.sin(p)**2);return[(N+h)*Math.cos(p)*Math.cos(l),(N+h)*Math.cos(p)*Math.sin(l),(N*(1-E2)+h)*Math.sin(p)]};
const place=v=>{const q=Math.hypot(v[0],v[1]);let p=Math.atan2(v[2],q*(1-E2));for(let i=0;i<5;i++){const N=Re/Math.sqrt(1-E2*Math.sin(p)**2);p=Math.atan2(v[2]+E2*N*Math.sin(p),q)}return{lat:p/R,lon:Math.atan2(v[1],v[0])/R}};
const hor=(lat,lon,d)=>{const p=lat*R,l=lon*R,e=-Math.sin(l)*d[0]+Math.cos(l)*d[1],n=-Math.sin(p)*Math.cos(l)*d[0]-Math.sin(p)*Math.sin(l)*d[1]+Math.cos(p)*d[2],u=Math.cos(p)*Math.cos(l)*d[0]+Math.cos(p)*Math.sin(l)*d[1]+Math.sin(p)*d[2];return{alt:Math.atan2(u,Math.hypot(e,n))/R,az:(Math.atan2(e,n)/R+360)%360}};
// position d'un astre dans le repère de l'équateur vrai du jour (km)
const eqd=(b,t)=>{const T=A.MakeTime(new Date(t)),v=A.RotateVector(A.Rotation_EQJ_EQD(T),A.GeoVector(b,T,true));return[v.x*KM,v.y*KM,v.z*KM]};
const spin=(v,t)=>{const g=A.SiderealTime(new Date(t))*15*R,c=Math.cos(g),s=Math.sin(g);return[c*v[0]+s*v[1],-s*v[0]+c*v[1],v[2]]}; // vers le repère lié au sol
// astre pendant un passage : mouvement rectiligne entre deux instants proches
const near=(b,a,z)=>{const p=eqd(b,a),q=eqd(b,z);return t=>{const k=(t-a)/(z-a);return spin([p[0]+(q[0]-p[0])*k,p[1]+(q[1]-p[1])*k,p[2]+(q[2]-p[2])*k],t)}};
const golden=(f,a,b,eps)=>{const g=.6180339887;let c=b-g*(b-a),d=a+g*(b-a),fc=f(c),fd=f(d);while(b-a>eps){if(fc<fd){b=d;d=c;fd=fc;c=b-g*(b-a);fc=f(c)}else{a=c;c=d;fc=fd;d=a+g*(b-a);fd=f(d)}}return(a+b)/2};
const bis=(f,a,b,eps)=>{let s=f(a)>0;while(Math.abs(b-a)>eps){const m=(a+b)/2;if(f(m)>0===s)a=m;else b=m}return(a+b)/2};
// point du sol où l'astre et le satellite sont exactement alignés (null si l'ombre manque la Terre)
const foot=(s,b)=>{const d=sub(s,b),l=len(d),u=d.map(x=>x/l),k=1/(1-F),p=[s[0],s[1],s[2]*k],w=[u[0],u[1],u[2]*k],a=dot(w,w),h=dot(p,w),c=dot(p,p)-Re*Re,q=h*h-a*c;if(q<0)return null;const x=(-h-Math.sqrt(q))/a;return x>0?along(s,u,x):null};
const rest=()=>new Promise(r=>setTimeout(r));
const read=(l1,l2)=>{const r=S.twoline2satrec(l1,l2);return{r,epoch:(r.jdsatepoch+(r.jdsatepochF||0)-2440587.5)*D}};
const where=(rec,t)=>{const d=new Date(t),p=S.propagate(rec,d)?.position;if(!p||!isFinite(p.x))return null;const e=S.eciToEcf(p,S.gstime(d));return[e.x,e.y,e.z]};

// Passages de satellites vus d'ici (h0 : altitude en m) ou à moins de `reach` km. tle : [{id,l1,l2}]
async function sats(tle,lat,lon,h0,from,days,reach,alive=()=>true){
  const O=site(lat,lon,h0/1000),out=[];
  for(const s of SATS){const l=tle.find(x=>x.id===s.id);if(!l)continue;const{r,epoch}=read(l.l1,l.l2),STEP=3e4;let start=null;
    for(let i=0,t=from;t<=from+days*D;t+=STEP,i++){
      if(i%2000===0){await rest();if(!alive())return null}
      const p=where(r,t),d=p&&sub(p,O),ok=d&&dot(d,O)/len(d)/len(O)>Math.sin(2*R);
      if(ok&&start===null)start=t-STEP;
      if(!ok&&start!==null){for(const b of['Moon','Sun'])if(b==='Sun'||A.Illumination('Moon',new Date(t)).phase_fraction>.04)out.push(...pass(s,r,epoch,b,start,t));start=null} // Lune trop fine : invisible et collée au Soleil
    }}
  function pass(s,r,epoch,b,a,z){
    const B=near(b,a,z),m=(a+z)/2,h=hor(lat,lon,sub(B(m),O));if(h.alt<MINALT-3)return[];
    const gap=t=>{const p=where(r,t),g=p&&foot(p,B(t));return g?len(sub(g,O)):1e5};
    let t0=0,g0=1e9;for(let t=a;t<=z;t+=1000){const g=gap(t);if(g<g0){g0=g;t0=t}}
    if(g0>reach+20)return[];
    const tc=golden(gap,t0-1500,t0+1500,1),dist=gap(tc);
    const seen=(la,lo,hm=0)=>{const X=site(la,lo,hm/1000),sep=t=>{const p=where(r,t);return p?angle(sub(p,X),sub(B(t),X)):180},tm=golden(sep,tc-2e4,tc+2e4,1),v=sub(B(tm),X),rad=Math.asin(RAD[b]/len(v))/R,q=sep(tm)-rad;if(q>=0)return{sep:sep(tm),rad};
      const f=t=>sep(t)-rad,e={sep:sep(tm),rad,t:tm,a:bis(f,tm-2e4,tm,1),b:bis(f,tm,tm+2e4,1),...hor(la,lo,v),range:len(sub(where(r,tm),X))};return e};
    const home=seen(lat,lon,h0),best=place(foot(where(r,tc),B(tc))),c=home.t?null:seen(best.lat,best.lon),v=home.t?home:c;
    if(!v?.t||v.alt<MINALT||!home.t&&dist>reach||v.t<from)return[];
    // lieux alignés (centre du passage) autour d'ici, du plus proche au plus loin, pour en choisir un à terre
    const track=[];if(!home.t)for(let q=-80;q<=80;q++){const t=tc+q*150,g=foot(where(r,t),B(t)),d=g&&len(sub(g,O));if(g&&d<=reach)track.push({...place(g),dist:d,to:hor(lat,lon,sub(g,O)).az})}
    track.sort((a,b)=>a.dist-b.dist);
    const at=(la,lo,hm)=>{const v=seen(la,lo,hm);return v.t&&v.alt>=MINALT?{t:v.t,a:v.a,z:v.b,alt:v.alt,az:v.az,range:v.range,size:s.m/1000/v.range/R*3600}:null};
    return[{track:track.slice(0,99),at,k:'sat',id:s.id,n:s.n,b,t:v.t,a:v.a,z:v.b,alt:v.alt,az:v.az,range:v.range,size:s.m/1000/v.range/R*3600,home:!!home.t,center:home.t?home.sep/home.rad:0,dist,to:hor(lat,lon,sub(site(best.lat,best.lon),O)).az,best,epoch}];
  }
  return out;
}
// Lune devant une planète ou une étoile brillante, planète devant le Soleil, éclipses de Soleil
const STARS=[['Aldébaran',4.59868,16.5093],['Régulus',10.13953,11.9672],['Spica',13.41988,-11.1613],['Antarès',16.49013,-26.4320],['Alcyone, dans les Pléiades,',3.79141,24.1051]];
const PLAN=[['Mercure','Mercury'],['Vénus','Venus'],['Mars','Mars'],['Jupiter','Jupiter'],['Saturne','Saturn']];
async function sky(lat,lon,from,days,alive=()=>true){
  const obs=new A.Observer(lat,lon,0),out=[],H=36e5;
  const eq=(b,t)=>{const e=A.Equator(b,new Date(t),obs,false,true);return[e.ra,e.dec,e.dist]},uv=(ra,dec)=>[Math.cos(dec*R)*Math.cos(ra*15*R),Math.cos(dec*R)*Math.sin(ra*15*R),Math.sin(dec*R)];
  const altaz=(b,t)=>{const d=new Date(t),e=A.Equator(b,d,obs,true,true),h=A.Horizon(d,obs,e.ra,e.dec,'normal');return{alt:h.altitude,az:h.azimuth}};
  const L=[...STARS.map(([n,ra,dec])=>({n,v:()=>uv(ra,dec)})),...PLAN.map(([n,b])=>({n,b,v:t=>{const e=eq(b,t);return uv(e[0],e[1])}}))];
  const moon=t=>{const e=eq('Moon',t);return{u:uv(e[0],e[1]),rad:Math.asin(RAD.Moon/(e[2]*KM))/R}};
  const last=new Map();let i=0;
  for(let t=from-2*H;t<from+days*D;t+=H){
    if(i++%150===0){await rest();if(!alive())return null}
    const m=moon(t);for(const o of L){const s=angle(m.u,o.v(t)),p=last.get(o)||[];
      if(p.length>1&&p[1]<=p[0]&&p[1]<=s&&p[1]<1.5){const f=x=>{const M=moon(x);return angle(M.u,o.v(x))-M.rad},c=golden(f,t-2*H,t,500);
        if(f(c)<0&&A.Illumination('Moon',new Date(c)).phase_fraction>.04){const a=bis(f,c-2*H,c,20),z=bis(f,c,c+2*H,20);
          const E=[a,z].map(x=>({t:x,...altaz('Moon',x),sun:altaz('Sun',x).alt,v:0}));for(const e of E)e.v=e.alt>=5&&(e.sun<-3||o.n==='Vénus'&&e.alt>10);
          if(E.some(e=>e.v&&e.t>from))out.push({k:'occ',n:o.n,b:'Moon',t:a,a,z,E})}}
      last.set(o,[p[1]??99,s])}
  }
  for(let t=from,j=0;j<8;j++){const e=A.SearchLocalSolarEclipse(new Date(t),obs),x=[e.partial_begin,e.peak,e.partial_end].map(q=>({t:+q.time.date,alt:q.altitude}));t=x[2].t+10*D;if(x[0].t>from+3*365*D)break;
    if(x.some(q=>q.alt>1))out.push({k:'ecl',n:'Éclipse de Soleil',b:'Sun',t:x[1].t,a:x[0].t,z:x[2].t,cover:e.obscuration,kind:e.kind,E:x})}
  for(const[n,b]of PLAN.slice(0,2)){const q=A.SearchTransit(b,new Date(from)),a=+q.start.date,z=+q.finish.date;if(a<from+10*365*D&&[a,z].some(t=>altaz('Sun',t).alt>1))out.push({k:'tra',n,b:'Sun',t:+q.peak.date,a,z,E:[a,z].map(t=>({t,...altaz('Sun',t)}))})}
  return out;
}
return{sats,sky,read,SATS,where,near};
};

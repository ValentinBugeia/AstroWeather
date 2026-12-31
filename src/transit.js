// Passages devant la Lune ou le Soleil. Calcul pur : ni affichage, ni réseau.
// Satellites : SGP4 (satellite.js) ; Lune, Soleil, planètes : Astronomy Engine.
const Transit=(A,S)=>{
const D=864e5,R=Math.PI/180,KM=149597870.7,Re=6378.137,F=1/298.257223563,E2=F*(2-F);
const RAD={Moon:1737.4,Sun:695700},MINALT=10;
const SATS=[{id:25544,n:'Station spatiale internationale (ISS)',m:109},{id:48274,n:'Station spatiale chinoise (Tiangong)',m:55},{id:20580,n:'Télescope spatial Hubble',m:13}];
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],len=a=>Math.hypot(...a),along=(a,u,k)=>[a[0]+u[0]*k,a[1]+u[1]*k,a[2]+u[2]*k];
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],unit=a=>{const l=len(a);return a.map(x=>x/l)};
const angle=(a,b)=>Math.atan2(len(cross(a,b)),dot(a,b))/R;
const site=(lat,lon,h=0)=>{const p=lat*R,l=lon*R,N=Re/Math.sqrt(1-E2*Math.sin(p)**2);return[(N+h)*Math.cos(p)*Math.cos(l),(N+h)*Math.cos(p)*Math.sin(l),(N*(1-E2)+h)*Math.sin(p)]};
const place=v=>{const q=Math.hypot(v[0],v[1]);let p=Math.atan2(v[2],q*(1-E2));for(let i=0;i<5;i++){const N=Re/Math.sqrt(1-E2*Math.sin(p)**2);p=Math.atan2(v[2]+E2*N*Math.sin(p),q)}return{lat:p/R,lon:Math.atan2(v[1],v[0])/R}};
const enu=(lat,lon,d)=>{const p=lat*R,l=lon*R,e=-Math.sin(l)*d[0]+Math.cos(l)*d[1],n=-Math.sin(p)*Math.cos(l)*d[0]-Math.sin(p)*Math.sin(l)*d[1]+Math.cos(p)*d[2],u=Math.cos(p)*Math.cos(l)*d[0]+Math.cos(p)*Math.sin(l)*d[1]+Math.sin(p)*d[2];return[e,n,u]};
const hor=(lat,lon,d)=>{const[e,n,u]=enu(lat,lon,d);return{alt:Math.atan2(u,Math.hypot(e,n))/R,az:(Math.atan2(e,n)/R+360)%360}};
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
// segs : une orbite, ou les tranches de 6 h de la trajectoire officielle, chacune valable à partir de son époque
const where=(segs,t)=>{let k=segs.length-1;while(k&&segs[k].epoch>t)k--;const d=new Date(t),p=S.propagate(segs[k].r,d)?.position;if(!p||!isFinite(p.x))return null;const e=S.eciToEcf(p,S.gstime(d));return[e.x,e.y,e.z]};

// Tranches triées ; après la dernière, prolongation avec le freinage médian (celui d'une tranche seule est trop bruité)
const orbit=l=>{const r=l.map(x=>({...read(x.l1,x.l2),x})).sort((a,b)=>a.epoch-b.epoch);
  if(r.length>3){const m=[...r].sort((a,b)=>a.r.bstar-b.r.bstar)[r.length>>1].x.l1,z=r.at(-1);r.push({r:read(z.x.l1.slice(0,53)+m.slice(53,61)+z.x.l1.slice(61),z.x.l2).r,epoch:z.epoch+D/4,x:z.x})}
  return r};
// Passages de satellites vus d'ici (h0 : altitude en m) ou à moins de `reach` km. tle : [{id,l1,l2}]
async function sats(tle,lat,lon,h0,from,days,reach,alive=()=>true){
  const O=site(lat,lon,h0/1000),out=[];
  for(const s of SATS){const r=orbit(tle.filter(x=>x.id===s.id));if(!r.length)continue;const STEP=3e4,sure=r.length>1?r.at(-1).epoch:r[0].epoch+2*D;let start=null;
    for(let i=0,t=from;t<=from+days*D;t+=STEP,i++){
      if(i%2000===0){await rest();if(!alive())return null}
      const p=where(r,t),d=p&&sub(p,O),ok=d&&dot(d,O)/len(d)/len(O)>Math.sin(2*R);
      if(ok&&start===null)start=t-STEP;
      if(!ok&&start!==null){for(const b of['Moon','Sun'])if(b==='Sun'||A.Illumination('Moon',new Date(t)).phase_fraction>.04)out.push(...pass(s,r,sure,b,start,t));start=null} // Lune trop fine : invisible et collée au Soleil
    }}
  function pass(s,r,sure,b,a,z){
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
    const near80=[],band=[];for(let q=-120;q<=120;q++){const t=tc+q*150,S0=where(r,t),B0=B(t),g=foot(S0,B0);if(!g)continue;const d=len(sub(g,O));if(d>reach*1.6)continue;
      if(d<=reach)near80.push({...place(g),dist:d,to:hor(lat,lon,sub(g,O)).az});
      // bords de la bande : rayons rasant le disque, de part et d'autre du déplacement du satellite
      const u=unit(sub(S0,B0)),w=sub(where(r,t+50),S0),k=dot(w,u),e=unit(cross(u,along(w,u,-k))),rho=RAD[b]/len(sub(S0,B0)),E=[-1,1].map(x=>foot(S0,along(S0,along(u,e,x*rho),-1e5)));
      if(E[0]&&E[1])band.push({t,c:place(g),l:place(E[0]),r:place(E[1]),g,E})}
    near80.sort((a,b)=>a.dist-b.dist);
    const i=band.findIndex(x=>x.t>=tc),m0=band[Math.max(1,i)],m1=band[Math.max(1,i)-1],dir=m0&&m1&&unit(sub(m0.g,m1.g)),wide=dir?(x=>len(along(x,dir,-dot(x,dir))))(sub(m0.E[0],m0.E[1])):0;
    const at=(la,lo,hm=0)=>{const v=seen(la,lo,hm);if(!v.t||v.alt<MINALT)return null;
      // vue dans le ciel, zénith en haut, en rayons du disque : trajet entre les deux contacts, et direction du Soleil pour la phase de la Lune
      const X=site(la,lo,hm/1000),P=[v.a,v.b].map(t=>{const p=hor(la,lo,sub(where(r,t),X)),q=hor(la,lo,sub(B(t),X));return[((p.az-q.az+540)%360-180)*Math.cos(q.alt*R)/v.rad,(p.alt-q.alt)/v.rad]}),
        f=unit(enu(la,lo,sub(B(v.t),X))),y=unit(enu(la,lo,spin(eqd('Sun',v.t),v.t))),A0=v.az*R,H0=v.alt*R,rt=[Math.cos(A0),-Math.sin(A0),0],top=[-Math.sin(H0)*Math.sin(A0),-Math.sin(H0)*Math.cos(A0),Math.cos(H0)];
      return{t:v.t,a:v.a,z:v.b,alt:v.alt,az:v.az,range:v.range,size:s.m/1000/v.range/R*3600,off:v.sep/v.rad,path:P,sun:Math.atan2(dot(y,top),dot(y,rt)),lit:(1-dot(f,y))/2}};
    // vraie trajectoire dans le ciel de n'importe quel lieu, même si la station passe à côté du disque (mêmes axes que `at`)
    const see=(la,lo,hm=0)=>{const X=site(la,lo,hm/1000),sep=t=>{const p=where(r,t);return p?angle(sub(p,X),sub(B(t),X)):180};
      let c0=tc,m=1e9;for(let t=tc-6e4;t<=tc+6e4;t+=2000){const q=sep(t);if(q<m){m=q;c0=t}}const t0=golden(sep,c0-2000,c0+2000,1),h=hor(la,lo,sub(where(r,t0),X));if(h.alt<=0)return null;
      const xy=t=>{const u=sub(B(t),X),l=len(u),f=enu(la,lo,u).map(x=>x/l),k=Math.hypot(f[0],f[1]),rt=[f[1]/k,-f[0]/k,0],top=cross(rt,f),d=enu(la,lo,sub(where(r,t),X)),n=dot(d,f)*Math.tan(Math.asin(RAD[b]/l));return[dot(d,rt)/n,dot(d,top)/n]};
      const c=xy(t0),off=Math.hypot(...c),q=xy(t0+500),v=2*Math.hypot(q[0]-c[0],q[1]-c[1]),T=2500*(off+2)/v;
      return{t:t0,off,c,path:[...Array(41)].map((_,i)=>xy(t0+(i/20-1)*T)),...h}};
    const w=home.t?at(lat,lon,h0):at(best.lat,best.lon,0);if(!w)return[];
    return[{...w,k:'sat',id:s.id,n:s.n,b,home:!!home.t,center:home.t?home.sep/home.rad:0,dist,to:hor(lat,lon,sub(site(best.lat,best.lon),O)).az,best,sure:w.t<sure,wide,track:near80.slice(0,99),band:band.map(({c,l,r})=>({c,l,r})),at,see}];
  }
  return out;
}
// Éclipses de Soleil (la Lune passe devant) et passages de Mercure ou Vénus devant le Soleil
const PLAN=[['Mercure','Mercury'],['Vénus','Venus']];
function sky(lat,lon,from){
  const obs=new A.Observer(lat,lon,0),out=[];
  const altaz=(b,t)=>{const d=new Date(t),e=A.Equator(b,d,obs,true,true),h=A.Horizon(d,obs,e.ra,e.dec,'normal');return{alt:h.altitude,az:h.azimuth}};
  for(let t=from,j=0;j<8;j++){const e=A.SearchLocalSolarEclipse(new Date(t),obs),x=[e.partial_begin,e.peak,e.partial_end].map(q=>({t:+q.time.date,alt:q.altitude}));t=x[2].t+10*D;if(x[0].t>from+3*365*D)break;
    if(x.some(q=>q.alt>1))out.push({k:'ecl',n:'Éclipse de Soleil',b:'Sun',t:x[1].t,a:x[0].t,z:x[2].t,cover:e.obscuration,kind:e.kind,E:x})}
  for(const[n,b]of PLAN){const q=A.SearchTransit(b,new Date(from)),a=+q.start.date,z=+q.finish.date;if(a<from+10*365*D&&[a,z].some(t=>altaz('Sun',t).alt>1))out.push({k:'tra',n,b:'Sun',t:+q.peak.date,a,z,E:[a,z].map(t=>({t,...altaz('Sun',t)}))})}
  return out;
}
return{sats,sky,read,SATS,where,near};
};

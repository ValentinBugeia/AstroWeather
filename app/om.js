// Lecture directe des fichiers de modèles publiés par Open-Meteo sur Amazon (AWS Open Data) :
// mêmes modèles que l'API, sans quota. Seuls quelques Ko autour du point sont téléchargés.
const {OmFileReader,OmHttpBackend,OmDataType}=require('@openmeteo/file-reader');
const ROOT='https://openmeteo.s3.amazonaws.com/data/';
const DIR={meteofrance_arome_france_hd:'meteofrance_arome_france_hd',meteofrance_arome_france:'meteofrance_arome_france0025',meteofrance_arpege_europe:'meteofrance_arpege_europe',
  ecmwf_ifs:'ecmwf_ifs',gfs_seamless:'ncep_gfs013',gem_global:'cmc_gem_gdps_15km',ukmo_global_deterministic_10km:'ukmo_global_deterministic_10km'};
const VARS=['cloud_cover','cloud_cover_low','cloud_cover_mid','cloud_cover_high','temperature_2m','relative_humidity_2m','wind_gusts_10m','precipitation','wind_speed_10m'];
// Vent moyen : deux composantes chez la plupart des modèles, vitesse directe pour les autres
const SPEED=['ukmo_global_deterministic_10km','cmc_gem_gdps_15km'];

// Point de grille le plus proche : [ligne, colonne]
function cell(meta,dims,lat,lon){
  if(/O1280/.test(meta.crs_wkt)){ // grille gaussienne réduite d'ECMWF
    const N=1280,dy=180/(2*N+.5),y0=Math.max(0,Math.min(2*N-2,Math.trunc(N-1-(lat-dy/2)/dy)));
    return[0,[y0,y0+1].map(y=>{const nx=y<N?20+4*y:(2*N-y-1)*4+20,dx=360/nx,x=Math.round(lon/dx),r=2*N-y,start=y<N?2*y*y+18*y:4*N*(N+9)-(2*r*r+18*r);
      return{d:((N-y-1)*dy+dy/2-lat)**2+(x*dx-lon)**2,i:start+((x%nx)+nx)%nx}}).sort((a,b)=>a.d-b.d)[0].i];
  }
  const b=meta.crs_wkt.match(/BBOX\[([^\]]+)\]/)?.[1].split(',').map(Number);if(!b)throw Error('grille inconnue');
  const[ny,nx]=dims,y=Math.round((lat-b[0])/((b[2]-b[0])/(ny-1)));let x=Math.round((lon-b[1])/((b[3]-b[1])/(nx-1)));
  if(b[3]-b[1]>355)x=((x%nx)+nx)%nx; // modèles mondiaux
  if(y<0||x<0||y>=ny||x>=nx)throw Error('hors zone');
  return[y,x];
}
const dew=(t,rh)=>{const g=Math.log(Math.max(1,rh)/100)+17.625*t/(243.04+t);return 243.04*g/(17.625-g)};

async function series(dir,v,meta,lat,lon,from,to){
  const dt=meta.temporal_resolution_seconds,L=meta.chunk_time_length,out={};
  for(let c=Math.floor(from/dt/L);c<=Math.floor(to/dt/L);c++){
    const url=`${ROOT}${dir}/${v}/chunk_${c}.om`;
    let r;try{r=await OmFileReader.create(new OmHttpBackend({url,retries:1}))}catch(e){if(/404|403|not found|forbidden/i.test(e.message))continue;throw e}
    try{
      const d=r.getDimensions(),[y,x]=cell(meta,d,lat,lon);
      const a=Math.max(0,Math.floor(from/dt)-c*L),b=Math.min(d[2],Math.floor(to/dt)-c*L+1);if(a>=b)continue;
      const w=await r.read({type:OmDataType.FloatArray,ranges:[{start:y,end:y+1},{start:x,end:x+1},{start:a,end:b}]});
      w.forEach((z,i)=>{if(Number.isFinite(z))out[(c*L+a+i)*dt]=z});
    }finally{r.dispose?.()}
  }
  return out;
}
async function wind(dir,...a){
  if(SPEED.includes(dir))return series(dir,'wind_speed_10m',...a);
  const[u,v]=await Promise.all(['u','v'].map(k=>series(dir,`wind_${k}_component_10m`,...a))),o={};
  for(const t in u)if(v[t]!=null)o[t]=Math.hypot(u[t],v[t]);return o;
}
const cache=new Map();
async function forecast(id,lat,lon){
  const dir=DIR[id];if(!dir)throw Error('modèle absent');
  const m=await fetch(`${ROOT}${dir}/static/meta.json`,{cache:'no-store',signal:AbortSignal.timeout(15000)});if(!m.ok)throw Error(m.status);
  const meta=await m.json(),now=Date.now()/1000;if(meta.last_run_initialisation_time<now-36*3600)throw Error('modèle périmé');
  const key=[id,lat,lon,meta.last_run_modification_time,Math.floor(now/86400)].join();if(cache.has(key))return cache.get(key); // rien de nouveau : pas de téléchargement
  const from=Math.floor(now/86400)*86400-86400,to=Math.min(meta.data_end_time,from+12*86400);
  const vars=VARS.map(v=>dir==='ecmwf_ifs'&&v==='relative_humidity_2m'?'dew_point_2m':v);
  const s=await Promise.all(vars.map(v=>(v==='wind_speed_10m'?wind(dir,meta,lat,lon,from,to):series(dir,v,meta,lat,lon,from,to)).catch(e=>{if(e.message==='hors zone'||v==='cloud_cover'&&!/404|403/.test(e.message))throw e;return{}})));
  const h={};for(const t of new Set(s.slice(0,4).flatMap(o=>Object.keys(o)))){
    const o=s.map(x=>x[t]??null);if(vars[5]!=='dew_point_2m')o[5]=o[4]!=null&&o[5]!=null?dew(o[4],o[5]):null;
    for(const i of[6,8])if(o[i]!=null)o[i]*=3.6; // m/s vers km/h
    if(o[0]==null&&o[1]!=null)o[0]=Math.max(o[1],o[2]||0,o[3]||0);
    if(o[0]!=null)h[t*1000]=o;
  }
  if(!Object.keys(h).length)throw Error('aucune donnée');
  const res={h,run:meta.last_run_initialisation_time*1000};if(cache.size>40)cache.clear();cache.set(key,res);return res;
}
module.exports={forecast,DIR};

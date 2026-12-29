// Dépose un plan sur le service de partage de ZWO et renvoie le QR code que l'app Seestar sait importer.
// Service non documenté par ZWO, protocole décrit par le projet seestarpy. Un plan déposé est lisible par quiconque a le code.
const URL_='https://api.seestar.com/v1/share/plan/qrcode';
function body(name,targets){
  if(!Array.isArray(targets)||!targets.length||targets.length>8)throw Error('plan vide');
  const list=targets.map((t,i)=>{
    const ok=typeof t.name==='string'&&t.name.trim()&&t.ra>=0&&t.ra<=24&&Math.abs(t.dec)<=90&&Number.isInteger(t.start)&&t.start>=0&&Number.isInteger(t.min)&&t.min>0&&[10,20,30,60].includes(t.exp)&&['tele','wide','dual'].includes(t.cam);
    if(!ok)throw Error('cible invalide');
    return{target_id:1e8+Math.floor(Math.random()*8e8)+i,target_name:t.name.slice(0,60),alias_name:'',target_ra_dec:[t.ra,t.dec],lp_filter:!!t.lp,start_min:t.start,duration_min:t.min,
      mosaic:null,camera:{exp_ms:{stack_l:t.exp*1000}},second_camera:t.cam==='tele'?null:{exp_ms:{stack_l:t.exp*1000,stack_l_auto:false}},mount:null,camera_mode:t.cam,ai_generated:false}});
  const total=list.reduce((a,t)=>a+t.duration_min,0),now=Date.now(),planName=String(name).slice(0,40);
  return{payload:JSON.stringify({id:'',payload:JSON.stringify(list),name:planName,createTime:now,operationTime:now,operation:'update',recommendDurationMinute:total,extra:'{"wideIncrementId":0}'}),
    metadata:{planName,targetCount:list.length,shootingDurationMinutes:total}};
}
async function qr(name,targets){
  const r=await fetch(URL_,{method:'POST',signal:AbortSignal.timeout(20000),body:JSON.stringify(body(name,targets)),
    headers:{'Content-Type':'application/json','X-Lang':'en','x-service-platform':'seestar','x-params':'{"platform":"desktop"}'}});
  const j=await r.json(),b=String(j.data?.qrcode||'').split(',').pop();
  if(j.code!==200||!/^[A-Za-z0-9+/=\s]{100,}$/.test(b))throw Error('réponse '+(j.code||r.status));
  return'data:image/png;base64,'+b.replace(/\s/g,'');
}
module.exports={body,qr};

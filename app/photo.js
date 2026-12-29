// Photo d'une cible : relevés du ciel servis par le CDS (observatoire de Strasbourg), gardés sur le disque après le premier affichage.
const fs=require('fs'),path=require('path');
const SKY={dss:'CDS/P/DSS2/color',ps:'CDS/P/PanSTARRS/DR1/color-i-r-g'};
async function photo(dir,sky,ra,dec,fov){
  if(!SKY[sky]||!(ra>=0&&ra<=360)||!(Math.abs(dec)<=90)||!(fov>=.1&&fov<=8))throw Error('demande invalide');
  const f=path.join(dir,[sky,ra.toFixed(3),dec.toFixed(3),fov.toFixed(2)].join('_')+'.jpg'),url=b=>'data:image/jpeg;base64,'+b.toString('base64');
  try{return url(fs.readFileSync(f))}catch{}
  const r=await fetch('https://alasky.cds.unistra.fr/hips-image-services/hips2fits?'+new URLSearchParams({hips:SKY[sky],width:560,height:560,fov:fov.toFixed(2),projection:'TAN',coordsys:'icrs',ra:ra.toFixed(3),dec:dec.toFixed(3),format:'jpg'}),{signal:AbortSignal.timeout(25000)});
  if(!r.ok)throw Error(r.status);
  const b=Buffer.from(await r.arrayBuffer());if(b[0]!==0xff||b[1]!==0xd8||b.length>3e6)throw Error('image invalide');
  try{fs.mkdirSync(dir,{recursive:true});fs.writeFileSync(f+'.tmp',b);fs.renameSync(f+'.tmp',f)}catch(e){console.warn('photo non gardée',e.message)}
  return url(b);
}
module.exports={photo};

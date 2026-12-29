// Copie les installateurs de dist/ dans installateurs/ et décrit la version pour la mise à jour automatique.
const fs=require('fs'),p=require('path'),c=require('crypto'),R=p.join(__dirname,'..'),{version}=JSON.parse(fs.readFileSync(p.join(R,'package.json'),'utf8')),D=p.join(R,'installateurs'),files={};
for(const[k,d,e]of[['win','win','Windows.exe'],['deb','linux','Linux.deb'],['appimage','linux','Linux.AppImage']]){const name=`AstroWeather-${version}-${e}`,b=fs.readFileSync(p.join(R,'dist',d,name));files[k]={name,sha256:c.createHash('sha256').update(b).digest('hex'),size:b.length}}
for(const f of fs.readdirSync(D))if(/\.(exe|deb|AppImage)$/.test(f))fs.rmSync(p.join(D,f));
for(const k in files)fs.copyFileSync(p.join(R,'dist',k==='win'?'win':'linux',files[k].name),p.join(D,files[k].name));
fs.writeFileSync(p.join(D,'version.json'),JSON.stringify({version,files},null,2)+'\n');

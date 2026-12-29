// Assemble src/page.html et la bibliothèque d'astronomie en une page autonome.
const fs=require('fs'),p=require('path'),r=f=>fs.readFileSync(p.join(__dirname,'..',f),'utf8');
fs.writeFileSync(p.join(__dirname,'../app/index.html'),r('src/page.html').replaceAll('@VERSION@',JSON.parse(r('package.json')).version).replace('/*CATALOGUE*/',()=>r('vendor/catalogue.txt').trim().replace(/[`\\$]/g,'')).replace('/*ASTRO*/',()=>r('vendor/astronomy.browser.min.js').replaceAll('</script','<\\/script')));

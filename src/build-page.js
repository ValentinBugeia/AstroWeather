// Assemble src/page.html et la bibliothèque d'astronomie en une page autonome.
const fs=require('fs'),p=require('path'),r=f=>fs.readFileSync(p.join(__dirname,'..',f),'utf8');
fs.writeFileSync(p.join(__dirname,'../app/index.html'),r('src/page.html').replace('/*ASTRO*/',()=>r('vendor/astronomy.browser.min.js').replaceAll('</script','<\\/script')));

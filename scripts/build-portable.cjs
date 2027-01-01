'use strict';
// Run with Node 20+ from any working directory.
const fs=require('node:fs'),path=require('node:path');
const read=file=>fs.readFileSync(path.join(__dirname,'../app/static',file),'utf8');
const html=read('quick.html')
  .replace('<link rel="stylesheet" href="quick.css">',()=>'<style>'+read('quick.css')+'</style>')
  .replace('<img src="networkbench.svg" alt="" width="34" height="34">',()=>read('networkbench.svg').replace('<svg ','<svg width="34" height="34" '))
  .replace(/  <a id="lab".*?<\/a>/,'')
  .replace(/<script src="([^"]+)"><\/script>/g,(_,src)=>'<script>'+read(src)+'</script>')
  .replace('<title>',`<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'"><title>`);
fs.writeFileSync(path.join(__dirname,'../docs/NetworkBench.html'),html);

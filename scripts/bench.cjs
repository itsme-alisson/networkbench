#!/usr/bin/env node
'use strict';
const fs=require('node:fs');
const tools=require('../app/static/quick-tools.js');
const [id,...args]=process.argv.slice(2);
const tool=tools.find(t=>t.id===id);
const help=['node scripts/bench.cjs TOOL FILE [FILE]   (use - for stdin)',
 'node scripts/bench.cjs TOOL --example',...tools.map(t=>t.id+'  '+t.left+(t.right?' | '+t.right:''))].join('\n');
if(!tool) {
  console.error(help);
  process.exitCode=id&&id!=='--help'?2:0;
} else {
  try {
    if(args.length===1&&args[0]==='--example') args.splice(0,1,tool.a,tool.b);
    else {
      if(!args.length||args.length>(tool.right?2:1)||args.filter(x=>x==='-').length>1) throw Error(help);
      for(const [i,name] of args.entries()) {
        if(name!=='-'&&fs.statSync(name).size>400000) throw Error('Input file too large.');
        args[i]=fs.readFileSync(name==='-'?0:name,'utf8').replace(/^\uFEFF/,'');
      }
    }
    console.log(JSON.stringify(tool.run(...args),null,2));
  } catch(e) {console.error(e.message);process.exitCode=2;}
}

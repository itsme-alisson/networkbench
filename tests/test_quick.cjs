'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {spawnSync}=require('node:child_process');
const tools=require('../app/static/quick-tools.js');
const {subnet,route,vlan,mac,diff,table,logs}=Object.fromEntries(tools.map(t=>[t.id,t.run]));
for(const t of tools) test(t.id+' example and CLI agree',()=>{
  const ex=spawnSync(process.execPath,[path.join(__dirname,'../scripts/bench.cjs'),t.id,'--example'],{encoding:'utf8'});
  assert.equal(ex.status,0);
  assert.deepEqual(JSON.parse(ex.stdout),t.run(t.a,t.b));
});
test('IPv4 edge cases',()=>{
  for(const [addr,count] of [['0.0.0.0/0','4294967294'],['192.0.2.1/31','2'],['192.0.2.3','1']])
    assert.equal(Object.fromEntries(subnet(addr).rows)['Usable addresses'],count);
  assert.equal(subnet('10.0.1.5 255.255.254.0').title,'10.0.0.0/23');
  assert.deepEqual(subnet('10.0.1.1/24','10.0.1.0/25\r\n10.0.0.0/16\n10.0.2.1').rows.slice(-3).map(r=>r[1]),['Inside primary','Contains primary','Disjoint']);
});
test('IPv6 precision and canonical form',()=>{
  assert.equal(subnet('::/0').rows[1][1],String(2n**128n));
  assert.equal(subnet('2001:0db8:0:1:0:0:0:1/127').title,'2001:db8:0:1::/127');
  assert.equal(subnet('::ffff:192.0.2.1').title,'::ffff:c000:201/128');
  assert.equal(subnet('::1').title,'::1/128');
});
test('invalid addresses and masks',()=>{
  for(const text of ['::1/129','::1::1',':::','1.2.3.4/33','01.1.2.3','a:b:c:d:e:f:1::9','192.0.2.1 255.0.255.0','::1/']) assert.throws(()=>subnet(text),text);
});
test('LPM ties and families',()=>{
  const result=route('10.0.0.1','0.0.0.0/0 via A\n10.0.0.0/24 via B\n::/0 via C\n10.0.0.0/24 via D');
  assert.deepEqual(result.rows.map(r=>r[0]),['Longest','Longest','Fallback']);
  assert.equal(route('::','0.0.0.0/0').rows.length,0);
});
test('VLAN boundaries, duplicates and gaps',()=>{
  assert.deepEqual(vlan('1-5,5,4094','2,6').rows[0],['Missing','5','1, 3-5, 4094']);
  for(const text of ['0','4095','30-1','1.2','abc']) assert.throws(()=>vlan(text,'1'));
});
test('MAC spelling and duplicates',()=>{
  assert.equal(mac('aabb.ccdd.eeff\r\nAA:BB:CC:DD:EE:FF').rows.length,1);
  assert.equal(mac('ff-ff-ff-ff-ff-ff').rows[0][3],'Broadcast');
  assert.throws(()=>mac('12:ab:cd'));
});
test('text preserves line numbers and indentation',()=>{
  assert.deepEqual(diff('a\r\na\r\nb','a\nb\n').rows,[['Removed','2','','a']]);
  assert.equal(diff(' a','a').rows.length,2);
  assert.throws(()=>diff('a\n'.repeat(3000),'a\n'.repeat(3000)));
});
test('spreadsheet and CSV reorder, quoted fields and changed values',()=>{
  assert.deepEqual(table('id,name\r\n1,"a,b"\r\n2,"c""d"','name\tid\nnew\t2\na,b\t1').rows,[['Changed','2','name','c"d','new']]);
  assert.equal(table('id,a\n1,"a\nb"','id,a\n1,"a\nb"').rows.length,0);
  assert.throws(()=>table('id,x\na,1\na,2','id,x\na,1'));
  assert.throws(()=>table('id,x\na,"','id,x\na,1'));
  assert.throws(()=>table('id,x\na,1','id,y\na,1'));
});
test('logs use literal text and exclusions',()=>{
  assert.deepEqual(logs('X[1] DOWN\rx[2] down\nlab Down','[1]\n!lab').rows,[['1','X[1] DOWN']]);
});
test('portable file has no external assets, matches the source and parses',()=>{
  const html=fs.readFileSync(path.join(__dirname,'../docs/NetworkBench.html'),'utf8');
  assert.doesNotMatch(html.split("<script>")[0],/\b(?:src|href)=/i);
  const scripts=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
  assert.equal(scripts.length,2);
  scripts.forEach((s,i)=>{
    new vm.Script(s);
    assert.equal(s,fs.readFileSync(path.join(__dirname,'../app/static/',i?'quick-ui.js':'quick-tools.js'),'utf8'));
  });
});
const {aggregate,capacity}=Object.fromEntries(tools.map(t=>[t.id,t.run]));
test('aggregation covers exact ranges without filling gaps',()=>{
  assert.deepEqual(aggregate('10.0.0.0/25\n10.0.0.128/25\n10.0.0.1\n10.0.1.1\n::/0').rows,
    [['10.0.0.0/24','256'],['10.0.1.1/32','1'],['::/0',String(2n**128n)]]);
  assert.equal(aggregate('::\n::1').rows[0][0],'::/127');
});
test('capacity units are explicit',()=>{
  assert.equal(capacity('1 Gbps','20 ms').rows[0][1],'2500000');
  assert.equal(capacity('800 bps','1000').rows[0][1],'100');
  assert.throws(()=>capacity('1 GB/s','10'));
});
test('non-interactive stdin, errors and exit status',()=>{
  const cli=path.join(__dirname,'../scripts/bench.cjs');
  const ex=spawnSync(process.execPath,[cli,'subnet','-'],{input:'192.0.2.1/24\r\n',encoding:'utf8'});
  assert.equal(JSON.parse(ex.stdout).title,'192.0.2.0/24');
  assert.equal(spawnSync(process.execPath,[cli,'mac','-'],{input:'bad'}).status,2);
});
test('UI examples, local session state and clear-all in a minimal DOM',()=>{
  const els=new Map();
  function element() {
    return {value:'',children:[],dataset:{},classList:{toggle(){}},focus(){},
      append(el){this.children.push(el);},replaceChildren(){this.children=[];},
      insertRow(){const row=element();this.append(row);return row;},
      insertCell(){return this.insertRow();},setAttribute(key,v){this[key]=v;},
      click(){this.onclick();}};
  }
  function lookup(selector) {
    if(!els.has(selector)) els.set(selector,element());
    return els.get(selector);
  }
  const doc={querySelector:lookup,createElement:element,addEventListener(){},
    querySelectorAll:sel=>sel==='nav button'?lookup('nav').children.filter(e=>e.dataset.id):[]};
  const context=vm.createContext({document:doc,location:{hash:''},confirm:()=>true});
  for(const name of ['quick-tools.js','quick-ui.js'])
    vm.runInContext(fs.readFileSync(path.join(__dirname,'../app/static',name),'utf8'),context);
  const buttons=doc.querySelectorAll('nav button');
  assert.equal(buttons.length,tools.length);
  for(const [i,t] of tools.entries()){
    buttons[i].click();
    lookup('#sample').click();
    const expected=t.run(t.a,t.b);
    assert.equal(lookup('#summary').textContent,expected.title);
    assert.equal(lookup('tbody').children.length,expected.rows.length);
    assert.equal(lookup('#results').hidden,false);
  }
  buttons[0].click();
  assert.equal(lookup('#a').value,tools[0].a);
  lookup('#reset').click();
  buttons[1].click();
  assert.equal(lookup('#a').value,'');
  assert.equal(lookup('#results').hidden,true);
});

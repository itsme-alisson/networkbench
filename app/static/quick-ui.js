'use strict';
(() => {
  const $=s=>document.querySelector(s);
  const a=$('#a'), b=$('#b'), storage=new Map();
  let active, result, displayed, fileTarget, revision=0;
  function message(text,error=false) {
    $('#status').textContent=text;
    $('#status').classList.toggle('error',error);
  }
  function invalidate() {
    revision++;
    result=null;
    $('#manual').value='';
    $('#manual').hidden=$('#results').hidden=true;
    $('tbody').replaceChildren();
    message('');
  }
  function appendRows() {
    const end=Math.min(displayed+100,result.rows.length);
    for(;displayed<end;displayed++) {
      const row=$('tbody').insertRow();
      result.rows[displayed].forEach((value,i)=>{
        const cell=row.insertCell();
        cell.textContent=value;
        if(!i) cell.className=({Removed:'removed',Added:'added',Changed:'changed',Missing:'removed',Unexpected:'changed',Longest:'added'})[value]||'';
      });
    }
    $('#more').hidden=end===result.rows.length;
    $('#count').textContent=end ? end+' of '+result.rows.length+' rows' : 'No result rows';
  }
  function run() {
    invalidate();
    try {
      result=active.run(a.value,b.value);
      $('#summary').textContent=result.title;
      $('#note').textContent=result.note;
      $('thead').replaceChildren();
      const head=$('thead').insertRow();
      for(const field of result.columns) {
        const cell=document.createElement('th');
        cell.textContent=field;
        head.append(cell);
      }
      displayed=0;
      appendRows();
      $('#results').hidden=false;
      message(active.name+' · '+result.title);
    } catch(e) {message(e.message,true);}
  }
  function select(t) {
    if(active===t) return;
    if(active) storage.set(active.id,[a.value,b.value]);
    active=t;
    invalidate();
    document.querySelectorAll('nav button').forEach(el=>el.setAttribute('aria-pressed',String(el.dataset.id===t.id)));
    $('h1').textContent=t.name;
    $('#help').textContent=t.help;
    $('label[for=a]').textContent=t.left;
    $('label[for=b]').textContent=t.right;
    $('#right').hidden=!t.right;
    $('#swap').hidden=!['diff','table'].includes(t.id);
    a.placeholder=t.a;b.placeholder=t.b;
    [a.value,b.value]=storage.get(t.id)||['',''];
    message('Paste data, open a text file or load an example.');
  }
  let group;
  for(const t of benchTools) {
    if(group!==t.group) {
      const el=document.createElement('h3');
      group=el.textContent=t.group;
      $('nav').append(el);
    }
    const el=document.createElement('button');
    el.textContent=t.name;el.dataset.id=t.id;
    el.onclick=()=>select(t);
    $('nav').append(el);
  }
  a.oninput=b.oninput=invalidate;
  $('#run').onclick=run;
  $('#more').onclick=appendRows;
  $('#sample').onclick=()=>{
    if((a.value||b.value)&&!confirm('Replace these inputs with the example?')) return;
    a.value=active.a;b.value=active.b;run();
  };
  $('#clear').onclick=()=>{a.value=b.value='';storage.delete(active.id);invalidate();a.focus();};
  $('#reset').onclick=()=>{
    if(!confirm('Clear inputs and results in all quick tools?')) return;
    storage.clear();$('#clear').click();
  };
  $('#swap').onclick=()=>{[a.value,b.value]=[b.value,a.value];run();};
  for(const el of document.querySelectorAll('[data-read]')) el.onclick=()=>{
    fileTarget=$('#'+el.dataset.read);$('#file').click();
  };
  $('#file').onchange=async e=>{
    const f=e.target.files[0],target=fileTarget,token=revision;
    e.target.value='';
    if(!f) return;
    if(f.size>400000) return message('Choose a smaller text file.',true);
    try {
      const text=await f.text();
      if(token!==revision) return;
      if(text.length>100000||text.includes('\0')) return message('Use UTF-8 text up to 100,000 characters.',true);
      if(target.value&&!confirm('Replace this input with file contents?')) return;
      target.value=text;invalidate();
    } catch {message('Could not read the file. Try pasting the contents.',true);}
  };
  document.addEventListener('keydown',e=>{
    if((e.ctrlKey||e.metaKey)&&e.key==='Enter'){e.preventDefault();run();}
  });
  $('#copyReport').onclick=async()=>{
    const token=revision;
    const text=[active.name+' · '+result.title,result.columns.join('\t'),...result.rows.map(row=>row.join('\t')),result.note].join('\n');
    try {
      await navigator.clipboard.writeText(text);
      if(token===revision) message('Report copied. Check for sensitive data before sharing.');
    } catch {
      if(token!==revision) return;
      $('#manual').hidden=false;$('#manual').value=text;$('#manual').select();
      message('Clipboard access unavailable. Copy the selected text manually.');
    }
  };
  $('#download').onclick=()=>{
    const url=URL.createObjectURL(new Blob([JSON.stringify(result,null,2)],{type:'application/json'}));
    const link=document.createElement('a');
    link.download='networkbench-'+active.id+'.json';link.href=url;link.click();
    setTimeout(()=>URL.revokeObjectURL(url),10000);
  };
  select(benchTools.find(t=>t.id===location.hash.slice(1))||benchTools[0]);
})();

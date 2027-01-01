/* Dependency-free core shared by the browser and the CLI. */
'use strict';
const benchTools = (() => {
  function check(ok, message) { if (!ok) throw new Error(message); }
  const lines = text => text.split(/\r\n?|\n/).map(x => x.trim()).filter(Boolean);
  const unique = values => [...new Set(values)];
  const report = (title, columns, rows, note = '') => ({title, columns, rows, note});

  function parseIP(raw) {
    const s = raw.trim().toLowerCase();
    const bad = 'Invalid address: ' + s.slice(0, 60);
    if (!s.includes(':')) {
      const bytes = s.split('.');
      check(bytes.length === 4 && bytes.every(b => /^(0|[1-9]\d{0,2})$/.test(b) && +b <= 255), bad);
      return {bits:32, value:bytes.reduce((n,b) => n*256n + BigInt(b), 0n)};
    }
    let expanded = s;
    if (s.includes('.')) {
      const cut = s.lastIndexOf(':')+1;
      const v4 = parseIP(s.slice(cut)).value;
      expanded = s.slice(0,cut)+(v4 >> 16n).toString(16)+':'+(v4 & 65535n).toString(16);
    }
    const parts = expanded.split('::');
    const [left,right=[]] = parts.map(x => x ? x.split(':') : []);
    const missing = 8-left.length-right.length;
    check(parts.length === 1 ? missing === 0 : parts.length === 2 && missing > 0, bad);
    const words = [...left,...Array(missing).fill('0'),...right];
    check(words.every(w => /^[a-f0-9]{1,4}$/.test(w)),bad);
    return {bits:128,value:words.reduce((n,w) => n*65536n+BigInt('0x'+w),0n)};
  }

  function format(n,bits) {
    if (bits === 32) return [24n,16n,8n,0n].map(k => String((n >> k) & 255n)).join('.');
    const words = Array.from({length:8},(_,i) => ((n >> BigInt(112-16*i)) & 65535n).toString(16));
    let best = -1, length = 1;
    for (let i=0; i<8;) {
      if (words[i] !== '0') { i++; continue; }
      let j=i;
      while (words[j] === '0') j++;
      if (j-i > length) {best=i; length=j-i;}
      i=j;
    }
    return best < 0 ? words.join(':') : words.slice(0,best).join(':')+'::'+words.slice(best+length).join(':');
  }

  function network(text) {
    const [addr,mask,...rest] = text.trim().split(/\s*\/\s*|\s+/);
    const {value,bits} = parseIP(addr);
    check(!rest.length,'Use one address and prefix per line.');
    let prefix = bits;
    if (mask !== undefined) {
      if (bits === 32 && mask.includes('.')) {
        check(!mask.includes(':'),'Use a dotted IPv4 netmask.');
        const binary = parseIP(mask).value.toString(2).padStart(32,'0');
        check(/^1*0*$/.test(binary),'Non-contiguous netmask.');
        prefix = binary.replace(/0+$/,'').length;
      } else {
        check(/^\d{1,3}$/.test(mask) && +mask <= bits,'Invalid prefix length.');
        prefix = +mask;
      }
    }
    const size = 1n << BigInt(bits-prefix);
    const first = value / size * size;
    const last = first + size - 1n;
    return {value,bits,prefix,first,last,size,cidr:format(first,bits)+'/'+prefix};
  }

  function subnet(a,b) {
    const n=network(a), fmt=x=>format(x,n.bits);
    const rows=[['Network',n.cidr],['Address count',String(n.size)]];
    if (n.bits===32) {
      const offset=n.prefix<31 ? 1n : 0n;
      rows.push(['Netmask',fmt(4294967296n-n.size)],['Wildcard',fmt(n.size-1n)],
        ['Usable addresses',String(n.size-2n*offset)],['First usable',fmt(n.first+offset)],
        ['Last usable',fmt(n.last-offset)],['Broadcast',offset?fmt(n.last):'None']);
    } else rows.push(['First address',fmt(n.first)],['Last address',fmt(n.last)]);
    for (const other of lines(b)) {
      const x=network(other);
      const relation=x.bits!==n.bits?'Different IP family':x.first>n.last||x.last<n.first?'Disjoint':
        x.first===n.first&&x.last===n.last?'Equal':x.size<n.size?'Inside primary':'Contains primary';
      rows.push([x.cidr,relation]);
    }
    return report(n.cidr,['Property or comparison','Value'],rows,n.bits===32&&n.prefix===31?'Both addresses are usable on a point-to-point link.':'');
  }

  function lookup(a,b) {
    const dest=parseIP(a);
    const matches=[];
    for (const [i,line] of lines(b).entries()) {
      const [address,...label]=line.split(/\s+/);
      check(address.includes('/'),'Route '+(i+1)+' needs a CIDR prefix.');
      const n=network(address);
      if (n.bits===dest.bits && n.first<=dest.value && n.last>=dest.value) matches.push({...n,label:label.join(' ')});
    }
    matches.sort((x,y)=>y.prefix-x.prefix);
    return report(matches.length?'Longest match: /'+matches[0].prefix:'No matching prefix',
      ['Selection','Prefix','Next hop / label'],matches.map(m=>[m.prefix===matches[0].prefix?'Longest':'Fallback',m.cidr,m.label]),
      'One routing table at a time. Equal-length matches are shown together. Metrics and policy are not evaluated.');
  }

  function vlanSet(text) {
    const set=new Set();
    for (const item of text.trim().replace(/\s*-\s*/g,'-').split(/[,\s]+/).filter(Boolean)) {
      const [start,end=start]=item.split('-').map(Number);
      check(/^\d{1,4}(-\d{1,4})?$/.test(item)&&start>=1&&end<=4094&&start<=end,'Invalid VLAN range: '+item.slice(0,40));
      for(let i=start;i<=end;i++) set.add(i);
    }
    check(set.size,'Enter VLAN IDs between 1 and 4094.');
    return set;
  }
  function ranges(numbers) {
    const result=[];
    const sorted=[...numbers].sort((a,b)=>a-b);
    for(let i=0;i<sorted.length;i++) {
      const first=sorted[i];
      while (sorted[i+1]===sorted[i]+1) i++;
      result.push(first===sorted[i]?String(first):first+'-'+sorted[i]);
    }
    return result.join(', ')||'—';
  }
  function vlans(a,b) {
    const x=vlanSet(a),y=vlanSet(b);
    const missing=[...x].filter(n=>!y.has(n)),extra=[...y].filter(n=>!x.has(n));
    const groups=[['Missing',missing],['Unexpected',extra],['Shared',[...x].filter(n=>y.has(n))],['Expected',x],['Observed',y]];
    return report(missing.length+' missing · '+extra.length+' unexpected',['Membership','IDs','VLAN ranges'],
      groups.map(([name,group])=>[name,String(group.size ?? group.length),ranges(group)]));
  }
  function macs(a) {
    const ids=unique(lines(a).map((line,i)=>{
      check(/^(?:[a-f\d]{12}|[a-f\d]{2}([:-])(?:[a-f\d]{2}\1){4}[a-f\d]{2}|[a-f\d]{4}(?:\.[a-f\d]{4}){2})$/i.test(line),'Invalid MAC on row '+(i+1));
      return line.toLowerCase().replace(/[:.\-]/g,'');
    }));
    return report(ids.length+' unique MAC addresses',['Colon','Dotted','Hyphen','Type'],ids.map(id=>{
      const octets=id.match(/../g), head=parseInt(octets[0],16);
      return [octets.join(':'),id.match(/..../g).join('.'),octets.join('-').toUpperCase(),
        id==='ffffffffffff'?'Broadcast':head&1?'Multicast':head&2?'Local unicast':'Universal unicast'];
    }));
  }

  function lineDiff(a,b) {
    const split=s=>s.replace(/\r\n?/g,'\n').replace(/\n$/,'').split('\n');
    const x=split(a),y=split(b),w=y.length+1;
    check((x.length+1)*w<=6000000,'Compare a smaller section (about 2,400 lines per side).');
    // Longest common subsequence keeps duplicate commands and indentation significant.
    const d=new Uint32Array((x.length+1)*w);
    for(let i=x.length-1;i>=0;i--) for(let j=y.length-1;j>=0;j--) {
      const k=i*w+j;
      d[k]=x[i]===y[j]?1+d[k+w+1]:Math.max(d[k+w],d[k+1]);
    }
    const rows=[];
    let i=0,j=0,removed=0,added=0;
    while(i<x.length||j<y.length) {
      const k=i*w+j;
      if(x[i]===y[j]) {i++;j++;continue;}
      if(j===y.length||(i<x.length&&d[k+w]>=d[k+1])) {
        rows.push(['Removed',String(i+1),'',x[i++]]); removed++;
      } else {
        rows.push(['Added','',String(j+1),y[j++]]); added++;
      }
    }
    return report(removed+' removed · '+added+' added',['Change','Old','New','Line'],rows,
      'Text comparison only. Reordered lines count as changes. Check surrounding configuration before applying any change.');
  }

  function table(text,side,key) {
    const sep=text.split(/[\r\n]/,1)[0].includes('\t')?'\t':',';
    const rows=[];
    let row=[],value='',quoted=false,closed=false;
    for(let i=0;i<=text.length;i++) {
      const c=text[i];
      if(quoted) {
        if(c==='"'&&text[i+1]==='"') {value+='"';i++;}
        else if(c==='"') {quoted=false;closed=true;}
        else if(c!==undefined) value+=c;
      } else if(c===sep||c==='\n'||c==='\r'||c===undefined) {
        row.push(value);value='';closed=false;
        if(c!==sep) {
          if(row.length>1||row[0].trim()) rows.push(row);
          row=[];
          if(c==='\r'&&text[i+1]==='\n') i++;
        }
      } else if(c==='"'&&!value&&!closed) quoted=true;
      else {
        check(!closed&&c!=='"',side+': check quotes in record '+(rows.length+1));
        value+=c;
      }
    }
    check(!quoted,side+': unclosed quote.');
    const headers=(rows.shift()||[]).map(h=>h.trim());
    check(headers.length>=2&&headers.length<=256&&headers.every(h=>h&&h.length<=128)&&unique(headers).length===headers.length,side+': use 2–256 unique column names (128 characters maximum).');
    const id=key||headers[0];
    check(headers.includes(id),side+': missing key column '+id);
    check(headers.length*rows.length<=25000,side+': limit to 25,000 cells.');
    const items=new Map();
    for(const [i,cells] of rows.entries()) {
      check(cells.length===headers.length,side+': wrong column count in record '+(i+1));
      const item=new Map(headers.map((h,j)=>[h,cells[j]]));
      const name=item.get(id).trim();
      check(name&&!items.has(name),side+': empty or duplicate key in record '+(i+1));
      items.set(name,item);
    }
    return {headers,id,items};
  }
  function tables(a,b) {
    const x=table(a,'Before'),y=table(b,'After',x.id);
    check(x.headers.length===y.headers.length&&x.headers.every(h=>y.headers.includes(h)),'Column names differ between snapshots.');
    check(x.items.size+y.items.size,'Both tables are empty.');
    const rows=[];
    let changed=0,added=0,removed=0;
    for(const id of unique([...x.items.keys(),...y.items.keys()])) {
      const old=x.items.get(id),now=y.items.get(id);
      if(!old||!now) {
        if(old) removed++; else added++;
        const detail=JSON.stringify(Object.fromEntries(old||now));
        rows.push([old?'Removed':'Added',id,'Entire row',old?detail:'',now?detail:'']);
      } else {
        const previous=rows.length;
        for(const h of x.headers) if(h!==x.id&&old.get(h)!==now.get(h)) rows.push(['Changed',id,h,old.get(h),now.get(h)]);
        if(rows.length>previous) changed++;
      }
    }
    return report(changed+' changed · '+removed+' removed · '+added+' added',
      ['Change',x.id,'Field','Before','After'],rows,'Counts refer to records. Each changed field gets its own row.');
  }

  function filter(a,b) {
    const terms=unique(lines(b).map(x=>x.toLowerCase()));
    check(terms.length<=40,'Use at most 40 search terms.');
    const include=terms.filter(t=>!t.startsWith('!')),exclude=terms.filter(t=>t.startsWith('!')).map(t=>t.slice(1));
    check(!exclude.includes(''),'Add text after ! to exclude a term.');
    const rows=[];
    a.split(/\r\n?|\n/).forEach((line,i)=>{
      const s=line.toLowerCase();
      if(line&&(!include.length||include.some(t=>s.includes(t)))&&!exclude.some(t=>s.includes(t))) rows.push([String(i+1),line]);
    });
    return report(rows.length+' matching lines',['Line','Message'],rows);
  }

  function aggregate(a) {
    // Decompose merged intervals into aligned CIDRs, never adding address space.
    const prefixes=lines(a).map(network);
    const spans=[];
    for(const n of prefixes.sort((x,y)=>x.bits-y.bits || (x.first<y.first?-1:x.first>y.first?1:0))) {
      const prev=spans[spans.length-1];
      if(!prev||prev.bits!==n.bits||n.first>prev.last+1n) spans.push(n);
      else if(n.last>prev.last) prev.last=n.last;
    }
    const rows=[];
    for(const {first,last,bits} of spans) {
      let start=first;
      while(start<=last) {
        let size=start===0n?1n<<BigInt(bits):start & -start;
        while(start+size-1n>last) size>>=1n;
        const prefix=bits-size.toString(2).length+1;
        rows.push([format(start,bits)+'/'+prefix,String(size)]);
        start+=size;
      }
    }
    return report(prefixes.length+' entries → '+rows.length+' prefixes',['Exact coverage','Addresses'],rows,
      'No additional addresses included. Only combine prefixes that share the same routing or security policy.');
  }

  function capacity(a,b) {
    const rate=a.trim().match(/^(\d+(?:\.\d+)?)\s*([kKmMgGtT]?)b(?:ps|\/s)$/);
    check(rate&&+rate[1]>0,'Enter a positive rate in bits, for example 500 Mbps or 2.5 Gbps.');
    const bps=+rate[1]*1000**('KMGT'.indexOf(rate[2].toUpperCase()||'-')+1);
    check(Number.isFinite(bps)&&bps>=1&&bps<=1e16,'Use a rate between 1 bps and 10 Pbps.');
    const rows=lines(b).map(line=>{
      const rtt=Number(line.replace(/\s*ms$/i,''));
      check(/^\d+(\.\d+)?(\s*ms)?$/i.test(line)&&rtt>0&&rtt<=60000,'Enter one RTT per line in milliseconds (0–60,000).');
      const bytes=Math.ceil(bps*rtt/8000);
      check(Number.isSafeInteger(bytes),'Bandwidth-delay product exceeds the supported range.');
      return [rtt+' ms',String(bytes),(bytes/1048576).toFixed(3)];
    });
    return report((bps/8e6).toLocaleString('en-US',{maximumFractionDigits:8})+' MB/s nominal',['Round trip','BDP (bytes)','BDP (MiB)'],rows,
      'Bandwidth-delay product estimates bytes in flight. Real throughput depends on overhead, loss and transport behaviour.');
  }

  const tools=[
    ['subnet','Subnet planner','IP','Calculate IPv4 or IPv6 boundaries and check overlapping allocations.','Address / prefix or netmask','Compare prefixes (optional)','10.20.4.37/23','10.20.5.0/24\n10.20.6.0/24\n10.20.0.0/16',subnet],
    ['route','Route lookup','IP','Find the longest prefix for a destination. Paste one CIDR and optional next hop per line.','Destination IP','Routes','2001:db8:12::4','::/0 transit\n2001:db8::/32 core\n2001:db8:12::/48 edge-a\n2001:db8:12::/48 edge-b',lookup],
    ['aggregate','Summarise prefixes','IP','Merge overlapping or adjacent address blocks without including extra addresses. One IPv4 or IPv6 prefix per line.','Hosts or prefixes','','192.0.2.0/26\n192.0.2.64/26\n192.0.2.144/28\n2001:db8::/64','',aggregate],
    ['vlan','VLAN audit','LAN','Compare trunk membership. Paste IDs and ranges separated by spaces or commas.','Expected VLANs','Observed VLANs','10,20,30-35,40,100-104','10,20,30-33,40,101-105',vlans],
    ['mac','MAC converter','LAN','Normalise and deduplicate MAC-48 addresses. Paste one per line.','MAC addresses','','02:ab:cd:12:34:56\n02ab.cd12.3456\n01-00-5E-00-00-01','',macs],
    ['diff','Text diff','Changes','Compare CLI output or configuration snippets line by line. Indentation matters.','Before','After','interface Ethernet1\n description WAN\n mtu 9000\n no shutdown','interface Ethernet1\n description WAN\n mtu 1500\n shutdown',lineDiff],
    ['table','Table diff','Changes','Paste spreadsheet rows or CSV with headers. The first column on the left identifies each row.','Before','After','peer,state,prefixes\n192.0.2.1,Established,140\n192.0.2.2,Established,60\n192.0.2.4,Established,20','peer,state,prefixes\n192.0.2.4,Established,20\n192.0.2.1,Idle,0\n192.0.2.3,Active,0',tables],
    ['capacity','Link capacity','Operations','Estimate the bandwidth-delay product at different round-trip times. Use lowercase b for bits.','Link rate','RTT in milliseconds, one per line','1 Gbps','5\n20\n80',capacity],
    ['logs','Log filter','Operations','Match any literal term, one per line. Start a term with ! to exclude it. Case is ignored.','Log or terminal output','Include / exclude','09:20:01 BGP peer 192.0.2.1 down\n09:20:03 Interface Gi2 down\n09:20:12 BGP peer 192.0.2.1 up\n09:20:16 LAB Gi3 down','down\n!lab',filter]
  ].map(([id,name,group,help,left,right,a,b,fn])=>({id,name,group,help,left,right,a,b,run(a,b=''){
    check(typeof a==='string'&&typeof b==='string'&&a.length<=100000&&b.length<=100000,'Limit each input to 100,000 characters.');
    check(a.trim()&&(!right||id==='subnet'||b.trim()),'Fill in the required inputs.');
    return fn(a,b);
  }}));
  return tools;
})();
if(typeof module!=='undefined') module.exports=benchTools;

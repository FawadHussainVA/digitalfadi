const root = document.getElementById('report-tool');
const kind = root.dataset.kind;
const byId = id => document.getElementById(id);
const form = byId('report-form');
const input = byId('report-input');
const status = byId('report-status');
const results = byId('report-results');
const format = new Intl.NumberFormat('en-US', {maximumFractionDigits: 2});
const display = value => value == null ? '—' : format.format(value);
const ratio = (cost, count) => count > 0 ? cost / count : null;
const normal = value => value.trim().toLowerCase().replace(/[_-]/g, ' ').replace(/\s+/g, ' ');
const groups = {
  campaign: ['campaign', 'campaign name'], group: ['ad group', 'ad group name'],
  rank: ['search lost is (rank)', 'search lost impression share (rank)'],
  budget: ['search lost is (budget)', 'search lost impression share (budget)'],
  share: ['search impr. share','search impression share','search is'],
  cost: ['cost','spend','ad spend'], leads: ['leads','total leads'],
  qualified: ['qualified leads'], jobs: ['booked jobs','jobs booked'],
  location: ['location','matched location','targeted location','city','region','country/territory','most specific location'],
  clicks: ['clicks'], conversions: ['conversions'], keyword: ['keyword','keyword text'],
  match: ['criterion type','match type','keyword match type'], ad: ['ad type','ad format'],
  headline: ['headline 1','headline'], url: ['final url','final urls'],
  groupStatus: ['ad group status'], campaignStatus: ['campaign status'],
  status: ['status'], adStatus: ['ad status'], keywordStatus: ['keyword status'],
  id: ['id','g:id'], title: ['title','g:title'], price: ['price','g:price'],
  image: ['image link','g:image link'], brand: ['brand','g:brand'], color: ['color','colour','g:color'], size: ['size','g:size']
};
const required = {
  share: ['campaign','rank','budget'], leads: ['campaign','cost','leads','qualified','jobs'],
  location: ['location','clicks','cost','conversions'], structure: ['campaign','group'], feed: []
};
function csvRows(text, delimiter) {
  const rows = [];
  let row = [], cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"') {
      if (quoted && text[i + 1] === '"') { cell += '"'; i++; }
      else if (quoted || !cell) quoted = !quoted;
      else cell += c;
    } else if (!quoted && c === delimiter) { row.push(cell.trim()); cell = ''; }
    else if (!quoted && (c === '\n' || c === '\r')) {
      if (c === '\r' && text[i+1] === '\n') i++;
      row.push(cell.trim()); rows.push(row); row = []; cell = '';
    } else cell += c;
  }
  if (quoted) throw new Error('An opening quote is missing its closing quote. Check the report formatting.');
  row.push(cell.trim()); rows.push(row);
  return rows;
}
function readFeedXml(text) {
  const doc = new DOMParser().parseFromString(text, 'application/xml');
  if (doc.querySelector('parsererror')) throw new Error('The XML is incomplete or malformed.');
  const items = [...doc.getElementsByTagNameNS('*','item'), ...doc.getElementsByTagNameNS('*','entry')];
  if (!items.length) throw new Error('No RSS items or Atom entries found in the XML feed.');
  const records = items.map((item,index) => {
    const fields = new Map();
    for (const child of item.children) {
      const key = normal(child.localName);
      if (!fields.has(key) || child.namespaceURI === 'http://base.google.com/ns/1.0') fields.set(key,child.textContent.trim());
    }
    const record = {record:index+1};
    for (const key of ['id','title','price','image','brand','color','size']) record[key] = fields.get(groups[key][0]) || '';
    return record;
  });
  return {records};
}
function readReport(text) {
  if (kind === 'feed' && text.trimStart().startsWith('<')) return readFeedXml(text);
  const lines = text.replace(/^\uFEFF/, '').split(/\r\n|\r|\n/);
  const matches = head => kind === 'feed'
    ? ['id','title'].some(k => groups[k].some(h => head.includes(h)))
    : required[kind].every(k => groups[k].some(h => head.includes(h)));
  for (let index = 0; index < Math.min(lines.length, 30); index++) {
    for (const delimiter of ['\t', ',', ';']) {
      let head;
      try { head = csvRows(lines[index], delimiter)[0].map(normal); } catch { continue; }
      if (!matches(head)) continue;
      const columns = Object.fromEntries(Object.entries(groups).map(([k, names]) => [k, head.findIndex(h => names.includes(h))]));
      const raw = csvRows(lines.slice(index+1).join('\n'), delimiter);
      const records = [];
      raw.forEach((row, i) => {
        if (!row.some(Boolean) || (kind !== 'feed' && row.some(x => /^total:(?:\s|$)/i.test(x)))) return;
        if (row.length > head.length) throw new Error('Record '+(i+index+2)+' has extra columns. Quote fields containing commas.');
        const item = {record:i+index+2};
        for (const [key,col] of Object.entries(columns)) item[key] = row[col] || '';
        records.push(item);
      });
      if (!records.length) throw new Error('The report contains a header but no data rows.');
      return {records, columns};
    }
  }
  const names = required[kind].map(k => groups[k][0]).join(', ');
  throw new Error('Could not find the header row. Include '+(names || 'id or title')+'.');
}
function number(raw, name, row) {
  const s = raw.trim().replace(/^(?:[$€£]|[A-Z]{3}\s+)/, '').trim();
  if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(s) || !Number.isFinite(Number(s.replaceAll(',','')))) {
    throw new Error('Check '+name+' on record '+row+'. Enter a non-negative number, including 0 for a known zero.');
  }
  return Number(s.replaceAll(',',''));
}
function shareRange(raw, row) {
  if (!raw || /^(?:--?|—|n\/a)$/i.test(raw)) return null;
  const match = raw.match(/^([<>]?)\s*(\d+(?:\.\d+)?)\s*%?$/);
  if (!match || Number(match[2]) > 100) throw new Error('Invalid impression share on record '+row+'. Use percentages from 0 to 100.');
  const value = Number(match[2]);
  return {bound:match[1], min:match[1] === '<' ? 0 : value, max:match[1] === '>' ? 100 : value, label:match[1]+value+'%'};
}
function greaterLoss(a,b) {
  return a.min > b.max || (a.min === b.max && (a.bound === '>' || b.bound === '<'));
}
function impressionShare({records}) {
  const rows = records.map(r => {
    const rank = shareRange(r.rank,r.record), budget = shareRange(r.budget,r.record);
    let action = 'Loss ranges overlap or are equal. Review rank and budget together.';
    if (!rank || !budget) action = 'Missing loss data. Check the campaign type and reporting period.';
    else if (!rank.max && !budget.max) action = 'No reported loss to rank or budget.';
    else if (greaterLoss(rank,budget)) action = 'Rank is the larger loss. Review bids, relevance and landing pages.';
    else if (greaterLoss(budget,rank)) action = 'Budget is the larger loss. Check conversion costs before raising spend.';
    return {score:Math.max(rank?.min ?? -1,budget?.min ?? -1),cells:[r.campaign,shareRange(r.share,r.record)?.label || '—',rank?.label || '—',budget?.label || '—',action]};
  }).sort((a,b) => b.score-a.score);
  return {headers:['Campaign','Search share','Lost to rank','Lost to budget','Next check'],rows:rows.map(r=>r.cells),summary:'Campaign rows ranked by the largest confirmed loss percentage.'};
}
function aggregate(records, key, metrics) {
  const totals = new Map();
  for (const r of records) {
    const label = r[key];
    if (!label) throw new Error('Missing '+key+' on record '+r.record+'.');
    const values = Object.fromEntries(metrics.map(k=>[k,number(r[k],groups[k][0],r.record)]));
    if (key === 'campaign' && (values.jobs > values.qualified || values.qualified > values.leads)) throw new Error('Check the lead funnel on record '+r.record+'. Booked jobs must fit within qualified leads, and qualified leads within total leads.');
    if (!totals.has(label)) totals.set(label,Object.fromEntries(metrics.map(k=>[k,0])));
    const total = totals.get(label);
    for (const k of metrics) total[k] += values[k];
  }
  return [...totals].map(([name,v])=>({name,...v}));
}
function leads({records}) {
  const key = byId('ranking').value;
  const values = aggregate(records,'campaign',['cost','leads','qualified','jobs']);
  const score = v => ratio(v.cost,v[key]) ?? Infinity;
  values.sort((a,b)=>score(a)-score(b));
  return {headers:['Campaign','Spend','Leads','Qualified leads','Booked jobs','Cost / qualified lead','Cost / booked job'],rows:values.map(v=>[v.name,display(v.cost),v.leads,v.qualified,v.jobs,display(ratio(v.cost,v.qualified)),display(ratio(v.cost,v.jobs))]),summary:'Lowest cost first. A dash means there were no recorded outcomes for that metric.'};
}
function locations({records}) {
  const min = Number(byId('minimum').value);
  const values = aggregate(records,'location',['cost','clicks','conversions']);
  const total = values.reduce((a,v)=>({cost:a.cost+v.cost, conversions:a.conversions+v.conversions}),{cost:0,conversions:0});
  const benchmark = ratio(total.cost,total.conversions);
  values.sort((a,b)=>b.cost-a.cost);
  return {headers:['Location','Spend','Clicks','Conversions','CPA','Next check'],rows:values.map(v=>{
    const cpa = ratio(v.cost,v.conversions);
    let action = 'At or below overall CPA.';
    if (v.clicks < min) action = 'Low click volume. Gather more data.';
    else if (cpa == null) action = 'No conversions. Check traffic quality and tracking.';
    else if (cpa > benchmark) action = 'Above overall CPA. Review conversion quality and job value.';
    return [v.name,display(v.cost),v.clicks,display(v.conversions),display(cpa),action];
  }),summary:'Overall CPA: '+display(benchmark)+'. Locations are ordered by spend. Minimum clicks: '+min+'.'};
}
function feed({records}) {
  const ids = new Map(), rows = [];
  for (const r of records) if (r.id) ids.set(r.id,(ids.get(r.id)||0)+1);
  for (const r of records) {
    const add = (issue, fix) => rows.push([r.record,r.id || '—',issue,fix]);
    if (!r.id) add('Missing ID','Supply a stable, unique ID.');
    else if (ids.get(r.id)>1) add('Duplicate ID','Give each distinct variant its own ID.');
    if (!r.title) add('Missing title','Add a descriptive product title.');
    if (!/^\d+(?:\.\d{1,2})?\s+[A-Z]{3}$/.test(r.price) || parseFloat(r.price)<=0) add('Missing or invalid price','Supply a positive price and currency, for example 24.00 USD.');
    try { if (!['http:','https:'].includes(new URL(r.image).protocol)) throw new Error(); }
    catch { add('Missing or invalid image link','Supply the full product image URL.'); }
    if (r.title) {
      const words = ' '+normal(r.title).replace(/[^\p{L}\p{N}]+/gu,' ')+' ';
      const missing = ['brand','color','size'].filter(k=>r[k] && !words.includes(' '+normal(r[k]).replace(/[^\p{L}\p{N}]+/gu,' ')+' '));
      if (missing.length) add('Title suggestion','Consider adding '+missing.map(k=>k+' ('+r[k]+')').join(', ')+'.');
    }
  }
  return {headers:['Record','Product ID','Finding','Suggested action'],rows,summary:records.length+' products checked. '+rows.length+' findings.'};
}
function structure({records,columns}) {
  const sets = new Map(), keywords = new Map(), rows = [];
  const hasAds = columns.ad >= 0 || columns.headline >= 0;
  if (!hasAds && columns.keyword < 0 && columns.url < 0) throw new Error('Include keyword, final URL or ad type columns in the export.');
  const inactive = s => /^(?:paused|removed|deleted)$/i.test(s);
  for (const r of records) {
    if (!r.campaign || !r.group || inactive(r.campaignStatus) || inactive(r.groupStatus)) continue;
    const id = JSON.stringify([r.campaign,r.group]);
    if (!sets.has(id)) sets.set(id,{campaign:r.campaign,name:r.group,urls:new Set(),active:false,unknown:false,enabled:false});
    const g = sets.get(id);
    if (/^enabled$/i.test(r.groupStatus)) g.enabled = true;
    const isAd = Boolean(r.ad || r.headline);
    const state = (isAd ? r.adStatus : r.keywordStatus) || r.status;
    if (inactive(state)) continue;
    if (isAd) {
      if (/^enabled$/i.test(state)) g.active = true;
      else g.unknown = true;
    }
    if (r.keyword && !/negative/i.test(r.match)) {
      const key = JSON.stringify([r.campaign,normal(r.keyword),normal(r.match)]);
      if (!keywords.has(key)) keywords.set(key,new Set());
      keywords.get(key).add(r.group);
    }
    if (r.url) {
      try { const u = new URL(r.url); g.urls.add(u.origin+u.pathname.replace(/\/$/,'')+u.search); }
      catch { g.urls.add(r.url); }
    }
  }
  if (!sets.size) throw new Error('No eligible ad groups found. Include ad group rows from a Search campaign.');
  for (const [key,names] of keywords) {
    if (names.size < 2) continue;
    const [campaign,keyword,match] = JSON.parse(key);
    rows.push([campaign,[...names].join(' / '),'Duplicate keyword',keyword+' ('+(match || 'match type unavailable')+'). Review intent across these groups.']);
  }
  for (const g of sets.values()) {
    if (g.urls.size>1) rows.push([g.campaign,g.name,'Different final URLs','Confirm these destinations are intentional: '+[...g.urls].join(' | ')]);
    if (hasAds && g.enabled && !g.active) rows.push([g.campaign,g.name,g.unknown?'Ad status unavailable':'No enabled ad in export',g.unknown?'Include ad status to verify.':'Confirm all ads were exported, then review this group.']);
  }
  let summary = sets.size+' ad groups checked. '+rows.length+' findings.';
  if (!hasAds || columns.groupStatus<0) summary += ' Include ad type and ad group status to check for groups without enabled ads.';
  return {headers:['Campaign','Ad group','Finding','Review action'],rows,summary};
}
function pacing() {
  const budget = Number(byId('budget').value), spend = Number(byId('spend').value);
  const [year,month,day] = byId('as-of').value.split('-').map(Number);
  const days = new Date(year,month,0).getDate(), left = days-day;
  const balance = budget-spend, expected = budget*day/days;
  const money = new Intl.NumberFormat('en-US',{style:'currency',currency:byId('currency').value});
  const fmt = n => money.format(n);
  return {headers:['Measure','Amount'],rows:[
    ['Planned spend through selected day',fmt(expected)],['Actual spend',fmt(spend)],
    ['Projected month-end spend',fmt(spend/day*days)],['Budget remaining',fmt(Math.max(0,balance))],
    ['Days remaining',left],['Available per remaining day',left ? fmt(Math.max(0,balance)/left) : 'Month complete']
  ],summary:balance<0?'Monthly budget exceeded by '+fmt(-balance)+'.':spend===expected?'On pace for the month.':fmt(Math.abs(spend-expected))+(spend>expected?' ahead of':' behind')+' planned spend through the selected day.'};
}
const analyzers = {share:impressionShare,structure,leads,location:locations,feed};
let output = null, readVersion = 0;
function invalidate() {
  output = null;
  results.hidden = true;
  status.textContent = '';
}
function render() {
  invalidate();
  try {
    output = kind==='pacing' ? pacing() : analyzers[kind](readReport(input.value));
    const table = results.querySelector('table');
    function makeRow(values, tag) {
      const tr = document.createElement('tr');
      for (const value of values) {
        const cell = document.createElement(tag);
        cell.textContent = value;
        if (tag==='th') cell.scope = 'col';
        tr.append(cell);
      }
      return tr;
    }
    table.tHead.replaceChildren(makeRow(output.headers,'th'));
    table.tBodies[0].replaceChildren(...output.rows.slice(0,200).map(row=>makeRow(row,'td')));
    byId('summary').textContent = output.summary;
    status.textContent = output.rows.length>200?'Showing 200 rows. Download the CSV for all '+output.rows.length+' rows.':'Analysis complete.';
    results.hidden = false;
  } catch (error) { status.textContent = error.message; }
}
form.addEventListener('submit',e=>{e.preventDefault();render();});
form.addEventListener('input',invalidate);
form.addEventListener('reset',()=>{readVersion++;invalidate();});
byId('sample').addEventListener('click',()=>{
  readVersion++;
  if (input) {
    byId('report-file').value='';
    input.value=byId('report-sample').content.textContent.trim();
  } else {
    byId('budget').value='3100';byId('spend').value='1200';byId('as-of').value='2026-12-10';byId('currency').value='USD';
  }
  form.requestSubmit();
});
if (input) {
  input.addEventListener('input',()=>{readVersion++;byId('report-file').value='';});
  byId('report-file').addEventListener('change',async e=>{
    const version=++readVersion, file=e.target.files[0];
    invalidate();input.value='';
    if (!file) return;
    try {
      if (file.size>10*1024*1024) throw new Error('Choose a file smaller than 10 MB.');
      const bytes=new Uint8Array(await file.arrayBuffer());
      if (version!==readVersion) return;
      const encoding=bytes[0]===0xff && bytes[1]===0xfe?'utf-16le':bytes[0]===0xfe && bytes[1]===0xff?'utf-16be':'utf-8';
      input.value=new TextDecoder(encoding).decode(bytes);
      form.requestSubmit();
    } catch (error) { if (version===readVersion) status.textContent=error.message; }
  });
}
for (const field of ['ranking','minimum']) byId(field)?.addEventListener('change',()=>{if (input.value.trim() && form.reportValidity()) render();});
byId('download').addEventListener('click',()=>{
  if (!output) return;
  const csvCell = value => {
    const str = String(value);
    const safe = /^[\s]*[=+@-]/.test(str) ? "'"+str : str;
    return '"'+safe.replaceAll('"','""')+'"';
  };
  const csv=[output.headers,...output.rows].map(row=>row.map(csvCell).join(',')).join('\r\n');
  const href=URL.createObjectURL(new Blob(['\uFEFF',csv],{type:'text/csv;charset=utf-8'}));
  const link=document.createElement('a');
  link.href=href;link.download=kind+'-results.csv';link.click();setTimeout(()=>URL.revokeObjectURL(href),1000);
});

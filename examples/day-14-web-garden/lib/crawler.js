import https from 'node:https';
import { createGunzip, createInflate, createBrotliDecompress } from 'node:zlib';
import { lookup } from 'node:dns/promises';
import { createHash } from 'node:crypto';
import ipaddr from 'ipaddr.js';
import { getDomain } from 'tldts';
import { load } from 'cheerio';
import robotsParser from 'robots-parser';
export const AGENT = 'AdventExplorer';
export const LIMITS = { pages:25, requests:35, nodes:100, edges:250, depth:3, duration:120000, pageBytes:1000000, runBytes:10000000, interval:2000 };
export const fail = (message, statusCode=400) => { throw Object.assign(new Error(message),{statusCode}); };
export function normalize(value, base) {
  if(typeof value!=='string'||value.length>2048) fail('Enter a public HTTPS URL under 2,048 characters.');
  let u; try { u=new URL(value,base); } catch { fail('Enter a valid website URL, such as https://example.com.'); }
  if(u.protocol!=='https:' || u.port || u.username || u.password) fail('Use a public HTTPS website on its standard port, without login details.');
  if(ipaddr.isValid(u.hostname.replace(/^\[|\]$/g,'')) || !u.hostname.includes('.') || /(?:^|\.)(localhost|local|internal|test|invalid)$/.test(u.hostname)) fail('Local networks and numeric addresses cannot be crawled.');
  for(const key of [...u.searchParams.keys()]) {
    if(/^(utm_.*|fbclid|gclid)$/i.test(key)) u.searchParams.delete(key);
    if(/^(token|access_token|api_key|apikey|password|secret|authorization|key|signature)$/i.test(key)) fail('Remove private tokens or credentials from the URL.');
  }
  u.hash=''; return u.href;
}
export function publicAddress(address) {
  try { const a=ipaddr.process(address); return a.range()==='unicast'; } catch { return false; }
}
export async function resolvePublic(hostname, resolver=lookup) {
  const addresses=await resolver(hostname,{all:true,verbatim:true});
  if(!addresses.length || addresses.some(a=>!publicAddress(a.address))) fail('This address does not resolve exclusively to the public Internet.');
  return addresses[0];
}
export function domainOf(url) { const host=new URL(url).hostname; return getDomain(host,{allowPrivateDomains:true}) || host; }
// No automatic redirects, ambient cookies, proxies, or alternate protocols. DNS is
// checked once and that exact address is pinned to this TLS connection.
export async function fetchPage(url, { maxBytes=LIMITS.pageBytes, timeout=10000 }={}) {
  const u=new URL(normalize(url));
  const address=await Promise.race([resolvePublic(u.hostname),new Promise((_,reject)=>{const t=setTimeout(()=>reject(new Error('DNS lookup timed out.')),3000);t.unref();})]);
  return readResponse(u,address,{maxBytes,timeout});
}
// Settle every response path, including streams closed before their end event.
export function readResponse(u,address,{maxBytes=LIMITS.pageBytes,timeout=10000,request=https.request}={}) {
  return new Promise((resolve,reject)=>{
    let size=0,decoded=0,settled=false,timer,stream,response;
    const started=Date.now();
    const done=(error,value)=>{if(settled)return;settled=true;clearTimeout(timer);if(error){reject(error);stream?.destroy();response?.destroy();req.destroy();}else resolve(value);};
    const req=request(u,{method:'GET',agent:false,servername:u.hostname,headers:{'User-Agent':`${AGENT}/1.0 (+https://2026.devmaxx-advent.harperfabric.com/day/14/)`,'Accept':'text/html, text/plain;q=0.9','Accept-Encoding':'gzip, deflate, br'},lookup(_host,opts,cb){cb(null,opts.all?[address]:address.address,address.family);}},res=>{
      response=res;
      const chunks=[],encoding=(res.headers['content-encoding']||'identity').toLowerCase();
      const decoder={gzip:createGunzip,deflate:createInflate,br:createBrotliDecompress}[encoding];
      res.on('error',error=>done(error));
      res.on('aborted',()=>done(new Error('The website closed its response before it finished.')));
      res.on('close',()=>{if(!res.complete)done(new Error('The website closed its response before it finished.'));});
      if(encoding!=='identity'&&!decoder){done(new Error('The website returned an unsupported content encoding.'));return;}
      stream=decoder?decoder():res;
      res.on('data',chunk=>{size+=chunk.length;if(size>maxBytes)done(new Error('Page exceeded the download allowance.'));});
      stream.on('data',chunk=>{decoded+=chunk.length;if(decoded>maxBytes)done(new Error('Page exceeded the expanded content allowance.'));else chunks.push(chunk);});
      stream.on('error',error=>done(error));
      stream.on('end',()=>done(null,{status:res.statusCode,headers:res.headers,body:Buffer.concat(chunks).toString('utf8'),bytes:size,ms:Date.now()-started}));
      if(decoder)res.pipe(stream);
    });
    timer=setTimeout(()=>done(new Error('The website took too long to respond.')),timeout);
    req.on('error',error=>done(error));req.end();
  });
}
export function robotRules(origin, text) {
  const parser=robotsParser(`${origin}/robots.txt`,text);
  return {allowed:url=>parser.isAllowed(url,AGENT)===true,delay:Math.max(LIMITS.interval,(parser.getCrawlDelay(AGENT)||0)*1000)};
}
export function parsePage(html,url) {
  const $=load(html); const title=$('title').first().text().trim().slice(0,160)||new URL(url).pathname;
  const description=$('meta[name="description"]').attr('content')?.slice(0,300)||'';
  const noindex=($('meta[name="robots"]').attr('content')||'').toLowerCase().includes('noindex');
  const nofollow=($('meta[name="robots"]').attr('content')||'').toLowerCase().includes('nofollow');
  $('script,style,noscript,iframe,object,embed,svg,form,template, [hidden]').remove();
  const links=[]; const seen=new Set();
  if(!nofollow) $('a[href]').each((_,a)=>{
    if(links.length>=150||($(a).attr('rel')||'').split(/\s+/).includes('nofollow'))return;
    try {const href=normalize($(a).attr('href'),url);if(!seen.has(href)){seen.add(href);links.push({url:href,label:$(a).text().trim().replace(/\s+/g,' ').slice(0,100)||new URL(href).pathname});}}catch{}
  });
  $('nav,header,footer').remove();
  const main=$('main').first().length?$('main').first():$('article').first().length?$('article').first():$('body');
  const blocks=[];let total=0;
  main.find('h1,h2,h3,p,li,pre,blockquote,div,span').each((_,el)=>{
    if(blocks.length>=65||total>=16000)return;
    if(['div','span'].includes(el.tagName) && ($(el).find('h1,h2,h3,p,li,pre,blockquote,div,span').length || $(el).parents('h1,h2,h3,p,li,pre,blockquote').length))return;
    const text=$(el).text().replace(/\s+/g,' ').trim().slice(0,1200); if(text.length<2 || (['div','span'].includes(el.tagName)&&text.length<35))return;
    total+=text.length;blocks.push({tag:['div','span'].includes(el.tagName)?'p':el.tagName,text});
  });
  const text=main.text().replace(/\s+/g,' ').trim().slice(0,20000);
  if(!blocks.length&&text)blocks.push({tag:'p',text:text.slice(0,4000)});
  const fingerprint=createHash('sha256').update(text).digest('hex');
  return {title,description,blocks:noindex?[]:blocks,text:noindex?'':text,links,fingerprint,noindex,nofollow};
}
export function makeRun(url, now=Date.now()) {
  return {url,host:new URL(url).hostname,domain:domainOf(url),createdAt:now,expiresAt:now+86400000,deadline:now+LIMITS.duration,status:'running',reason:'Checking the site’s crawl rules',revision:0,requests:0,bytes:0,pages:0,robots:null,lease:null,nodes:[{id:0,url,depth:0,status:'queued',title:new URL(url).hostname}],edges:[],events:[],paused:false};
}
export function note(run,message) {run.events.unshift({at:Date.now(),message});run.events=run.events.slice(0,35);}
export function discover(run,parent,links) {
  let omitted=0;
  for(const link of links) {
    let node=run.nodes.find(n=>n.url===link.url);
    if(!node) {
      if(run.nodes.length>=LIMITS.nodes){omitted++;continue;}
      const u=new URL(link.url), external=u.hostname!==run.host;
      const file=/\.(pdf|zip|png|jpe?g|gif|webp|svg|mp[34]|woff2?|css|js|xml|json|csv)(?:$)/i.test(u.pathname);
      const depth=parent.depth+1;
      node={id:run.nodes.length,url:link.url,title:link.label,depth,status:external?'external':file?'skipped':depth>LIMITS.depth?'limited':'queued',reason:external?'Outside this hostname':file?'Only HTML pages are fetched':depth>LIMITS.depth?'Three-level depth limit':undefined};
      run.nodes.push(node);
    }
    if(run.edges.length<LIMITS.edges&&!run.edges.some(e=>e.from===parent.id&&e.to===node.id))run.edges.push({from:parent.id,to:node.id});
  }
  if(omitted)note(run,`${omitted} more links omitted at the 100-page map limit.`);
}
export function finish(run,reason,status='complete') {run.status=status;run.reason=reason;run.lease=null;for(const n of run.nodes)if(['queued','fetching'].includes(n.status)){n.status='limited';n.reason=reason;}note(run,reason);}
export function applyResponse(run,job,response) {
  run.bytes+=response.bytes;
  const node=run.nodes[job.node];
  if([301,302,303,307,308].includes(response.status)) {
    if(job.hops>=3)throw new Error('Redirect limit reached.');
    const next=normalize(response.headers.location,job.url);
    if(new URL(next).hostname!==run.host)throw new Error('Redirect leaves this hostname. Paste the destination URL to explore it.');
    if(job.kind==='robots')run.robotsRedirect={url:next,hops:job.hops+1};
    else {node.redirect=next;node.hops=job.hops+1;node.status='queued';node.reason='Following a same-site redirect';}
    return;
  }
  if(response.status===429||response.status===503) {finish(run,`Site asked us to slow down (HTTP ${response.status}). Crawl stopped.`, 'blocked'); return;}
  if(job.kind==='robots') {
    if(response.status===404||response.status===410)run.robots={text:'',origin:new URL(run.url).origin};
    else if(response.status===200)run.robots={text:response.body,origin:new URL(run.url).origin};
    else {finish(run,`Crawl rules unavailable (HTTP ${response.status}). Stopped conservatively.`,'blocked');return;}
    delete run.robotsRedirect;run.reason='Discovering pages';note(run,'Crawl rules checked. Requests are paced across the whole domain.');return;
  }
  node.httpStatus=response.status;node.ms=response.ms;node.bytes=response.bytes;node.fetchedAt=Date.now();
  if(response.status===401||response.status===403){node.status='blocked';node.reason=`Access restricted (HTTP ${response.status})`;if(node.id===0)finish(run,node.reason,'blocked');return;}
  if(response.status!==200){node.status='error';node.reason=`HTTP ${response.status}`;note(run,`${node.reason}: ${new URL(node.url).pathname}`);return;}
  if(!/^(text\/html|application\/xhtml\+xml)(;|$)/i.test(response.headers['content-type']||'')){node.status='skipped';node.reason='Not an HTML page';return;}
  const parsed=parsePage(response.body,job.url);
  if(/noindex/i.test(response.headers['x-robots-tag']||'')){parsed.noindex=true;parsed.text='';parsed.blocks=[];}
  if(/nofollow/i.test(response.headers['x-robots-tag']||''))parsed.links=[];
  const duplicate=run.nodes.find(n=>n.id!==node.id&&n.fingerprint===parsed.fingerprint);
  Object.assign(node,{title:parsed.title,description:parsed.description,blocks:parsed.blocks,text:parsed.text,fingerprint:parsed.fingerprint,noindex:parsed.noindex,finalUrl:job.url,status:duplicate?'duplicate':'fetched',reason:duplicate?`Same content as page ${duplicate.id+1}`:parsed.noindex?'Site requested no indexing':undefined});
  run.pages++;note(run,`${duplicate?'Duplicate':'Fetched'}: ${parsed.title}`);
  if(!duplicate)discover(run,node,parsed.links);
}

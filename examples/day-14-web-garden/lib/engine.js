import { randomBytes, createHash, createHmac } from 'node:crypto';
import { LIMITS, fail, normalize, domainOf, makeRun, note, finish, robotRules, applyResponse, fetchPage, resolvePublic } from './crawler.js';
const hash=s=>createHash('sha256').update(s).digest('hex');
const unpack=row=>row?.payload?JSON.parse(row.payload):null;
export function createEngine({Run,Control,transaction,fetcher=fetchPage,resolve=resolvePublic,now=Date.now}) {
  async function locked(fn) {
    return transaction({},async()=>{
      const row=await Control.lock('coordinator',{timeout:5000,scope:'node'});
      let q=unpack(row)||{salt:randomBytes(32).toString('hex'),day:0,active:[],clients:{},domains:{},requests:0,starts:0};
      const day=Math.floor(now()/86400000);
      if(q.day!==day)Object.assign(q,{day,clients:{},domains:{},requests:0,starts:0});
      await releaseFinished(q);
      const value=await fn(q);
      await releaseFinished(q);row.update({payload:JSON.stringify(q)});await row.save();return value;
    });
  }
  const save=async run=>{run.revision++;await Run.put(run.id,{id:run.id,payload:JSON.stringify(run)});};
  function auth(run,key){if(!run||run.expiresAt<=now())fail('This crawl expired. Start a new one.',410);if(hash(key||'')!==run.ownerHash)fail('This crawl belongs to another session.',403);}
  function visible(run) { const {ownerHash,lease,robots,robotsRedirect,...rest}=run;return {...rest,nodes:run.nodes.map(({fingerprint,...node})=>node),rulesChecked:!!robots,limits:LIMITS}; }
  async function releaseFinished(q) {
    for(const active of [...q.active]) {
      const run=unpack(await Run.get(active.id));
      if(run?.status==='running'&&run.deadline<=now()) {
        finish(run,'Two-minute exploration complete.');await save(run);
      }
      if(run?.status==='running')continue;
      q.active=q.active.filter(a=>a.id!==active.id);
      if(!run)continue;
      const failed=run.status==='blocked'||run.nodes.some(n=>n.status==='error')||(!run.pages&&run.reason!=='Stopped by you.');
      if(!failed)continue;
      const budget=q.domains[run.domain];
      // A site-requested backoff is separate from our ordinary repeat-crawl delay.
      // Older saved runs used one field; their hour-long backoff must also survive.
      const backoff=budget?.backoffUntil||(!budget?.runId&&budget?.next===budget?.cooldown?budget.cooldown:0);
      if(budget&&(!budget.runId||budget.runId===run.id))budget.cooldown=backoff;
      // An unsuccessful startup should not consume one of the visitor's three
      // explorations. Daily starts and all actual request budgets still count.
      const usage=q.clients[active.client];
      if(!run.pages&&backoff<=now()&&usage?.hour===Math.floor(run.createdAt/3600000))usage.count=Math.max(0,usage.count-1);
    }
  }
  async function start(input,ip) {
    const url=normalize(input.url);await resolve(new URL(url).hostname);
    return locked(async q=>{
      if(q.disabled)fail('Crawling is paused by the operator.',503);
      // Finished and expired attempts were released before admission checks.
      if(q.active.length>=4)fail('Four crawls are running. Try again shortly.',429);
      if(q.starts>=100||q.requests>=1000)fail('The daily explorer allowance is full.',429);
      const client=createHmac('sha256',q.salt).update(ip||'local-visitor').digest('hex');
      const hour=Math.floor(now()/3600000);let usage=q.clients[client];
      if(!usage||usage.hour!==hour)usage={hour,count:0};
      if(usage.count>=3)fail('Three crawls per hour are available from this connection.',429);
      if(q.active.some(a=>a.client===client))fail('Finish or stop your current crawl first.',429);
      const domain=domainOf(url),budget=q.domains[domain]||{count:0,next:0,cooldown:0};
      if(budget.count>=100||budget.cooldown>now())fail('This domain is resting. Try again after its cooldown.',429);
      const run=makeRun(url,now()),owner=randomBytes(24).toString('hex');
      run.id=randomBytes(12).toString('hex');run.ownerHash=hash(owner);
      usage.count++;q.clients[client]=usage;q.starts++;
      q.domains[domain]=budget;q.active.push({id:run.id,client,deadline:run.deadline});
      // Successful crawls retain the repeat delay; failures release it on completion.
      budget.runId=run.id;budget.cooldown=now()+600000;
      await save(run);return {id:run.id,owner,state:visible(run)};
    });
  }
  async function state(id,key){const run=unpack(await Run.get(id));auth(run,key);return visible(run);}
  async function action(input,key) {
    return locked(async q=>{
      const run=unpack(await Run.get(input.id));auth(run,key);
      if(input.action==='stop'){finish(run,'Stopped by you.');}
      else if(input.action==='pause'&&run.status==='running'){run.paused=true;note(run,'Paused. An in-flight request may finish; the two-minute deadline still applies.');}
      else if(input.action==='resume'&&run.status==='running'){run.paused=false;note(run,'Crawl resumed.');}
      else if(input.action==='prioritize'&&run.status==='running'){
        const node=run.nodes.find(n=>n.id===input.node&&n.status==='queued');if(!node)fail('That page is not waiting to be fetched.');run.priority=node.id;
      } else fail('This action is not available.');
      await save(run);return visible(run);
    });
  }
  async function claim() {
    return locked(async q=>{
      for(const active of [...q.active]) {
        const run=unpack(await Run.get(active.id));
        if(!run){q.active=q.active.filter(a=>a.id!==active.id);continue;}
        if(run.status!=='running'){continue;}
        if(run.deadline<=now()||run.pages>=LIMITS.pages||run.requests>=LIMITS.requests||run.bytes>=LIMITS.runBytes||q.requests>=1000||q.disabled){finish(run,q.disabled?'Paused by the operator.':run.deadline<=now()?'Two-minute exploration complete.':'Crawl allowance reached.');await save(run);continue;}
        if(run.lease&&run.lease.until>now())continue;
        if(run.lease){const n=run.nodes[run.lease.node];if(n?.status==='fetching'){n.status='error';n.reason='Request interrupted; not automatically repeated.';}run.lease=null;note(run,'Recovered the saved crawl after an interrupted request.');}
        if(run.paused){await save(run);continue;}
        const domain=q.domains[run.domain] ||= {count:0,next:0,cooldown:0};
        if(domain.count>=100){finish(run,'Daily domain request allowance reached.');await save(run);continue;}
        if(domain.next>now())continue;
        const rules=run.robots?robotRules(run.robots.origin,run.robots.text):null;
        let job;
        if(!rules)job={kind:'robots',url:run.robotsRedirect?.url||`${new URL(run.url).origin}/robots.txt`,hops:run.robotsRedirect?.hops||0,node:0};
        else {
          for(const node of run.nodes.filter(n=>n.status==='queued'))if(!rules.allowed(node.redirect||node.url)){node.status='blocked';node.reason='Disallowed by robots.txt';note(run,`Robots rule: skipped ${new URL(node.url).pathname}`);}
          const node=run.nodes.find(n=>n.id===run.priority&&n.status==='queued')||run.nodes.find(n=>n.status==='queued');
          if(!node){finish(run,'All reachable pages within this scope have been explored.');await save(run);continue;}
          job={kind:'page',node:node.id,url:node.redirect||node.url,hops:node.hops||0};node.status='fetching';delete run.priority;
        }
        domain.next=now()+(rules?.delay||LIMITS.interval);domain.count++;q.requests++;run.requests++;
        job.id=run.id;job.token=randomBytes(12).toString('hex');job.maxBytes=Math.min(LIMITS.pageBytes,LIMITS.runBytes-run.bytes);run.lease={...job,until:now()+20000};await save(run);return job;
      }
      return null;
    });
  }
  async function tick() {
    const job=await claim();if(!job)return;
    let response,error;try{response=await fetcher(job.url,{maxBytes:job.maxBytes});}catch(e){error=e.message;}
    await locked(async q=>{
      const run=unpack(await Run.get(job.id));if(!run||run.lease?.token!==job.token)return;
      run.lease=null;
      try {
        if(error)throw new Error(error);
        applyResponse(run,job,response);
      }catch(e){
        // Charge the reserved bytes when a stream fails, since partial downloads still cost resources.
        if(error)run.bytes+=job.maxBytes;
        if(job.kind==='robots')finish(run,`Could not verify crawl rules: ${e.message}`,'blocked');
        else {const node=run.nodes[job.node];node.status='error';node.reason=e.message;note(run,`Skipped: ${e.message}`);}
      }
      if(response?.status===429||response?.status===503){const raw=response.headers['retry-after'];const retry=Number(raw);const until=Number.isFinite(retry)?now()+retry*1000:Date.parse(raw);q.domains[run.domain].cooldown=Math.max(now()+3600000,Number.isFinite(until)?until:0);q.domains[run.domain].backoffUntil=q.domains[run.domain].cooldown;q.domains[run.domain].next=q.domains[run.domain].cooldown;}
      const pacing=run.robots?robotRules(run.robots.origin,run.robots.text).delay:LIMITS.interval;
      q.domains[run.domain].next=Math.max(q.domains[run.domain].next,now()+pacing);
      await save(run);
    });
  }
  return {start,state,action,tick};
}

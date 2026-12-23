import assert from 'node:assert/strict';
import { randomUUID, createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
const hosts = ['2026.devmaxx-advent.harperfabric.com', '1ir-us-central1-a-1.2026.devmaxx-advent.harperfabric.com', '4hw-us-west4-a-1.2026.devmaxx-advent.harperfabric.com'];
const expected = createHash('sha256').update(await readFile(new URL('../examples/day-15-christmas-market/web/assets/social-preview-v2.jpg', import.meta.url))).digest('hex');
const pause = () => new Promise(resolve => setTimeout(resolve, 1000));
async function request(host, path, body, cookie) {
  for (let attempt=0; attempt<5; attempt++) {
    const response=await fetch(`https://${host}/day/15/${path}`,{signal:AbortSignal.timeout(20000),method:body?'POST':'GET',headers:{...(body?{'content-type':'application/json',origin:`https://${host}`} : {}),...(cookie?{cookie}:{})},...(body?{body:JSON.stringify(body)}:{})});
    if ([401,423,503,504].includes(response.status) && attempt<4) { await response.arrayBuffer(); await pause(); continue; }
    assert.equal(response.status,200,`${host}/${path}: ${response.status} ${response.status===200?'':await response.text()}`);
    return response;
  }
}
for (const host of hosts) {
  const html=await(await request(host,'')).text();
  assert.match(html,/Christmas Market/);assert.match(html,/property="og:image"/);assert.match(html,/day\/15\/assets\/social-preview-v2.jpg/);
  const image=await request(host,'assets/social-preview-v2.jpg');assert.match(image.headers.get('content-type'),/image\/jpeg/);
  assert.equal(createHash('sha256').update(Buffer.from(await image.arrayBuffer())).digest('hex'),expected);
  const days=await(await fetch(`https://${host}/days.json`)).json();assert.equal(days.find(d=>d.day===15)?.status,'published');
}
const joined=await request(hosts[1],'api/join',{});
const cookie=joined.headers.get('set-cookie')?.split(';')[0];assert.ok(cookie);
const start=await joined.json();assert.equal(start.balance,10000);
const product=start.products.find(p=>p.available>0 && p.price<=2500);assert.ok(product,'One affordable gift must be available for the live check.');
const purchase={action:'buy',product:product.id,key:randomUUID()};
const replies=await Promise.all(Array.from({length:8},(_,i)=>request(hosts[1+i%2],'api/action',purchase,cookie).then(r=>r.json())));
assert.ok(replies.every(r=>r.outcome==='purchased'));assert.ok(replies.filter(r=>!r.replayed).length<=1);
async function verifyState(expectedBalance, entries) {
  for(const host of hosts.slice(1)) {
    let state;
    for(let attempt=0;attempt<10;attempt++) {
      state=await(await request(host,'api/state',null,cookie)).json();
      if(state.balance===expectedBalance && state.ledger.length===entries)break;
      await pause();
    }
    assert.equal(state.balance,expectedBalance);assert.equal(state.orders.length,1);assert.equal(state.ledger.length,entries);
    assert.ok(state.audit.balanced&&state.audit.walletMatches&&state.audit.giftsMatch);
  }
}
try { await verifyState(10000-product.price,2); }
finally {
  const refunds=await Promise.all(Array.from({length:8},(_,i)=>request(hosts[1+i%2],'api/action',{action:'refund',order:purchase.key,key:randomUUID()},cookie).then(r=>r.json())));
  assert.ok(refunds.every(r=>['refunded','already-refunded'].includes(r.outcome)));
  assert.ok(refunds.filter(r=>r.outcome==='refunded').length<=1);
}
await verifyState(10000,3);
console.log('PASS: Christmas Market and exact Open Graph image on the main hostname and both nodes; eight cross-node purchase attempts made one purchase; eight refund attempts returned funds once; both ledgers balance. Test gift returned.');

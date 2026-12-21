// One authoritative node keeps admission and media lifetime consistent across regions.
export const BOOTH_PRIMARY = '1ir-us-central1-a-1.2026.devmaxx-advent.harperfabric.com';
export const BOOTH_SECONDARY = '4hw-us-west4-a-1.2026.devmaxx-advent.harperfabric.com';
export const BOOTH_PUBLIC = '2026.devmaxx-advent.harperfabric.com';
export function boothNode(hostname) {
  return hostname === 'advent-local' ? 'local' : hostname === BOOTH_PRIMARY ? 'primary' : hostname === BOOTH_SECONDARY ? 'secondary' : 'unknown';
}
export function boothHost(host) {
  return [BOOTH_PUBLIC, BOOTH_PRIMARY, BOOTH_SECONDARY, 'localhost:10426', '127.0.0.1:10426'].includes(host);
}
export function boothOrigin(origin) {
  return [`https://${BOOTH_PUBLIC}`,`https://${BOOTH_PRIMARY}`,`https://${BOOTH_SECONDARY}`,'http://localhost:10426','http://127.0.0.1:10426'].includes(origin);
}
export async function forwardBooth(request, hostname, fetcher = fetch) {
  if (!request.pathname.startsWith('/day/12/api/booth/') || boothNode(hostname) !== 'secondary') return null;
  const headers = new Headers({"x-advent-relay":"1"});
  for (const name of ['cookie','origin','range','content-type']) {
    const value=request.headers.get(name); if(value)headers.set(name,value);
  }
  try {
    const response=await fetcher(`https://${BOOTH_PRIMARY}${request.pathname}`, {
      method:request.method,headers,
      ...(request.method==='POST'?{body:request.body,duplex:'half'}:{}),
      signal:AbortSignal.timeout(90000),redirect:'error'
    });
    const outgoing={};
    for(const name of ['content-type','content-length','content-range','accept-ranges','set-cookie','cache-control','x-robots-tag']) {
      const value=response.headers.get(name);if(value)outgoing[name]=value;
    }
    return {status:response.status,headers:outgoing,body:response.body};
  } catch {
    return {status:503,headers:{'Content-Type':'application/json','Cache-Control':'no-store','Retry-After':'30'},body:JSON.stringify({message:'The booth is taking a short break. Please try again shortly. Premiere is still available.'})};
  }
}

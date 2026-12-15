// Keep all crawler admission, pacing and work on one authoritative node.
export const EXPLORER_PRIMARY='1ir-us-central1-a-1.2026.devmaxx-advent.harperfabric.com';
export const EXPLORER_SECONDARY='4hw-us-west4-a-1.2026.devmaxx-advent.harperfabric.com';
export const EXPLORER_ORIGINS=new Set(['http://localhost:10426','http://127.0.0.1:10426','https://2026.devmaxx-advent.harperfabric.com',`https://${EXPLORER_PRIMARY}`,`https://${EXPLORER_SECONDARY}`]);
export function explorerNode(hostname){return hostname==='advent-local'?'local':hostname===EXPLORER_PRIMARY?'primary':hostname===EXPLORER_SECONDARY?'secondary':'unknown';}
export function explorerRedirect(pathname,hostname){
  if(explorerNode(hostname)!=='secondary'||!/^\/day\/14(?:\/|$)/.test(pathname))return null;
  // Navigate the entire experience, so browser sessions and requests stay same-origin.
  return {status:307,headers:{Location:`https://${EXPLORER_PRIMARY}${pathname}`,'Cache-Control':'no-store'},body:''};
}

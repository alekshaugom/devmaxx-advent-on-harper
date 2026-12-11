const base = process.argv[2] || 'http://localhost:10426';
const deadline = Date.now() + 20 * 60 * 1000;
let previous='';
while(Date.now()<deadline){
  try {
    const response=await fetch(base+'/day/10/api/status',{signal:AbortSignal.timeout(15000)});
    const state=await response.json();
    const progress=JSON.stringify({imported:state.imported,ready:state.ready,endpoints:state.endpoints?.ready,geometry:state.geometry?.ready});
    if(progress!==previous){console.log(progress);previous=progress;}
    if(state.ready && state.endpoints?.ready && state.geometry?.ready)process.exit(0);
  } catch(error){console.log('Waiting for river application:',error.message);}
  await new Promise(resolve=>setTimeout(resolve,10000));
}
throw Error('River data did not become ready within 20 minutes.');

import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {fileURLToPath} from 'node:url';

export const inject = ['connection'];
const run = promisify(execFile);
const script = fileURLToPath(new URL('./sample.py', import.meta.url));
const number = text => text && Number.isFinite(+text) ? +text : null;

export function cards(text) {
  return text.trim().split('\n').flatMap(line => {
    const [id,name,...values] = line.split(',').map(x=>x.trim());
    if (number(id) == null || !name || values.length !== 9) return [];
    const [load,used,free,total,temp,watts,limit,fan,clock] = values.map(number);
    return [{index:+id,name,load,used,free,total,temp,watts,limit,fan,clock}];
  });
}

export async function sample(signal) {
  const options = {timeout:3000, killSignal:'SIGKILL', maxBuffer:2**20, signal,
    env:{PATH:'/usr/bin:/bin',LANG:'C.UTF-8'}};
  const query = fields => run('/usr/bin/nvidia-smi', ['--query-'+fields,'--format=csv,noheader,nounits'], options)
    .then(r=>r.stdout, ()=>null);
  const [host, gpu, apps] = await Promise.all([
    run('/usr/bin/python3',['-I','-B',script],options).then(r=>JSON.parse(r.stdout)),
    query('gpu=index,name,utilization.gpu,memory.used,memory.free,memory.total,temperature.gpu,power.draw,power.limit,fan.speed,clocks.gr'),
    query('compute-apps=pid,used_gpu_memory'),
  ]);
  const usage = new Map();
  for (const line of (apps || '').split('\n')) {
    const [pid,mib] = line.split(',').map(x=>number(x.trim()));
    if (pid && mib != null) usage.set(pid,(usage.get(pid) || 0)+mib);
  }
  for (const p of host.processes) p.vram = usage.get(p.pid) ?? null;
  const rows = host.processes;
  // Keep heavy users of each resource even on hosts with many sleeping processes.
  if (rows.length > 512) {
    const keep = new Set();
    for (const key of ['vram','cpu','rss']) {
      for (const row of [...rows].sort((a,b)=>b[key]-a[key]).slice(0,170)) keep.add(row);
    }
    host.processes = [...keep];
  }
  return {...host,count:rows.length,gpus:cards(gpu || ''),compute:apps !== null,at:Date.now()};
}

export function shared(probe) {
  let next = 0, result, pending;
  return () => {
    if (pending) return pending;
    if (performance.now() < next) return result;
    result = pending = probe().finally(()=>{ next = performance.now()+2500; pending = undefined; });
    return result;
  };
}

export function apply(ctx) {
  ctx.effect(()=>{
    const controller = new AbortController();
    const get = shared(()=>sample(controller.signal));
    const dispose = ctx.connection.fetch.register({
      path:'/api/dsh-resources/snapshot', methods:['GET'], requestBody:'buffered',
      async fetch(request) {
        if (request.method !== 'GET') return new Response(null,{status:405});
        if (new URL(request.url).search) return new Response(null,{status:400});
        const headers = {'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};
        try { return Response.json(await get(),{headers}); }
        catch { return new Response(null,{status:503,headers}); }
      },
    });
    return ()=>{ controller.abort(); return dispose(); };
  });
}

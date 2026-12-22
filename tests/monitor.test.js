import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync, readFileSync} from 'node:fs';
import vm from 'node:vm';
const path = name => new URL('../'+name,import.meta.url);
const monitor = existsSync(path('index.js')) ? await import('../index.js') : {};

test('shared requests start one probe and cache the result', async () => {
  let calls = 0;
  const get = monitor.shared?.(async () => ++calls);
  const pair = await Promise.all([get?.(), get?.()]);
  assert.equal(calls,1);
  assert.deepEqual(pair,[1,1]);
  assert.equal(await get(),1);
});
test('missing NVIDIA driver preserves CPU, RAM and sanitized process data',async () => {
  const s = await monitor.sample?.();
  assert.ok(s?.ram.total > 0 && s.cpu >= 0 && s.cpu <= 100);
  assert.ok(Array.isArray(s.gpus));
  assert.ok(s.processes.length > 0 && s.processes.length <= 512);
  for (const p of s.processes) assert.deepEqual(Object.keys(p).sort(),['cpu','name','pid','rss','vram']);
});
test('GPU parser handles unknown readings and zero fan speed', () => {
  assert.deepEqual(monitor.cards?.('0, RTX, 10, 500, 300, 1000, 40, N/A, 360, 0, 810\n'),
    [{index:0,name:'RTX',load:10,used:500,free:300,total:1000,temp:40,watts:null,limit:360,fan:0,clock:810}]);
});
test('compact status opens the registered panel and reports stale data', () => {
  const rows = {}, window = {__ModuleLoader__:{load(m){window.plugin=m;}}};
  if(existsSync(path('client.js'))) vm.runInNewContext(readFileSync(path('client.js'),'utf8'),{window,AbortController});
  let selected, state = {failed:true,history:[]};
  const react = {createElement:(tag,props,...children)=>({tag,props,children}),useSyncExternalStore:()=>state};
  window.plugin?.factory(()=>react).apply({effect:()=>{},layout:{selectPanel:id=>selected=id},locale:{bind:()=>k=>k},
    slots:{inject:(name,fn)=>fn(),register:(options,view)=>rows[options.name]={options,view}}});
  const strip=rows['conversation.composer.dock']?.view();
  assert.equal(strip?.tag,'button');
  assert.ok(JSON.stringify(strip.children).includes('failed'));
  strip.props.onClick();
  assert.equal(selected,rows.main.options.key);
  assert.equal(selected,rows['sidebar.panellist'].options.id);
});

test('fixed route rejects parameters and mutations and unregisters',async()=>{
  let route, cleanup, removed=false;
  monitor.apply({effect:fn=>cleanup=fn(),connection:{fetch:{register:r=>{route=r;return ()=>{removed=true;};}}}});
  const url='http://localhost'+route.path;
  assert.equal((await route.fetch(new Request(url+'?pid=1'))).status,400);
  assert.equal((await route.fetch(new Request(url,{method:'POST'}))).status,405);
  await cleanup();
  assert.equal(removed,true);
});

test('standalone package ships both entry points, sampler and locales',()=>{
  const pkg=JSON.parse(readFileSync(path('package.json')));
  for (const f of [...Object.values(pkg.exports),pkg.dsh.bundle.patch,'./sample.py']) {
    assert.ok(pkg.files.includes(f.slice(2)));
    for(const lang of ['en','zh']) assert.ok(existsSync(path(f.replace('*',lang))));
  }
});

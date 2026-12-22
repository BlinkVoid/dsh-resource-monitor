window.__ModuleLoader__.load({
  id: 'dsh-resource-monitor',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const id = 'dsh-resource-monitor';
    const en = {
      title:'Resources', back:'Back to chat', waiting:'Sampling…', failed:'No update · retrying', stale:'Last known values · retrying',
      offline:'Check system Python and psutil on the DSH host.', gpu:'GPU unavailable', free:'free', fan:'Fan', load:'Load',
      host:'Host', swap:'Swap', disk:'Root disk', read:'Disk read', write:'Disk write', down:'Received', up:'Sent',
      sensors:'Peak by sensor group', processes:'Processes', name:'Process', sort:'Sort by', lookup:'Filter by name or PID',
      hint:'CPU: 100% per logical core. VRAM: NVIDIA compute only. — means unavailable or not reported.',
      subset:'Showing a selection of high-usage processes.', missing:'No matching processes', high:'High usage', hot:'High GPU temperature',
      history:'Recent samples, oldest first',
    };
    const zh = {
      title:'资源', back:'返回聊天', waiting:'采样中…', failed:'未能更新 · 正在重试', stale:'上次读数 · 正在重试',
      offline:'请检查 DSH 主机上的系统 Python 和 psutil。', gpu:'GPU 不可用', free:'可用', fan:'风扇', load:'负载',
      host:'主机', swap:'交换空间', disk:'根分区', read:'磁盘读取', write:'磁盘写入', down:'接收', up:'发送',
      sensors:'各传感器组最高温度', processes:'进程', name:'进程名', sort:'排序依据', lookup:'按名称或 PID 筛选',
      hint:'每个逻辑核心计为 100%。显存仅含 NVIDIA 计算进程。— 表示不可用或未报告。',
      subset:'仅显示部分高占用进程。', missing:'无匹配进程', high:'占用过高', hot:'GPU 温度过高',
      history:'最近采样，按时间顺序排列',
    };
    const css = `
      .dcrm{overflow:auto;min-width:0;height:100%;flex:1;color:var(--dsw-alias-label-primary);font:inherit;font-variant-numeric:tabular-nums}
      .dcrm article{max-width:960px;margin:auto;padding:clamp(12px,3vw,32px)}
      .dcrm header,.dcrm .line{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}
      .dcrm h1{font-size:22px}.dcrm h2{font-size:16px;margin:0 0 12px}.dcrm p{color:var(--dsw-alias-label-secondary);margin:8px 0;font-size:13px}
      .dcrm section{padding:20px 0;border-top:1px solid var(--dsw-alias-border-l1)}
      .dcrm .metrics{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(175px,100%),1fr));gap:16px;margin:12px 0}
      .dcrm strong{display:block;font-size:18px;font-weight:550}.dcrm progress{width:100%;height:7px;accent-color:var(--dsw-alias-brand-primary)}
      .dcrm button,.dcrm input{font:inherit;color:inherit;max-width:100%;background:var(--dsw-alias-bg-layer-1);border:1px solid var(--dsw-alias-border-l2);border-radius:8px;padding:7px 10px}
      .dcrm button{cursor:pointer}.dcrm button:hover{background:var(--dsw-alias-bg-layer-2)}
      .dcrm table{width:100%;font-size:13px;white-space:nowrap;border-collapse:collapse}.dcrm td,.dcrm th{text-align:right;border-bottom:1px solid var(--dsw-alias-border-l1);padding:6px}
      .dcrm tr>:first-child{text-align:left}.dcrm th button{border:none}.dcrm .alert{color:var(--dsw-alias-state-warn-primary)}
    `;
    const unit = (n,suffix='%',digits=0) => Number.isFinite(n) ? n.toFixed(digits)+suffix : '—';
    const gb = n => unit(n==null ? null : n/1024,' GiB',1);
    const pct = (n,total) => n!=null && total>0 ? n*100/total : null;
    const memory = s => pct(s.ram.total-s.ram.available,s.ram.total);

    function apply(ctx) {
      ctx.effect(()=>ctx.locale.register(id,{en,zh}));
      const t = ctx.locale.bind(id);
      const listeners = new Set();
      let state = {history:[]}, timer, controller, disposed = false;
      function update(value) {
        state = value;
        for (const fn of listeners) fn();
      }
      async function refresh() {
        if (disposed || !listeners.size || document.hidden || controller) return;
        const request = controller = new AbortController();
        const timeout = setTimeout(()=>request.abort(),5500);
        try {
          const response = await fetch('api/dsh-resources/snapshot',{
            credentials:'same-origin',cache:'no-store',signal:request.signal,
          });
          if (!response.ok) throw Error();
          const data = await response.json();
          if (controller !== request) return;
          const point = {at:data.at,cpu:data.cpu,gpu:data.gpus[0]?.load,ram:memory(data)};
          const history = state.history.at(-1)?.at === data.at ? state.history : [...state.history.slice(-29),point];
          update({data,history});
        } catch {
          if (controller === request) update({...state,failed:true});
        } finally {
          clearTimeout(timeout);
          if (controller === request) {
            controller = null;
            timer = setTimeout(refresh,5000);
          }
        }
      }
      function stop() {
        clearTimeout(timer);
        controller?.abort();
        controller = null;
        if (state.data) state = {...state,failed:true};
      }
      function visibility() {
        if (document.hidden) { stop(); update(state); }
        else refresh();
      }
      ctx.effect(()=>{
        document.addEventListener('visibilitychange',visibility);
        return ()=>{ disposed=true; stop(); document.removeEventListener('visibilitychange',visibility); };
      });
      const subscribe = fn => {
        listeners.add(fn);
        if (listeners.size === 1) refresh();
        return ()=>{ listeners.delete(fn); if (!listeners.size) stop(); };
      };
      function useStats() {
        React.useSyncExternalStore(fn=>ctx.locale.subscribe(fn),()=>ctx.locale.getSnapshot());
        return React.useSyncExternalStore(subscribe,()=>state);
      }
      function status({data:s,failed}) {
        if (failed) return t(s?'stale':'failed');
        if (!s) return t('waiting');
        const high = [];
        if (memory(s)>=90) high.push('RAM');
        if (s.gpus.some(g=>pct(g.used,g.total)>=90)) high.push('VRAM');
        return [high.length ? t('high')+': '+high.join(', ') : '',s.gpus.some(g=>g.temp>=85)?t('hot'):''].filter(Boolean).join(' · ');
      }
      function Strip() {
        const result = useStats(), s = result.data, g = s?.gpus[0];
        return h('button',{type:'button',onClick:()=>ctx.layout.selectPanel(id),style:{fontSize:12,cursor:'pointer',color:'inherit',textAlign:'start',padding:'5px 0',fontVariantNumeric:'tabular-nums'}},
          [t('title'),status(result),s && !result.failed && (g ? `GPU ${unit(g.load)} · VRAM ${gb(g.free)} ${t('free')}`:t('gpu')),
           s && !result.failed && `CPU ${unit(s.cpu)} · RAM ${unit(memory(s))}`].filter(Boolean).join('  ·  '));
      }
      function metric(label,value,level) {
        return h('div',{key:label},label,h('strong',null,value),Number.isFinite(level) && h('progress',{'aria-label':label,max:100,value:level}));
      }
      function Processes({s}) {
        const [search,filter] = React.useState('');
        const [[key,dir],sort] = React.useState(['rss',-1]);
        const columns = {name:t('name'),pid:'PID',cpu:'CPU %',rss:'RAM MiB',vram:'VRAM MiB'};
        const rows = s.processes.filter(p=>`${p.name} ${p.pid}`.toLowerCase().includes(search.trim().toLowerCase()));
        rows.sort((a,b)=>{
          if (a[key]==null || b[key]==null) return Number(a[key]==null)-Number(b[key]==null);
          return dir*(key==='name'?a.name.localeCompare(b.name):a[key]-b[key]) || a.pid-b.pid;
        });
        const headings = Object.entries(columns).map(([k,label])=>h('th',{key:k,scope:'col',
          'aria-sort':key===k?(dir===1?'ascending':'descending'):undefined},h('button',{type:'button',
          'aria-description':t('sort'),onClick:()=>sort([k,key===k?-dir:k==='name'?1:-1])},label,key===k?(dir===1?' ↑':' ↓'):'')));
        const body = rows.map(row=>h('tr',{key:row.pid},Object.keys(columns).map(k=>h('td',{key:k},row[k]??'—'))));
        return h('section',null,h('div',{className:'line'},h('h2',null,t('processes'),' · ',rows.length,' / ',s.count),
          h('input',{type:'search','aria-label':t('lookup'),placeholder:t('lookup'),value:search,onChange:e=>filter(e.target.value)})),
          h('p',null,t('hint')),s.count>s.processes.length && h('p',null,t('subset')),
          h('div',{style:{overflowX:'auto'},tabIndex:0},h('table',{'aria-label':t('processes')},h('thead',null,h('tr',null,headings)),h('tbody',null,body))),
          !rows.length && h('p',null,t('missing')));
      }
      function Panel() {
        const result = useStats(), {data:s,history} = result;
        const message = status(result);
        return h('div',{className:'dcrm'},h('style',null,css),h('article',null,
          h('header',null,h('h1',null,t('title')),h('button',{type:'button',onClick:()=>ctx.layout.selectPanel(null)},t('back'))),
          h('div',{role:'status',className:'alert'},message),
          !s && result.failed && h('p',null,t('offline')),
          s && h('p',null,new Date(s.at).toLocaleString()),
          s && !s.gpus.length && h('h2',null,t('gpu')),
          s?.gpus.map(g=>h('section',{key:g.index},h('h2',null,`GPU ${g.index}  /  ${g.name}`),
            h('div',{className:'metrics'},metric(t('load'),unit(g.load),g.load),metric('VRAM',`${gb(g.used)} / ${gb(g.total)}`,pct(g.used,g.total)),
              metric(t('free'),gb(g.free)),metric('GPU °C',unit(g.temp,' °C'))),
            h('p',null,`${unit(g.watts,' W',1)} / ${unit(g.limit,' W')}  ·  ${t('fan')} ${unit(g.fan)}  ·  ${unit(g.clock,' MHz')}`))),
          s && h('section',null,h('h2',null,t('host')),
            h('div',{className:'metrics'},metric(`CPU × ${s.cores??'—'}`,unit(s.cpu,'%',1),s.cpu),
              metric('RAM',`${gb(s.ram.total-s.ram.available)} / ${gb(s.ram.total)}`,memory(s)),
              metric(t('swap'),s.swap.map(gb).join(' / '),pct(...s.swap)),metric(t('disk'),s.disk.map(gb).join(' / '),pct(...s.disk))),
            h('p',null,`RAM ${t('free')} ${gb(s.ram.available)}  ·  `,t('sensors'),': ',s.temps.map(([label,n])=>label+' '+unit(n,' °C',1)).join(' · ')||'—'),
            h('p',null,['read','write','down','up'].map((key,i)=>t(key)+' '+unit(s.rates[i],' MiB/s',2)).join(' · ')),
            h('p',null,t('history')),h('div',{className:'metrics'},['gpu','cpu','ram'].map(k=>h('div',{key:k},k.toUpperCase(),
              h('div',{'aria-hidden':true,style:{display:'flex',height:36,gap:2,alignItems:'end'}},history.map(p=>h('span',{key:p.at,title:unit(p[k]),style:{width:'3%',height:p[k]==null?0:`${Math.max(2,p[k])}%`,background:'var(--dsw-alias-brand-primary)'}}))))))),s && h(Processes,{s})));
      }
      function Icon({size}) {
        return h('svg',{width:size,height:size,viewBox:'0 0 24 24','aria-hidden':true},h('path',{d:'M4 19V10M9 19V4M14 19v-6M19 19V7',stroke:'currentColor',strokeWidth:2.5,strokeLinecap:'round'}));
      }
      const seat = (name,options,view)=>ctx.slots.inject(name,()=>ctx.slots.register({name,locale:id,...options},view));
      seat('main',{key:id},Panel);
      seat('sidebar.panellist',{id,order:44,label:()=>t('title')},Icon);
      seat('conversation.composer.dock',{id,order:6},Strip);
    }
    return {name:id,inject:['slots','locale','layout'],apply};
  },
});

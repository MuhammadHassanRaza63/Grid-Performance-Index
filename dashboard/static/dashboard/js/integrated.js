/* Integrated RCTO Central analytics. All displayed values are computed server-side from source workbooks. */
(function () {
  'use strict';
  const D = window.DATA || {}, M = D.meta || {}, MONTHS = M.months || [];
  const DATASETS = M.datasets || ['CPM', 'CRR', 'CRS', 'TAT'];
  const SUBS = M.subregions || [], TEAMS = M.teams || [];
  const C = {CPM:'#F0147F', CRR:'#14B870', CRS:'#7B61FF', TAT:'#FF9A1F',
    avail:'#14B870', ls:'#7B61FF', ofc:'#FF9A1F', oct:'#38BDF8'};
  const fmt = v => v == null ? '—' : Math.round(v).toLocaleString('en-US');
  const pct = v => v == null ? '—' : (v > 0 ? '+' : '') + Number(v).toFixed(1) + '%';
  const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  const dark = () => document.documentElement.getAttribute('data-theme') !== 'light';
  const instances = {};
  const base = (id, options) => {
    if (instances[id]) { try { instances[id].destroy(); } catch (_) {} }
    const el = document.getElementById(id);
    if (!el || !window.ApexCharts) return;
    const common = {
      chart:{height:el.clientHeight || 340, type:'bar', fontFamily:'Calibri, Segoe UI, Arial, sans-serif',
        foreColor:css('--muted') || '#8FA999', background:'transparent', toolbar:{show:true, tools:{download:true, selection:false, zoom:false, zoomin:false, zoomout:false, pan:false, reset:false}}},
      theme:{mode:dark()?'dark':'light'}, colors:[C.CPM,C.CRR,C.CRS,C.TAT],
      grid:{borderColor:css('--grid') || 'rgba(255,255,255,.08)', strokeDashArray:3},
      dataLabels:{enabled:false}, legend:{position:'top', labels:{colors:css('--ink-2') || '#C2D3C7'}, fontSize:'12px'},
      tooltip:{theme:dark()?'dark':'light'}, noData:{text:'No data available for this selection'}
    };
    instances[id] = new ApexCharts(el, Object.assign(common, options || {}));
    instances[id].render();
  };
  function kpis() {
    const k = D.kpis || {};
    const cards = [
      ['CPM complaints',fmt(k.CPM),'2026 Jan–Nov'], ['CRR records',fmt(k.CRR),'2026 Jan–Nov'],
      ['CRS records',fmt(k.CRS),'2026 Jan–Nov'], ['L-3 TAT records',fmt(k.TAT),'2026 Jan–Nov'],
      ['Oct availability',k.availability == null ? '—' : Number(k.availability).toFixed(2)+'%','Site average'],
      ['Oct load shedding',k.ls == null ? '—' : Number(k.ls).toFixed(2)+' h','Site average'],
      ['OFC events',fmt(k.ofc),'2026 Jan–'+(((D.network||{}).months||[]).slice(-1)[0]||'Nov')]
    ];
    document.getElementById('ib-kpis').innerHTML = cards.map(x =>
      `<div class="kpi"><div class="v">${x[1]}</div><div class="l">${x[0]} <small style="display:block;text-transform:none;letter-spacing:0;font-weight:500">${x[2]}</small></div></div>`
    ).join('');
    document.getElementById('ib-story').innerHTML =
      `<span class="chip"><i style="background:${C.CPM}"></i><span><b>4 complaint datasets</b> integrated</span></span>`+
      `<span class="chip"><i style="background:${C.avail}"></i><span><b>${fmt(k.sites)} sites source</b> · Jan 2025–Nov 2026</span></span>`+
      `<span class="chip"><i style="background:${C.ofc}"></i><span><b>OFC events</b> · 2025–2026 source</span></span>`;
  }
  function selected() {
    return {ds:document.getElementById('ib-dataset').value, mi:Number(document.getElementById('ib-month').value)};
  }
  function initFilters() {
    const m = document.getElementById('ib-month');
    m.innerHTML = MONTHS.map((x,i)=>`<option value="${i}" ${i===9?'selected':''}>${x} 2026</option>`).join('');
    document.getElementById('ib-dataset').addEventListener('change',()=>{drawSubregion();drawPeriodTeam();});
    m.addEventListener('change',drawSubregion);
  }
  function drawSubregion() {
    const {ds,mi} = selected(), month = MONTHS[mi];
    const names = SUBS;
    const vals = names.map(s => D.subregions[s].datasets[ds][mi]);
    const av = names.map(s => D.subregions[s].availability[mi]);
    const ls = names.map(s => D.subregions[s].ls[mi]);
    base('ib-subregion', {
      chart:{type:'line',height:360,stacked:false},
      series:[
        {name:ds+' complaints',type:'column',data:vals},
        {name:'Availability %',type:'line',data:av},
        {name:'Load shedding (h)',type:'line',data:ls}
      ],
      colors:[C[ds],C.avail,C.ls],
      stroke:{width:[0,3,3],curve:'smooth'},
      markers:{size:[0,5,5],strokeWidth:0},
      plotOptions:{bar:{columnWidth:'48%',borderRadius:5}},
      xaxis:{categories:names,labels:{rotate:0}},
      yaxis:[
        {seriesName:ds+' complaints',title:{text:'Complaints'},labels:{formatter:fmt}},
        {seriesName:'Availability %',opposite:true,min:0,max:100,title:{text:'Availability %'},labels:{formatter:v=>v.toFixed(0)+'%'}},
        {seriesName:'Load shedding (h)',show:false}
      ],
      title:{text:`${month} 2026 · ${ds} vs network availability and LS`,align:'left',style:{fontSize:'12px',fontWeight:600,color:css('--muted')}}
    });
    const sep = names.map(s=>D.subregions[s].datasets[ds][D.meta.months.length-2]);
    const oct = names.map(s=>D.subregions[s].datasets[ds][D.meta.months.length-1]);
    const mom = names.map((s,i)=>(oct[i] == null || !sep[i]) ? null : ((oct[i]-sep[i])*100/sep[i]));
    base('ib-mom',{
      chart:{type:'line',height:360},
      series:[{name:D.meta.months.slice(-2)[0]+' 2026',type:'column',data:sep},{name:D.meta.months.slice(-1)[0]+' 2026',type:'column',data:oct},{name:'MoM change',type:'line',data:mom}],
      colors:[C[ds]+'99',C[ds],C.oct],stroke:{width:[0,0,3],curve:'smooth'},
      markers:{size:[0,0,5]},plotOptions:{bar:{columnWidth:'55%',borderRadius:4}},
      xaxis:{categories:names},yaxis:[{title:{text:'Complaints'},labels:{formatter:fmt}},{opposite:true,title:{text:'MoM %'},labels:{formatter:v=>v.toFixed(0)+'%'}}],
      tooltip:{shared:true, y:{formatter:(v,ctx)=>ctx.seriesIndex===2?(v==null?'—':pct(v)):fmt(v)}}
    });
  }
  function drawTeams() {
    const t = D.teams || {};
    base('ib-team',{chart:{type:'bar',height:350},series:DATASETS.map(ds=>({name:ds,data:TEAMS.map(team=>(t.totals[ds]||[])[Number(team.slice(1))-1]||0)})),
      colors:DATASETS.map(x=>C[x]),plotOptions:{bar:{horizontal:false,columnWidth:'54%',borderRadius:4}},xaxis:{categories:TEAMS},yaxis:{labels:{formatter:fmt}},
      tooltip:{shared:true,intersect:false}});
    const matrix = DATASETS.map(a=>({name:a,data:DATASETS.map(b=>({x:b,y:t.correlation?.[a]?.[b]}))}));
    base('ib-team-corr',{chart:{type:'heatmap',height:350},series:matrix,plotOptions:{heatmap:{radius:3,shadeIntensity:.55,colorScale:{ranges:[
      {from:-1,to:-.5,color:'#E34B65',name:'Negative'},{from:-.499,to:.499,color:'#64748B',name:'Weak'},{from:.5,to:1,color:'#14B870',name:'Positive'}]}}},
      dataLabels:{enabled:true,formatter:v=>v==null?'':Number(v).toFixed(2),style:{colors:['#fff']}},
      xaxis:{labels:{rotate:0}},legend:{show:false},tooltip:{y:{formatter:v=>v==null?'Not enough data':Number(v).toFixed(3)}}});
  }
  function drawPeriodDatasets() {
    const P = D.period_comparison || {}, periods = P.periods || [];
    base('ib-period-datasets', {chart:{type:'bar',height:360},
      series:DATASETS.map(ds=>({name:ds,data:(P.datasets?.[ds]||[])})),
      colors:DATASETS.map(ds=>C[ds]),plotOptions:{bar:{columnWidth:'52%',borderRadius:5}},
      xaxis:{categories:periods.map(p=>p.label),labels:{rotate:0}},yaxis:{title:{text:'Average tickets / month'},labels:{formatter:fmt}},
      tooltip:{shared:true,intersect:false,y:{formatter:v=>v==null?'Unavailable':fmt(v)+' tickets / month'}}});
  }
  function drawPeriodTeam() {
    const P = D.period_comparison || {}, periods = P.periods || [], ds = selected().ds;
    const teams = TEAMS;
    base('ib-period-team', {chart:{type:'bar',height:360},
      series:periods.map((p,i)=>({name:p.label,data:teams.map(t=>P.teams?.[ds]?.[t]?.[i] ?? null)})),
      colors:['#2F6BFF','#00B8A9',C.oct],plotOptions:{bar:{columnWidth:'58%',borderRadius:4}},
      xaxis:{categories:teams},yaxis:{title:{text:'Average tickets / month'},labels:{formatter:fmt}},
      tooltip:{shared:true,intersect:false,y:{formatter:v=>v==null?'Unavailable':fmt(v)+' / month'}}});
  }
  function drawPeriodGrid() {
    const P = D.period_comparison || {}, G = P.grids || {}, periods = P.periods || [], grids = G.labels || [];
    const makeSeries = key => periods.map((p,i)=>({name:p.label,data:grids.map(g=>G[key]?.[g]?.[i] ?? null)}));
    base('ib-period-grid-complaints',{chart:{type:'bar',height:390},series:makeSeries('complaints'),
      colors:['#2F6BFF','#00B8A9',C.oct],plotOptions:{bar:{columnWidth:'58%',borderRadius:4}},
      xaxis:{categories:grids,labels:{rotate:-25}},yaxis:{title:{text:'CPM complaints / month'},labels:{formatter:fmt}},
      tooltip:{shared:true,intersect:false,y:{formatter:v=>v==null?'Unavailable':fmt(v)+' / month'}}});
    base('ib-period-grid-avail',{chart:{type:'bar',height:360},series:makeSeries('availability'),
      colors:['#2F6BFF','#00B8A9',C.oct],plotOptions:{bar:{columnWidth:'58%',borderRadius:4}},
      xaxis:{categories:grids,labels:{rotate:-25}},yaxis:{min:0,max:100,title:{text:'Availability %'},labels:{formatter:v=>v.toFixed(1)+'%'}},
      tooltip:{shared:true,intersect:false,y:{formatter:v=>v==null?'Unavailable':Number(v).toFixed(2)+'%'}}});
    base('ib-period-grid-ls',{chart:{type:'bar',height:360},series:makeSeries('ls'),
      colors:['#2F6BFF','#00B8A9',C.oct],plotOptions:{bar:{columnWidth:'58%',borderRadius:4}},
      xaxis:{categories:grids,labels:{rotate:-25}},yaxis:{min:0,title:{text:'Load shedding hours'},labels:{formatter:v=>Number(v).toFixed(1)}},
      tooltip:{shared:true,intersect:false,y:{formatter:v=>v==null?'Unavailable':Number(v).toFixed(2)+' hours'}}});
  }
  function drawPeriodNetwork() {
    const P = D.period_comparison || {}, N = P.network || {}, periods = P.periods || [];
    base('ib-period-network',{chart:{type:'line',height:350},series:[
      {name:'CPM complaints / month',type:'column',data:N.cpm_per_month||[]},
      {name:'Availability %',type:'line',data:N.availability||[]},
      {name:'Load shedding hours',type:'line',data:N.ls||[]}
    ],colors:[C.CPM,C.avail,C.ls],stroke:{width:[0,3,3],curve:'smooth'},markers:{size:[0,5,5]},
      plotOptions:{bar:{columnWidth:'42%',borderRadius:5}},xaxis:{categories:periods.map(p=>p.label)},
      yaxis:[{seriesName:'CPM complaints / month',title:{text:'Complaints / month'},labels:{formatter:fmt}},
        {seriesName:'Availability %',opposite:true,min:0,max:100,title:{text:'Availability %'},labels:{formatter:v=>v.toFixed(0)+'%'}},
        {seriesName:'Load shedding hours',show:false}],legend:{position:'top'},tooltip:{shared:true,intersect:false}});
  }
  function drawQ3() {
    DATASETS.forEach(ds=>{
      const q = D.q3_oct?.[ds] || {};
      base('ib-q3-'+ds.toLowerCase(),{
        chart:{type:'line',height:340},
        series:[
          {name:'July',type:'column',data:q.jul||[]},
          {name:'August',type:'column',data:q.aug||[]},
          {name:'September',type:'column',data:q.sep||[]},
          {name:'October',type:'line',data:q.oct||[]}
        ],
        colors:['#2F6BFF','#00B8A9','#8B5CF6',C.oct],
        stroke:{width:[0,0,0,3],curve:'smooth'},markers:{size:[0,0,0,5]},
        plotOptions:{bar:{columnWidth:'58%',borderRadius:3}},
        xaxis:{categories:q.categories||[],labels:{rotate:-25,trim:true,hideOverlappingLabels:true}},
        yaxis:{labels:{formatter:fmt}},legend:{position:'top',fontSize:'11px'}
      });
    });
  }
  function drawMonthly() {
    const m = D.monthly || {}, n = D.network || {};
    base('ib-monthly',{chart:{type:'line',height:370},series:DATASETS.map(ds=>({name:ds,data:m[ds]||[]})),
      colors:DATASETS.map(ds=>C[ds]),stroke:{curve:'smooth',width:3},markers:{size:4},
      xaxis:{categories:MONTHS.map(m=>m+' 2026')},yaxis:{labels:{formatter:fmt}},tooltip:{shared:true,intersect:false}});
    const rows = DATASETS, cols = ['Availability %','Load shedding (h)','OFC events','OFC duration (min)'];
    const cor = D.correlation || {};
    const heat = rows.map(a=>({name:a,data:cols.map(b=>({x:b,y:cor[a]?.[b]}))}));
    base('ib-correlation',{chart:{type:'heatmap',height:350},series:heat,plotOptions:{heatmap:{radius:3,shadeIntensity:.55,colorScale:{ranges:[
      {from:-1,to:-.5,color:'#E34B65',name:'Negative'},{from:-.499,to:.499,color:'#64748B',name:'Weak'},{from:.5,to:1,color:'#14B870',name:'Positive'}]}}},
      dataLabels:{enabled:true,formatter:v=>v==null?'—':Number(v).toFixed(2),style:{colors:['#fff']}},
      xaxis:{labels:{rotate:-35,style:{fontSize:'10px'}}},legend:{show:false},
      tooltip:{y:{formatter:v=>v==null?'Not enough data':Number(v).toFixed(3)}}});
    base('ib-network',{chart:{type:'line',height:320},series:[
      {name:'Availability %',data:n.availability||[]},{name:'Load shedding (h)',data:n.ls||[]},
      {name:'OFC events',data:n.ofc||[]},{name:'OFC duration (min)',data:n.ofc_duration||[]}
    ],colors:[C.avail,C.ls,C.ofc,'#38BDF8'],stroke:{curve:'smooth',width:3},markers:{size:4},
      xaxis:{categories:n.months||MONTHS},yaxis:[
        {seriesName:'Availability %',min:0,max:100,title:{text:'Availability %'}},
        {seriesName:'Load shedding (h)',show:false},
        {seriesName:'OFC events',opposite:true,title:{text:'OFC events'},labels:{formatter:fmt}},
        {seriesName:'OFC duration (min)',show:false}
      ],legend:{position:'top'}});
  }
  function render() { kpis(); initFilters(); drawSubregion(); drawTeams(); drawPeriodDatasets(); drawPeriodTeam(); drawPeriodGrid(); drawPeriodNetwork(); drawQ3(); drawMonthly(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded',render); else render();
  window.addEventListener('resize',()=>Object.values(instances).forEach(c=>{try{c.resize();}catch(_){}}));
  document.addEventListener('themechange',()=>{Object.keys(instances).forEach(id=>{try{instances[id].destroy();}catch(_){}});Object.keys(instances).forEach(k=>delete instances[k]);drawSubregion();drawTeams();drawPeriodDatasets();drawPeriodTeam();drawPeriodGrid();drawPeriodNetwork();drawQ3();drawMonthly();});
})();

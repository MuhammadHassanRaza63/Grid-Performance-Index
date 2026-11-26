(function(){
  function mount(root, data) {
    if (!root) return;
    if (!data || !Array.isArray(data.sites) || !Array.isArray(data.complaints) || !Array.isArray(data.fcEvents)) {
      root.innerHTML = '<div class="empty-note">Customer Complaints data could not be initialized. Check that spatial_dashboard_data.js is being served by Django static files.</div>';
      return;
    }
    const D = data;
    root.innerHTML = `<div class="spatial-page" id="spatialDashboard">
  <header class="spatial-heading"><div><h2>Customer Complaints &amp; OFC</h2><p>Geographic visibility of customer complaints, fiber cuts and grid-level incident exposure</p></div><span class="spatial-context"><i></i><span id="sourceLine">Local workbook data · offline view</span></span></header>
  <section class="spatial-filters">
    <div class="spatial-filter"><label>Sub-Region</label><select id="subregion"><option value="All">All</option></select></div>
    <div class="spatial-filter"><label>District</label><select id="district"><option value="All">All districts</option></select></div>
    <div class="spatial-filter"><label>Grid</label><select id="grid"><option value="All">All grids</option></select></div>
    <div class="spatial-filter"><label>Month</label><select id="month"></select></div>
    <div class="spatial-filter"><label>FC Year</label><select id="year"><option>2026</option><option>2025</option></select></div>
    <div class="spatial-filter"><label>FC Type</label><select id="fctype"><option value="All">All FC types</option><option value="OFC">OFC</option><option value="NON-OFC">Non-OFC</option><option value="RCA Not Mentioned">RCA not mentioned</option></select></div>
    <button class="spatial-reset" id="reset" type="button">Reset filters</button>
  </section>
  <section class="spatial-kpis">
    <article class="spatial-kpi"><div class="label">Mapped Grid Sites</div><div class="value" id="kSites">—</div><div class="sub">Tracker sites with coordinates</div></article>
    <article class="spatial-kpi red"><div class="label">Customer Complaints</div><div class="value" id="kComplaints">—</div><div class="sub" id="kComplaintSub">CPM tickets · matched to Tracker sites</div></article>
    <article class="spatial-kpi orange"><div class="label">Unique FC Tickets</div><div class="value" id="kFC">—</div><div class="sub" id="kFCSub">Selected year and month</div></article>
    <article class="spatial-kpi blue"><div class="label">Sites with Complaints</div><div class="value" id="kComplaintSites">—</div><div class="sub">Complaint site IDs joined to Tracker</div></article>
    <article class="spatial-kpi purple"><div class="label">Sites linked to FC</div><div class="value" id="kFCSites">—</div><div class="sub">FC tickets with matched Tracker endpoints</div></article>
  </section>
  <section class="spatial-content">
    <article class="spatial-panel spatial-map-panel">
      <div class="spatial-panel-head">
        <div><h2>Central Region · Geographic Grid &amp; Incident Map</h2><small id="mapSubtitle">Site coordinates from Grid Tracker · choose layers and filters</small></div>
        <div class="spatial-map-toolbar">
          <label class="spatial-toggle"><input type="checkbox" id="showSites" checked> Grid sites</label>
          <label class="spatial-toggle"><input type="checkbox" id="showComplaints" checked> Complaints</label>
          <label class="spatial-toggle"><input type="checkbox" id="showFC" checked> FC endpoints</label>
          <label class="spatial-toggle"><input type="checkbox" id="showLinks"> FC links</label>
        </div>
      </div>
      <div class="spatial-map-wrap"><canvas id="map" width="1200" height="680"></canvas><div class="spatial-detail" id="detail"></div></div>
      <div class="spatial-map-foot">
        <div class="spatial-legend">
          <span><i class="spatial-dot" style="background:#23964c"></i> Grid site</span>
          <span><i class="spatial-ring"></i> Customer complaint site</span>
          <span><i class="spatial-diamond"></i> FC-linked site</span>
          <span><i class="spatial-dot" style="background:#e44854"></i> High complaint volume</span>
          <span><i class="spatial-dot" style="background:#ed8a22"></i> OFC / Non-OFC incident</span>
        </div>
        <span class="spatial-map-note">Actual Tracker latitude / longitude · no external map tiles or API</span>
      </div>
    </article>
    <div class="spatial-side">
      <article class="spatial-panel">
        <div class="spatial-panel-head"><div><h2>District complaint concentration</h2><small>Top districts · selected month</small></div></div>
        <div class="spatial-rankings" id="districtRanks"></div>
      </article>
      <article class="spatial-panel">
        <div class="spatial-panel-head"><div><h2>Grid-wise incident footprint</h2><small>Complaints + FC-linked tickets</small></div></div>
        <div class="spatial-grid-list" id="gridRanks"></div>
      </article>
    </div>
  </section>
  <section class="spatial-panel spatial-bottom">
    <div class="spatial-panel-head">
      <div><h2>Site-level incident register</h2><small id="tableSubtitle">Select a site on the map or search below to inspect its incident footprint</small></div>
      <div class="spatial-table-tools"><input id="search" class="spatial-search" placeholder="Search site / district / grid"><button class="spatial-reset" id="csv" type="button">Export CSV</button></div>
    </div>
    <div class="spatial-table-scroll"><table><thead><tr><th>Site ID</th><th>Sub-Region</th><th>District</th><th>Grid</th><th class="num">Complaints</th><th class="num">FC Tickets</th><th>Terrain</th><th>Site Class</th><th>Map Status</th></tr></thead><tbody id="siteRows"></tbody></table></div>
  </section>
  <div class="spatial-footer"><span>Source files: Grid Tracker · Central-RCTO CPM · OFC Breaks Detail 2025–2026 · offline data</span><span id="dataQuality"></span><span>CPM unmatched site IDs are excluded from mapped site counts; FC counts include matched Tracker endpoints only.</span></div>
</div>`;
    const siteById=new Map(D.sites.map(s=>[String(s.site),s]));
const complaintMap=new Map(), fcMap=new Map();
const months=["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
const $=id=>root.querySelector("#"+id);
const fmt=n=>Number(n||0).toLocaleString("en-US");
const key=(s,m)=>`${s}|${m}`;
for(const r of D.complaints){complaintMap.set(key(r.site,r.month),r.complaints)}
for(const r of D.fcSite){const k=`${r.site}|${r.year}|${r.month}|${r.fc_type}`;fcMap.set(k,r.fc_events)}
function unique(a){return [...new Set(a.filter(x=>x&&x!=="nan"&&x!=="None"))].sort((x,y)=>String(x).localeCompare(String(y),undefined,{numeric:true}))}
function fillSelect(id,vals,first){const el=$(id),old=el.value;el.innerHTML=`<option value="All">${first}</option>`+vals.map(v=>`<option value="${String(v).replaceAll('"','&quot;')}">${v}</option>`).join("");if(vals.includes(old))el.value=old}
fillSelect("subregion",unique(D.sites.map(s=>s.subregion)),"All sub-regions");
$("month").innerHTML=months.map((m,i)=>`<option value="${i+1}" ${i===9?"selected":""}>${m}-26</option>`).join("");
function refreshDependent(){
 const sr=$("subregion").value;
 const scoped=D.sites.filter(s=>sr==="All"||s.subregion===sr);
 fillSelect("district",unique(scoped.map(s=>s.district)),"All districts");
 const ds=$("district").value;
 const scoped2=scoped.filter(s=>ds==="All"||s.district===ds);
 fillSelect("grid",unique(scoped2.map(s=>s.grid)),"All grids");
}
function getState(){
 const sr=$("subregion").value,ds=$("district").value,g=$("grid").value,m=+$("month").value,y=+$("year").value,ft=$("fctype").value;
 const sites=D.sites.filter(s=>(sr==="All"||s.subregion===sr)&&(ds==="All"||s.district===ds)&&(g==="All"||s.grid===g));
 const ids=new Set(sites.map(s=>String(s.site)));
 const complaints=new Map();let complaintTotal=0;
 for(const s of sites){const n=complaintMap.get(key(String(s.site),m))||0;if(n){complaints.set(String(s.site),n);complaintTotal+=n}}
 const events=D.fcEvents.filter(e=>e.year===y&&e.month===m&&(ft==="All"||(ft==="OFC"&&String(e.type).trim().toUpperCase()==="OFC")||(ft==="NON-OFC"&&["NON OFC","NON-OFC"].includes(String(e.type).trim().toUpperCase()))||(ft==="RCA Not Mentioned"&&String(e.type).trim().toUpperCase()==="RCA NOT MENTIONED"))&&e.sites.some(id=>ids.has(String(id))));
 const fcCounts=new Map();for(const e of events){for(const id of e.sites){if(ids.has(String(id)))fcCounts.set(String(id),(fcCounts.get(String(id))||0)+1)}}
 return {sites,ids,complaints,complaintTotal,events,fcCounts,m,y,ft};
}
let currentState=null, selectedSite=null, visibleRows=[];
function render(){
 refreshDependent();
 const st=getState();currentState=st;
 $("kSites").textContent=fmt(st.sites.length);
 $("kComplaints").textContent=fmt(st.complaintTotal);
 $("kFC").textContent=fmt(st.events.length);
 $("kComplaintSites").textContent=fmt(st.complaints.size);
 $("kFCSites").textContent=fmt(st.fcCounts.size);
 $("kComplaintSub").textContent=`CPM tickets · ${months[st.m-1]} 2026`;
 $("kFCSub").textContent=`Unique tickets · ${months[st.m-1]} ${st.y}`;
 $("mapSubtitle").textContent=`${fmt(st.sites.length)} filtered sites · ${fmt(st.complaintTotal)} complaints · ${fmt(st.events.length)} unique FC tickets`;
 renderMap(st);renderRanks(st);renderTable(st);
}
function mapPoint(s,w,h,pad){return {x:pad+(s.lon-68.2)/(76.8-68.2)*(w-pad*2),y:h-pad-(s.lat-27.2)/(35.8-27.2)*(h-pad*2)}}
function renderMap(st){
 const c=$("map"),ctx=c.getContext("2d"),w=c.width,h=c.height,pad=58;
 ctx.clearRect(0,0,w,h);const dark=document.documentElement.dataset.theme==="dark";
 ctx.fillStyle=dark?"#101c29":"#f9fcf7";ctx.fillRect(0,0,w,h);
 // geographic coordinate grid
 ctx.strokeStyle=dark?"#2a3a4a":"#e5eee3";ctx.lineWidth=1;ctx.setLineDash([3,7]);
 for(let lon=69;lon<=76;lon++){let x=pad+(lon-68.2)/(76.8-68.2)*(w-pad*2);ctx.beginPath();ctx.moveTo(x,18);ctx.lineTo(x,h-pad);ctx.stroke();ctx.fillStyle=dark?"#8fa2b6":"#819186";ctx.font="12px Segoe UI";ctx.fillText(lon+"°E",x-15,h-23)}
 for(let lat=28;lat<=35;lat++){let y=h-pad-(lat-27.2)/(35.8-27.2)*(h-pad*2);ctx.beginPath();ctx.moveTo(pad,y);ctx.lineTo(w-18,y);ctx.stroke();ctx.fillStyle="#819186";ctx.fillText(lat+"°N",8,y+4)}
 ctx.setLineDash([]);
 // subtle coordinate frame
 ctx.strokeStyle=dark?"#435467":"#cadbc7";ctx.strokeRect(pad,18,w-pad-18,h-pad-18);
 // fiber link segments
 if($("showLinks").checked&&$("showFC").checked){
  ctx.lineWidth=1.1;ctx.strokeStyle="#e49a4b35";
  for(const e of st.events){if(e.sites.length>=2){const a=siteById.get(String(e.sites[0])),b=siteById.get(String(e.sites[1]));if(a&&b&&st.ids.has(String(a.site))&&st.ids.has(String(b.site))){const p1=mapPoint(a,w,h,pad),p2=mapPoint(b,w,h,pad);ctx.beginPath();ctx.moveTo(p1.x,p1.y);ctx.lineTo(p2.x,p2.y);ctx.stroke()}}}
 }
 // base site layer
 if($("showSites").checked){ctx.fillStyle="#24964d55";for(const s of st.sites){const p=mapPoint(s,w,h,pad);ctx.beginPath();ctx.arc(p.x,p.y,2.1,0,Math.PI*2);ctx.fill()}}
 // complaints bubbles
 if($("showComplaints").checked){
  for(const [id,n] of st.complaints){const s=siteById.get(id);if(!s)continue;const p=mapPoint(s,w,h,pad),r=Math.min(12,4+Math.sqrt(n)*2.1);ctx.beginPath();ctx.arc(p.x,p.y,r,0,Math.PI*2);ctx.fillStyle=n>=5?"#e44854b8":"#ef777f99";ctx.fill();ctx.lineWidth=1.6;ctx.strokeStyle=n>=5?"#c92f40":"#e44854";ctx.stroke()}
 }
 // FC endpoint diamonds
 if($("showFC").checked){
  for(const [id,n] of st.fcCounts){const s=siteById.get(id);if(!s)continue;const p=mapPoint(s,w,h,pad),r=Math.min(8,3+Math.sqrt(n)*.65);ctx.save();ctx.translate(p.x,p.y);ctx.rotate(Math.PI/4);ctx.fillStyle="#ee9228";ctx.strokeStyle="#bd6b14";ctx.lineWidth=1;ctx.fillRect(-r,-r,r*2,r*2);ctx.strokeRect(-r,-r,r*2,r*2);ctx.restore()}
 }
 // selected site highlight
 if(selectedSite&&st.ids.has(String(selectedSite))){const s=siteById.get(String(selectedSite));if(s){const p=mapPoint(s,w,h,pad);ctx.beginPath();ctx.arc(p.x,p.y,13,0,Math.PI*2);ctx.strokeStyle=dark?"#e6eef7":"#172e21";ctx.lineWidth=2.4;ctx.stroke()}}
 // title / scale note
 ctx.fillStyle=dark?"#a8b6c5":"#607468";ctx.font="11px Segoe UI";ctx.fillText("Longitude / Latitude · Central Region site coordinate plot",pad,14);
}
function renderRanks(st){
 const dist=new Map(),grid=new Map();
 for(const s of st.sites){const d=s.district||"Unspecified",g=s.grid||"Unspecified";if(!dist.has(d))dist.set(d,{c:0,fc:0});if(!grid.has(g))grid.set(g,{c:0,fc:0});const n=st.complaints.get(String(s.site))||0,f=st.fcCounts.get(String(s.site))||0;dist.get(d).c+=n;dist.get(d).fc+=f;grid.get(g).c+=n;grid.get(g).fc+=f}
 const top=[...dist.entries()].sort((a,b)=>b[1].c-a[1].c).slice(0,7),max=Math.max(1,...top.map(x=>x[1].c));
 $("districtRanks").innerHTML=top.map(([name,v])=>`<div class="spatial-rankrow"><span class="name">${name}</span><span class="spatial-bar"><i style="width:${v.c/max*100}%"></i></span><b>${fmt(v.c)}</b></div>`).join("")||'<div class="map-note">No complaint records for this selection.</div>';
 const tg=[...grid.entries()].sort((a,b)=>(b[1].c+b[1].fc)-(a[1].c+a[1].fc)).slice(0,7),mx=Math.max(1,...tg.map(x=>x[1].c+x[1].fc));
 $("gridRanks").innerHTML=tg.map(([name,v])=>`<div class="spatial-gridrow"><span class="name">${name}</span><span class="spatial-bar"><i style="width:${(v.c+v.fc)/mx*100}%"></i></span><b>${fmt(v.c+v.fc)}</b></div>`).join("")||'<div class="map-note">No grid incidents for this selection.</div>';
}
function renderTable(st){
 const q=$("search").value.trim().toLowerCase();
 const rows=st.sites.map(s=>({s,c:st.complaints.get(String(s.site))||0,f:st.fcCounts.get(String(s.site))||0}))
 .filter(x=>!q||[x.s.site,x.s.district,x.s.grid,x.s.subregion].join(" ").toLowerCase().includes(q))
 .sort((a,b)=>(b.c+b.f)-(a.c+a.f)||String(a.s.site).localeCompare(String(b.s.site),undefined,{numeric:true})).slice(0,250);
 visibleRows=rows;
 $("siteRows").innerHTML=rows.map(x=>{const status=x.c>=5?"Repeat complaint":x.c>0?"Complaint":x.f>0?"FC linked":"Mapped";const cls=x.c>=5?"bad":x.c>0?"warn":x.f>0?"warn":"";return `<tr data-site="${x.s.site}"><td><b>${x.s.site}</b></td><td>${x.s.subregion}</td><td>${x.s.district}</td><td>${x.s.grid}</td><td class="num">${fmt(x.c)}</td><td class="num">${fmt(x.f)}</td><td>${x.s.terrain}</td><td>${x.s.site_class}</td><td><span class="spatial-tag ${cls}">${status}</span></td></tr>`}).join("");
 $("tableSubtitle").textContent=`Showing ${fmt(rows.length)} of ${fmt(st.sites.length)} filtered sites · sorted by complaint + FC footprint`;
 root.querySelectorAll("#siteRows tr").forEach(tr=>tr.addEventListener("click",()=>selectSite(tr.dataset.site)));
}
function selectSite(id){
 selectedSite=String(id);const s=siteById.get(selectedSite);if(!s)return;const st=currentState;
 const c=st.complaints.get(selectedSite)||0,f=st.fcCounts.get(selectedSite)||0;
 const detail=$("detail");detail.style.display="block";detail.innerHTML=`<strong>Site ${s.site}</strong><div class="muted">${s.subregion} · ${s.grid} · ${s.district}</div><div class="detail-grid"><div><span>Complaints</span><b>${fmt(c)}</b></div><div><span>FC tickets</span><b>${fmt(f)}</b></div><div><span>Terrain</span><b>${s.terrain||"—"}</b></div><div><span>Technology</span><b>${s.technology||"—"}</b></div></div>`;
 const rect=$("map").getBoundingClientRect();detail.style.left=Math.min(rect.width-235,rect.width*.52)+"px";detail.style.top="12px";
 renderMap(st);
}
$("map").addEventListener("click",ev=>{
 const rect=$("map").getBoundingClientRect(),x=(ev.clientX-rect.left)/rect.width* $("map").width,y=(ev.clientY-rect.top)/rect.height* $("map").height;
 let best=null,bd=Infinity;for(const s of currentState.sites){const p=mapPoint(s,$("map").width,$("map").height,58),d=(p.x-x)**2+(p.y-y)**2;if(d<bd){bd=d;best=s}}
 if(best&&bd<18**2)selectSite(best.site);else $("detail").style.display="none";
});
["subregion","district","grid","month","year","fctype"].forEach(id=>$(id).addEventListener("change",()=>{selectedSite=null;$("detail").style.display="none";render()}));
["showSites","showComplaints","showFC","showLinks"].forEach(id=>$(id).addEventListener("change",()=>renderMap(currentState)));
$("search").addEventListener("input",()=>renderTable(currentState));
$("reset").addEventListener("click",()=>{$("subregion").value="All";refreshDependent();$("district").value="All";refreshDependent();$("grid").value="All";$("month").value="10";$("year").value="2026";$("fctype").value="All";$("showSites").checked=true;$("showComplaints").checked=true;$("showFC").checked=true;$("showLinks").checked=false;$("search").value="";selectedSite=null;$("detail").style.display="none";render()});
$("csv").addEventListener("click",()=>{const header=["Site ID","Sub-Region","District","Grid","Complaints","FC Tickets","Terrain","Site Class"];const lines=[header.join(",")];for(const x of visibleRows){const vals=[x.s.site,x.s.subregion,x.s.district,x.s.grid,x.c,x.f,x.s.terrain,x.s.site_class];lines.push(vals.map(v=>`"${String(v??"").replaceAll('"','""')}"`).join(","))}const blob=new Blob([lines.join("\n")],{type:"text/csv;charset=utf-8"});const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download="GPI_Spatial_Site_Incident_Register.csv";a.click();URL.revokeObjectURL(a.href)});
$("dataQuality").textContent=`${fmt(D.stats.sites)} Tracker sites · ${fmt(D.stats.complaints)} CPM records · ${fmt(D.stats.fc_unique)} unique FC tickets`;
$("sourceLine").textContent=`${fmt(D.stats.sites)} site coordinates · ${D.stats.districts} districts · local workbook data`;
render();
  }
  window.SpatialDashboard = { mount };
})();

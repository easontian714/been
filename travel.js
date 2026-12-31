// Trips are read from three sources. Only the planner's own table is writable here.
const travel = (() => {
  const id = name => document.getElementById(name);
  const dialog = id('trip-editor');
  const form = id('trip-form');
  const fields = 'id,country,cities,start_date,end_date,month_only,note,revision,origin_key,missing_date';
  const pad = n => String(n).padStart(2, '0');
  const today = () => {
    const d = new Date();
    return [d.getFullYear(), pad(d.getMonth()+1), pad(d.getDate())].join('-');
  };
  // UTC arithmetic on calendar dates avoids DST offsets when travelling.
  const iso = d => d.toISOString().slice(0,10);
  const shift = (s, n) => iso(new Date(Date.parse(s) + n * 86400000));
  const ym = s => s.slice(0,7);
  const first = s => ym(s) + '-01';
  const moveMonth = (s, n) => iso(new Date(Date.UTC(+s.slice(0,4), +s.slice(5,7)-1+n, 1)));
  const last = s => shift(moveMonth(s,1),-1);
  const monday = s => shift(s, -((new Date(s).getUTCDay()+6)%7));
  const month = s => Number(s.slice(5,7)) + '月';
  const day = s => month(s) + Number(s.slice(8)) + '日';
  const year = s => s.slice(0,4) + '年';
  const days = (a,b) => (Date.parse(b)-Date.parse(a))/86400000 + 1;
  const overlap = (t,a,b) => t.start <= b && t.end >= a;
  const weekday = ['一','二','三','四','五','六','日'];
  let page, cursor, scale, filter, plans, imported, trips, editing, busy, loadId = 0;
  let hasLoaded, readError, statsMonth;
  function el(tag, cls, text) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text != null) node.textContent = text;
    return node;
  }
  function button(text, cls, click, title) {
    const node = el('button',cls,text);
    node.type = 'button';
    node.onclick = click;
    if (title) node.title = node.ariaLabel = title;
    return node;
  }
  function link(text, href) {
    const a = el('a','',text);
    a.href = href;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    return a;
  }
  function range(t, withYear = false) {
    const show = t.rough ? month : day;
    const prefix = withYear || year(t.start)!==year(t.end) ? year(t.start) : '';
    if (t.single && !t.rough) return prefix + show(t.start) + t.single;
    if (t.start===t.end || (t.rough && ym(t.start)===ym(t.end))) return prefix + show(t.start);
    return prefix + show(t.start) + ' 至 ' + (year(t.start)!==year(t.end) ? year(t.end) : '') + show(t.end);
  }
  function title(t) {
    return [t.country, ...(t.cities || [])].join(' · ');
  }
  function status(t) {
    if (t.end < today()) return '已结束';
    return t.rough || t.start > today() ? '计划中' : '行程中';
  }
  function normalize(row, source) {
    const start = row.start_date || row.depart_uk_date || row.start || row.end;
    const end = row.end_date || row.return_uk_date || row.end || start;
    const rough = row.month_only || start.length===7;
    const name = row.country.trim().toLowerCase();
    const place = places.find(p => [p.name,p.en,p.code,...(p.aliases || [])].some(s=>s.toLowerCase()===name));
    const single=row.missing_date==='start' ? ' 返回' : row.missing_date==='end' ? ' 出发' : '';
    return {...row, source, code:place?.code, single, rough, start:rough?first(start):start, end:rough?last(end):end};
  }
  // The ILR app re-inserts its rows on save, so its IDs aren't stable.
  // Use the original dates even after a Been copy moves to a new month.
  function sourceKey(t) {
    const place=t.code || t.country.trim().toLowerCase();
    return JSON.stringify([place,t.start,t.end,t.rough]);
  }
  function mapTrip(code,visit) {
    const t=normalize({...visit,country:byCode.get(code).name},'map');
    t.missing_date=!visit.start ? 'start' : !visit.end ? 'end' : null;
    t.single=t.missing_date==='start' ? ' 返回' : t.missing_date==='end' ? ' 出发' : '';
    return t;
  }
  const copies=new Map();
  let priorPlaces=[];
  const isHome=code=>priorPlaces.some(p=>p.code===code && p.is_home);
  function covered(code,v) {
    return (v.start || v.end) && copies.has(sourceKey(mapTrip(code,v)));
  }
  // Edited visits are shown as editable Been trips in the map dialog.
  // Keep their original footprint dates intact for "恢复原记录".
  function mapVisits(code,visits,summary=false) {
    if (!summary) return copies.size ? visits.filter(v=>!covered(code,v)) : visits;
    if (!hasLoaded || readError || footprints.get(code)?.status!=='visited') return visits;
    const visible=[];
    const now=today();
    for (const t of trips) {
      if (t.code!==code || t.start>now) continue;
      const start=t.missing_date==='start' ? null : t.rough ? ym(t.start) : t.start;
      const end=t.missing_date==='end' ? null : t.rough ? ym(t.end) : t.end;
      if (!visible.some(v=>v.start===start && v.end===end)) visible.push({start,end});
    }
    return visible;
  }
  function keepOriginals(code,visits) {
    const originals=footprints.get(code)?.visits || [];
    return [...visits,...originals.filter(v=>covered(code,v) &&
      !visits.some(d=>d.start===v.start && d.end===v.end))];
  }
  function refresh() {
    trips=plans.map(t=>normalize(t,'own'));
    copies.clear();
    for (const t of trips) if (t.origin_key) copies.set(t.origin_key,t);
    function overridden(t) {
      const copy=copies.get(sourceKey(t));
      if (copy) copy.hasOriginal=true;
      return !!copy;
    }
    for (const row of imported) {
      const t=normalize(row,'ilr');
      if (overridden(t)) continue;
      const match=trips.find(p=>p.source==='own' && !p.origin_key && !p.linked &&
        sourceKey(p)===sourceKey(t) &&
        (!p.cities.length || !t.cities.length || p.cities.join()===t.cities.join()));
      if (match) {
        match.linked=t;
        match.cities=match.cities.length ? match.cities : t.cities;
        if (t.note && t.note!==match.note) match.note=[match.note,t.note].filter(Boolean).join('\n');
      } else trips.push(t);
    }
    const linked=new Map(trips.map(t=>[sourceKey(t),t]));
    for (const [code,record] of footprints) {
      if (record.status!=='visited') continue;
      for (const v of record.visits || []) {
        if (!v.start && !v.end) continue;
        const t=mapTrip(code,v);
        if (overridden(t)) continue;
        const key=sourceKey(t);
        const match=linked.get(key);
        if (match) {
          if (match.source==='own' && !match.origin_key) match.linked=t;
        } else {
          trips.push(t);
          linked.set(key,t);
        }
      }
    }
    trips.sort((a,b)=>a.start.localeCompare(b.start) || a.end.localeCompare(b.end));
    paint();
    if (page==='map') render();
  }
  function clear() {
    loadId++;
    page = 'map';
    statsMonth = null;
    scale = 'month';
    cursor = today();
    filter = 'all';
    copies.clear();
    priorPlaces=[];
    plans = [];
    imported = [];
    trips = [];
    editing = null;
    busy = hasLoaded = readError = false;
    if (dialog.open) dialog.close();
    id('month-only').onchange=null;
    form.reset();
    setBusy(false);
    id('trip-search').value = '';
    id('planner').hidden = true;
    id('map-page').hidden = false;
    for (const name of ['itinerary','related-trips','calendar','agenda','travel-message','period','destinations','stats-year','stats-content']) id(name).replaceChildren();
    id('travel-message').hidden = true;
    id('email').removeAttribute('title');
  }
  function ownQueries() {
    return [
      cloud.from('been_trips').select(fields).eq('user_id',userId),
      cloud.from('ilr_trips').select('id,country,cities,depart_uk_date,return_uk_date,note').eq('user_id',userId),
      cloud.from('been_prior_places').select('code,is_home').eq('user_id',userId)
    ];
  }
  async function ownSnapshot() {
    const results=await Promise.all([
      cloud.from('ilr_footprints').select('code,status,visits').eq('user_id',userId),
      ...ownQueries()
    ]);
    const [footprints,plans,imported,prior]=results.map(({data,error})=>{
      if (error || !Array.isArray(data)) throw Error('Incomplete travel data');
      return data;
    });
    return {footprints,plans,imported,prior};
  }
  async function load() {
    if (sharing.readOnly || !userId || busy) return;
    const request = ++loadId;
    const message = id('travel-message');
    if (!hasLoaded) {
      message.hidden = false;
      message.textContent = '正在读取旅行记录…';
    }
    const results = await Promise.allSettled(ownQueries());
    if (request !== loadId) return;
    const errors = [];
    results.forEach((r,i) => {
      if (r.status==='rejected' || r.value.error || !Array.isArray(r.value.data)) errors.push(['旅行计划','英国签证记录','历史目的地'][i]);
      else if (i===2) priorPlaces=r.value.data;
      else if (i===1) imported = r.value.data;
      else plans = r.value.data;
    });
    hasLoaded = true;
    readError = !!errors.length;
    message.hidden = !readError;
    message.replaceChildren();
    if (readError) message.append(errors.join('、')+'未能同步，显示的行程可能不完整。',button('重试','',load));
    refresh();
    if (editor.open && selected) showRelated(selected);
  }
  const routePattern = /^#(map|trips|stats|calendar(?:\/[1-9]\d{3}-(?:0[1-9]|1[0-2]))?)$/;
  function rememberPage() {
    // OAuth replaces the fragment. Retain only a validated tab/month, never credentials.
    try {
      sessionStorage.removeItem('been-return');
      if (routePattern.test(location.hash)) sessionStorage.setItem('been-return',location.hash);
    } catch {}
  }
  function followRoute() {
    let hash = location.hash;
    if (!demoMode) {
      try {
        if (!hash) hash = sessionStorage.getItem('been-return') || '';
        sessionStorage.removeItem('been-return');
      } catch {}
    }
    if (!routePattern.test(hash)) return openPage('map');
    const [target,period] = hash.slice(1).split('/');
    if (period) {
      cursor = period === ym(today()) ? today() : first(period);
      scale = 'month';
    }
    openPage(target);
  }
  window.addEventListener('hashchange',()=>{ if (userId || demoMode) followRoute(); });
  function showSnapshot(data) {
    // An earlier refresh of the personal view must never overwrite a shared view.
    loadId++;
    editing=null;
    form.reset();
    for (const name of ['itinerary','related-trips','calendar','agenda','stats-content','travel-message']) id(name).replaceChildren();
    id('travel-message').hidden=true;
    plans=data.plans;
    imported=data.imported;
    priorPlaces=data.prior;
    hasLoaded=true;
    readError=false;
    refresh();
  }
  function start(snapshot) {
    for (const p of [...places].sort((a,b)=>a.name.localeCompare(b.name,'zh-CN'))) {
      id('destinations').append(new Option(p.en,p.name));
    }
    followRoute();
    if (snapshot) showSnapshot(snapshot);
    else load();
  }
  function openPage(next) {
    page = next;
    for (const b of document.querySelectorAll('[data-page]')) {
      if (b.dataset.page===page) b.setAttribute('aria-current','page');
      else b.removeAttribute('aria-current');
    }
    id('map-page').hidden = page!=='map';
    id('planner').hidden = page==='map';
    if (page==='map') render();
    else clearHighlight();
    paint();
  }
  for (const b of document.querySelectorAll('[data-page]')) b.onclick = () => {
    history.replaceState(null,'',location.pathname+location.search+'#'+b.dataset.page);
    openPage(b.dataset.page);
  };
  document.addEventListener('visibilitychange',() => {
    if (!document.hidden && userId && !busy) load();
  });
  function showRelated(place) {
    const box = id('related-trips');
    box.replaceChildren();
    for (const t of trips.filter(t => t.code===place.code && (sharing.readOnly || t.source!=='map'))) {
      box.append(button(range(t,true)+(sharing.readOnly ? ' · 详情' : ' · 编辑'),'',() => {
        editor.close();
        if (document.body.classList.contains('expanded')) id('expand').click();
        edit(t);
      }));
    }
    id('plan-here').onclick = () => {
      editor.close();
      if (document.body.classList.contains('expanded')) id('expand').click();
      edit(null,today(),place.name);
    };
  }
  function showMonth(date) {
    cursor = date;
    scale = 'month';
    document.querySelector('[data-page=calendar]').click();
    window.scrollTo(0,0);
  }
  function paint() {
    if (page==='map') return;
    const list = page==='trips';
    id('trips-page').hidden = !list;
    id('calendar-page').hidden = page!=='calendar';
    id('stats-page').hidden = page!=='stats';
    document.querySelector('.travel-tools').hidden = page==='stats';
    if (page==='stats') return renderStats();
    id('period-controls').hidden = id('scale-picker').hidden = list;
    id('new-trip').disabled = !hasLoaded;
    if (list) renderList();
    else renderCalendar();
  }
  function renderStats() {
    const box=id('stats-content');
    const picker=id('stats-year');
    box.replaceChildren();
    picker.disabled=!hasLoaded || readError;
    if (picker.disabled) return;
    const now=today();
    const groups=tripStats.history(trips,now);
    const years=new Set([now.slice(0,4)]);
    for (const g of groups) {
      for (let y=+g.start.slice(0,4);y<=Math.min(+g.end.slice(0,4),+now.slice(0,4));y++) years.add(String(y));
    }
    const selected=picker.value;
    picker.replaceChildren(...[...years].sort().reverse().map(y=>new Option(y+'年',y)),new Option('全部年份','all'));
    if (selected==='all' || years.has(selected)) picker.value=selected;
    else if (demoMode && !selected) picker.value='all';
    const period=picker.value==='all' ? '' : picker.value;
    const stats=tripStats.summarize(groups,now,period,priorPlaces.map(p=>p.code));
    const {count,ranked,fresh,months,partial}=stats;
    if (!ranked.length) {
      box.append(el('p','stats-empty','还没有已出发的行程。'));
      return;
    }
    const totals=el('dl','stats-totals');
    function metric(name,value,unit) {
      const item=el('div');
      const number=el('dd','',value);
      number.append(el('span','',unit));
      item.append(el('dt','',name),number);
      totals.append(item);
    }
    metric('出发次数',count,'趟');
    metric('旅行天数',stats.days || (partial?'—':0),'天');
    metric('国家和地区',ranked.length,'个');
    if (period) metric('首次记录的目的地',fresh,'个');

    const layout=el('div','stats-layout');
    const chart=el('section','stats-panel');
    const peak=Math.max(...months.map(m=>m.length));
    const leaders=months.flatMap((m,i)=>m.length===peak ? [i+1] : []);
    chart.append(el('h3','','每月出发次数'));
    const summary=!peak ? '本年只有上年延续的行程' : leaders.length>4 ?
      leaders.length+' 个月并列最多，每月 '+peak+' 趟' :
      leaders.join('、')+' 月出发最多，'+(leaders.length>1?'各 ':'')+peak+' 趟';
    chart.append(el('p','stats-caption',summary));
    const bars=el('div','stats-bars');
    const detail=el('div','stats-detail');
    detail.setAttribute('aria-live','polite');
    function choose(i) {
      statsMonth={period,i};
      [...bars.children].forEach((b,j)=>b.setAttribute('aria-pressed',j===i));
      detail.replaceChildren(el('h4','',(i+1)+' 月出发 · '+months[i].length+' 趟'));
      for (const g of [...months[i]].reverse()) {
        const row=el('div','stats-departure');
        const names=[...new Set(g.entries.map(t=>byCode.get(t.code)?.name || t.country))];
        const trip=g.partial ? g.entries[0] : g;
        const dates=!g.partial && g.end>now ? (period?'':year(g.start))+day(g.start)+' 至今' : range(trip,!period);
        row.append(el('span','',dates),el('strong','',names.join(' · ')));
        detail.append(row);
      }
    }
    if (peak) {
      months.forEach((m,i)=>{
        const b=button('','',()=>choose(i), (i+1)+'月出发 '+m.length+' 趟');
        b.disabled=!m.length;
        const column=el('span','stats-column');
        column.style.height=m.length ? (m.length/peak*100)+'%' : '2px';
        if (m.length) column.append(el('strong','',m.length));
        const track=el('span','stats-track');
        track.append(column);
        b.append(track,el('span','',i+1));
        bars.append(b);
      });
      chart.append(bars,detail);
      choose(statsMonth?.period===period && months[statsMonth.i].length ? statsMonth.i : leaders.at(-1)-1);
    }

    if (period) {
      const jan=period+'-01-01';
      for (const g of groups.filter(g=>g.start<jan && g.end>=jan && !g.partial)) {
        const end=g.end>now ? now : g.end;
        const names=new Set(g.entries.filter(t=>t.end>=jan).map(t=>byCode.get(t.code)?.name || t.country));
        chart.append(el('p','stats-carry',[...names].join(' · ')+'这趟从上年延续到'+
          (g.end>now?'今天':day(end))+'，本年计入 '+days(jan,end)+' 天。'));
      }
    }

    const places=el('section','stats-panel');
    places.append(el('h3','','目的地排行'));
    const max=ranked[0].count;
    const top=ranked.filter(p=>p.count===max);
    const most=top.length===ranked.length && ranked.length>1 ? '每个目的地都去了 '+max+' 趟' :
      (top.length>3 ? top.length+' 个目的地并列第一' : top.map(p=>byCode.get(p.code)?.name || p.name).join('、')+'最多')+
      '，'+(top.length>1?'各 ':'')+max+' 趟';
    places.append(el('p','stats-caption',most));
    const list=el('ol','stats-ranks');
    for (const p of ranked) {
      const row=el('li');
      const label=el('span','stats-place',byCode.get(p.code)?.name || p.name);
      if (p.code) label.prepend(el('span','country-flag',flag(p.code)));
      if (period && p.fresh) label.append(el('small','','首次记录'));
      const track=el('span','stats-meter');
      const fill=el('span');
      fill.style.width=p.count/max*100+'%';
      track.append(fill);
      row.append(label,track,el('strong','',p.count+' 趟'));
      list.append(row);
    }
    places.append(list);
    layout.append(chart,places);
    box.append(totals,layout);
    if (partial) box.append(el('p','stats-caption',partial+' 趟行程日期不完整，未计入天数。'));
  }
  id('stats-year').onchange=renderStats;

  function tripRow(t, compact = false) {
    const row = el('article','trip-item'+(compact?' compact':''));
    const info = el('div','trip-info');
    const heading = el('h3','',title(t));
    if (t.code) heading.prepend(el('span','country-flag',flag(t.code)));
    const meta = el('div','trip-meta',range(t,!compact));
    if (!t.rough && !t.single) meta.append(' · '+days(t.start,t.end)+' 天');
    info.append(heading,meta);
    if (!compact && t.note) info.append(el('p','trip-note',t.note));
    if (sharing.readOnly) {
      row.append(info,el('span','trip-state '+(t.end<today()?'past':'future'),status(t)));
      if (compact && t.note) info.append(el('p','trip-note',t.note));
      return row;
    }
    const actions = el('div','trip-buttons');
    actions.append(button('编辑','',()=>edit(t)));
    row.append(info,el('span','trip-state '+(t.end<today()?'past':'future'),status(t)),actions);
    return row;
  }
  function empty(box, date) {
    if (readError || !hasLoaded) return;
    box.append(el('p','subtle','还没有安排旅行。'));
    if (!sharing.readOnly) box.append(button('＋ 添加行程','text-action',()=>edit(null,date)));
  }
  function renderList() {
    const box = id('itinerary');
    box.replaceChildren();
    const term = id('trip-search').value.trim().toLowerCase();
    const result = trips.filter(t => (title(t)+' '+(t.note || '')).toLowerCase().includes(term));
    const now = today();
    const future = result.filter(t => t.end>=now);
    const past = result.filter(t => t.end<now).reverse();
    id('period').textContent = '旅行记录';
    for (const b of document.querySelectorAll('[data-filter]')) {
      b.setAttribute('aria-pressed',b.dataset.filter===filter);
      const [label,count] = {all:['全部',result.length],next:['近期计划',future.length],past:['已结束',past.length]}[b.dataset.filter];
      b.textContent = label+' '+count+' 条';
    }
    if (filter!=='past') for (const t of future) box.append(tripRow(t));
    if (filter!=='next') for (const t of past) box.append(tripRow(t));
    if (!box.childElementCount) {
      if (term) box.append(el('p','subtle','没有匹配的行程。'));
      else empty(box,now);
    }
  }
  for (const b of document.querySelectorAll('[data-filter]')) b.onclick = () => {
    filter = b.dataset.filter;
    renderList();
  };
  id('trip-search').oninput = renderList;

  function holidays(a,b) {
    const result = [];
    const uk = holidaysUK[id('uk-region').value];
    for (let y=+a.slice(0,4); y<=+b.slice(0,4); y++) {
      const date = s => y+'-'+s.slice(0,2)+'-'+s.slice(2);
      function add(item,type) {
        const [interval,name] = item.split(' ');
        const [from,to=from] = interval.split('-');
        result.push({start:date(from),end:date(to),name,type});
      }
      if (id('cn-days').checked && holidaysCN[y]) {
        holidaysCN[y].breaks.forEach(item=>add(item,'cn'));
        holidaysCN[y].work.forEach(d=>add(d+' 补班','work'));
      }
      if (id('uk-days').checked) uk[y]?.forEach(item=>add(item,'uk'));
    }
    return result.sort((x,y)=>x.start.localeCompare(y.start));
  }
  function paintSources(a,b) {
    const box = id('holiday-source');
    box.replaceChildren();
    const uk = holidaysUK[id('uk-region').value];
    for (let y=+a.slice(0,4); y<=+b.slice(0,4); y++) {
      if (id('cn-days').checked) box.append(holidaysCN[y] ?
        link(y+' 中国放假安排 ↗',holidaysCN[y].source) : el('span','',y+' 年中国假期暂未收录'));
      if (id('uk-days').checked) box.append(uk[y] ?
        link(y+' 英国银行假日 ↗','https://www.gov.uk/bank-holidays') : el('span','',y+' 年英国假期暂未收录'));
    }
  }
  const eventName = t => t.type ? ({uk:'英',cn:'中',work:'中'}[t.type]+' · '+t.name) : title(t);
  function renderWeek(start, events) {
    const row = el('div','cal-week');
    const end = shift(start,6);
    const shown = events.filter(t => overlap(t,start,end));
    for (let i=0;i<7;i++) {
      const d = shift(start,i);
      const names = shown.filter(t=>overlap(t,d,d)).map(eventName);
      const label = [year(d)+day(d),...names].join('，');
      const cell = button('','date-cell',()=>edit(null,d),label);
      if (sharing.readOnly) cell.disabled=true;
      else cell.ariaLabel=label+'，添加行程';
      cell.style.gridColumn = i+1;
      cell.classList.toggle('weekend',i>=5);
      cell.classList.toggle('outside',scale==='month' && ym(d)!==ym(cursor));
      if (today()===d) cell.setAttribute('aria-current','date');
      const num = el('span','date-number',+d.slice(8));
      if (scale==='week' && (i===0 || d.endsWith('-01'))) cell.append(el('small','',month(d)));
      cell.append(num);
      row.append(cell);
    }
    // Pack each continuous segment into the first free horizontal lane.
    const lanes = [];
    for (const t of shown) {
      const left = t.start<=start ? 1 : days(start,t.start);
      const right = t.end>=end ? 7 : days(start,t.end);
      let lane = lanes.findIndex(lastColumn=>lastColumn<left);
      if (lane<0) lane=lanes.length;
      lanes[lane]=right;
      const text = eventName(t);
      const bar = t.type ? el('span','bar '+t.type,text) :
        button(text,'bar journey',()=>edit(t),text+'，'+range(t,true));
      if (t.type) bar.title = text+' '+range(t,true);
      bar.style.gridColumn = left+' / '+(right+1);
      bar.style.gridRow = lane+2;
      bar.classList.toggle('from-prev',t.start<start);
      bar.classList.toggle('to-next',t.end>end);
      row.append(bar);
    }
    row.style.setProperty('--lanes',Math.max(2,lanes.length));
    return row;
  }
  function miniMonth(start, events, periodTrips) {
    const end = last(start);
    const label = month(start);
    const count = tripStats.group(periodTrips.filter(t=>overlap(t,start,end))).length;
    const mini = button('','mini',()=>showMonth(start),label+'，'+count+' 趟旅行');
    const head = el('span','mini-head',label);
    if (count) head.append(el('small','',count+' 趟'));
    mini.append(head);
    for (const d of weekday) mini.append(el('span','weekday',d));
    const monthEvents = events.filter(t=>overlap(t,start,end));
    for (let d=start; d<=end; d=shift(d,1)) {
      const cell = el('span','mini-day',+d.slice(8));
      if (d===start) cell.style.gridColumn=days(monday(d),d);
      if (d===today()) cell.setAttribute('aria-current','date');
      const matches = monthEvents.filter(t=>overlap(t,d,d));
      if (matches.some(t=>!t.type)) cell.classList.add('booked');
      const marks = el('span','dots');
      for (const t of matches) if (t.type) marks.append(el('i',t.type));
      cell.append(marks);
      mini.append(cell);
    }
    return mini;
  }
  function renderCalendar() {
    const hash = scale==='month' ? '#calendar/'+ym(cursor) : '#calendar';
    if (location.hash!==hash) history.replaceState(null,'',location.pathname+location.search+hash);
    id('legend-bar').querySelector('.work').hidden=!id('cn-days').checked;
    id('uk-region').disabled=!id('uk-days').checked;
    const cal = id('calendar');
    const side = id('agenda');
    cal.replaceChildren();
    side.replaceChildren();
    const weekly = scale==='week';
    const yearly = scale==='year';
    const unit = {week:'周',month:'月',year:'年'}[scale];
    const a = weekly ? monday(cursor) : yearly ? cursor.slice(0,4)+'-01-01' : first(cursor);
    const b = weekly ? shift(a,6) : yearly ? a.slice(0,4)+'-12-31' : last(cursor);
    id('period').textContent = yearly ? year(a) : weekly ? range({start:a,end:b},true) : year(a)+month(a);
    id('prev').ariaLabel = '上一'+unit;
    id('next').ariaLabel = '下一'+unit;
    id('cal-layout').className = scale;
    for (const b of document.querySelectorAll('[data-scale]')) b.setAttribute('aria-pressed',b.dataset.scale===scale);
    const visible = trips.filter(t=>overlap(t,a,b));
    const exact = visible.filter(t=>!t.rough);
    const gridStart = yearly ? a : monday(a);
    const gridEnd = yearly ? b : shift(monday(b),6);
    const breaks = holidays(gridStart,gridEnd);
    const events = [...trips.filter(t=>!t.rough && overlap(t,gridStart,gridEnd)),...breaks];
    if (yearly) {
      for (let i=0;i<12;i++) cal.append(miniMonth(moveMonth(a,i),events,visible));
    } else {
      const head = el('div','weekdays');
      for (const w of weekday) head.append(el('span','','周'+w));
      cal.append(head);
      for (let d=gridStart;d<=gridEnd;d=shift(d,7)) cal.append(renderWeek(d,events));
    }
    const period = yearly ? '全年' : weekly ? '本周' : month(a);
    const summary = el('h3','side-heading',period+'行程');
    const entries = weekly ? exact : visible;
    summary.append(el('span','',tripStats.group(entries).length+' 趟'));
    side.append(summary);
    if (!entries.length) empty(side,overlap({start:a,end:b},today(),today()) ? today() : a);
    for (const t of entries) side.append(tripRow(t,true));
    if (weekly) {
      const pending = visible.filter(t=>t.rough);
      if (pending.length) side.append(el('h4','','同月其他行程'));
      for (const t of pending) side.append(tripRow(t,true));
    }
    const current = breaks.filter(t=>overlap(t,a,b));
    if (current.length) {
      side.append(el('h4','','假期与调休'));
      for (const t of current) {
        const line = el('div','holiday-line');
        line.append(el('span','key '+t.type,eventName(t)),el('span','',range(t)));
        side.append(line);
      }
    }
    paintSources(a,b);
  }
  function navigate(n) {
    if (scale==='week') cursor=shift(cursor,n*7);
    else {
      const start=moveMonth(cursor,n*(scale==='year'?12:1));
      cursor = ym(start)+'-'+pad(Math.min(+last(start).slice(8),+cursor.slice(8)));
    }
    renderCalendar();
  }
  id('prev').onclick=()=>navigate(-1);
  id('next').onclick=()=>navigate(1);
  id('today').onclick=()=>{cursor=today();renderCalendar();};
  for (const b of document.querySelectorAll('[data-scale]')) b.onclick=()=>{
    scale=b.dataset.scale;
    renderCalendar();
  };
  for (const name of ['cn-days','uk-days','uk-region']) id(name).onchange=renderCalendar;
  id('new-trip').onclick=()=>edit(null,page==='calendar'?cursor:today());
  id('close-trip').onclick=()=>dialog.close();
  dialog.oncancel=e=>{if (busy) e.preventDefault();};
  function setDates(start,end) {
    const rough = id('month-only').checked;
    for (const [name,value] of [['depart',start],['return',end]]) {
      const input=id(name);
      input.type=rough?'month':'date';
      if (input.type==='text') {
        input.placeholder='YYYY-MM';
        input.pattern='[0-9]{4}-(0[1-9]|1[0-2])';
      }
      input.value=rough ? ym(value) : value;
    }
    id('return').min=id('depart').value;
  }
  id('close-detail').onclick=()=>id('trip-detail').close();
  function edit(t, date, country='') {
    if (sharing.readOnly) {
      if (!t) return;
      id('detail-name').textContent=title(t);
      id('detail-content').replaceChildren(el('p','trip-meta',range(t,true)+' · '+status(t)));
      if (t.note) id('detail-content').append(el('p','trip-note',t.note));
      id('trip-detail').showModal();
      return;
    }
    form.reset();
    editing=t;
    id('trip-title').textContent=t?'编辑行程':'添加行程';
    id('destination').value=t?.country || country;
    id('cities').value=t?.cities?.join('、') || '';
    id('month-only').checked=!!t?.rough;
    id('trip-note').value=t?.note || '';
    id('delete-trip').hidden=t?.source!=='own';
    id('delete-trip').textContent=t?.hasOriginal ? '恢复原记录' : '删除行程';
    id('depart').required=t?.missing_date!=='start';
    id('return').required=t?.missing_date!=='end';
    id('travel-error').hidden=true;
    setDates(t?.missing_date==='start' ? '' : t?.start || date,
      t?.missing_date==='end' ? '' : t?.end || date);
    let draft = t?.rough ? [] : [id('depart').value,id('return').value];
    id('month-only').onchange=()=>{
      const dates=[id('depart').value,id('return').value];
      if (id('month-only').checked) draft=dates;
      const restore=i=>{
        if (id('month-only').checked) return dates[i];
        return draft[i] && ym(draft[i])===dates[i] ? draft[i] : '';
      };
      setDates(restore(0),restore(1));
    };
    dialog.showModal();
  }
  id('depart').oninput=()=>{
    const end=id('return');
    const start=id('depart').value;
    if (!end.value || end.value<start || end.value===end.min) end.value=start;
    end.min=start;
  };
  function setBusy(value) {
    busy=value;
    for (const c of form.elements) c.disabled=value;
    id('save-trip').textContent=value?'正在保存…':'保存行程';
  }
  function fail(message) {
    id('travel-error').textContent=message;
    id('travel-error').hidden=false;
  }
  let demoSequence=0;
  async function persist(remove) {
    if (sharing.readOnly || busy || (!userId && !demoMode)) return;
    const country=id('destination').value.trim();
    const rough=id('month-only').checked;
    const start=id('depart').value;
    const end=id('return').value;
    if (!remove && !country) return fail('请填写目的地。');
    if (!remove && ((!start && !end) || (start && end && end<start))) return fail('请核对出发和返回时间。');
    const current=editing;
    const own=current?.source==='own';
    if (remove && !own) return;
    const origin=current?.origin_key || (current && (!own || current.linked) ? sourceKey(current) : null);
    const a=start || end;
    const b=end || start;
    const data={
      user_id:userId,country,
      cities:id('cities').value.split(/[、,，\n]/).map(s=>s.trim()).filter(Boolean),
      origin_key:origin,missing_date:!start ? 'start' : !end ? 'end' : null,
      start_date:rough && a?first(a):a,end_date:rough && b?first(b):b,month_only:rough,
      note:id('trip-note').value.trim()
    };
    const request=generation;
    const wasLoading=!hasLoaded || readError;
    loadId++;
    setBusy(true);
    try {
      let result;
      if (demoMode) {
        result={data:{...data,id:own ? current.id : 'draft-'+(++demoSequence)}};
      } else {
        const table=cloud.from('been_trips');
        const query=own ?
          (remove?table.delete():table.update({...data,revision:current.revision+1}))
            .eq('user_id',userId).eq('id',current.id).eq('revision',current.revision)
          : table.insert(data);
        result=await query.select(fields).single();
      }
      if (request!==generation) return;
      if (result.error || !result.data) throw result.error;
      plans=plans.filter(t=>t.id!==result.data.id);
      if (!remove) plans.push(result.data);
      dialog.close();
      if (!remove) {
        cursor=data.start_date;
        if (page==='map' && !current) showMonth(cursor);
        if (page==='trips') {
          id('trip-search').value='';
          filter='all';
        }
      }
      refresh();
      notify(remove ? (current.hasOriginal ? '已恢复原记录' : '行程已删除') : '行程已保存');
    } catch (err) {
      if (request===generation) fail(['PGRST116','23505'].includes(err?.code)?'行程已在其他页面更改，请刷新后重试。':'未能保存，请检查网络后重试。');
    } finally {
      if (request===generation) {
        setBusy(false);
        if (wasLoading) load();
      }
    }
  }
  form.onsubmit=e=>{e.preventDefault();persist(false);};
  id('delete-trip').onclick=()=>{
    if (editing?.source!=='own') return;
    const prompt=editing.hasOriginal ? '放弃在 Been 的修改，恢复原记录？' : '删除「'+title(editing)+'」的这次行程？';
    if (confirm(prompt)) persist(true);
  };
  return {start,ownSnapshot,showSnapshot,clear,refresh,showRelated,rememberPage,mapVisits,keepOriginals,isHome};
})();

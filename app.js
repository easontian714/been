const $ = id => document.getElementById(id);
// Public demos never initialize Auth, even when a real session is stored in this browser.
const demoMode = new URLSearchParams(location.search).get('demo') === '1';
const cloud = demoMode ? null : supabase.createClient(
  'https://eehroaunwvltcchrwocr.supabase.co',
  'sb_publishable_vdYBIgEmwnEhOU9zR2jmUg_ZlcbFRBf'
);
const regions = ['亚洲', '欧洲', '北美洲', '南美洲', '非洲', '大洋洲', '南极洲'];
// This is a travel checklist, not a classification of sovereignty. Keep the 195
// countries, Antarctica itself, and areas with separate immigration or entry
// formalities. The remaining map features are still searchable and editable.
const separateAreas = new Set([
  'HK', 'MO', 'TW', 'FO', 'GI', 'SJ', 'XK', 'XS', 'GL', 'GS',
  'AI', 'BM', 'FK', 'KY', 'MS', 'PN', 'SH', 'TC', 'VG',
  'AW', 'BQ', 'CW', 'SX', 'AS', 'GU', 'MP', 'VI', 'CK', 'NU', 'TK',
  'BL', 'GF', 'GP', 'MF', 'MQ', 'NC', 'PF', 'PM', 'RE', 'WF', 'YT'
]);
function inChecklist(place) {
  return !place.extra || $('show-extra').checked;
}
const labels = { visited: '去过', explore: '没去过', wish: '想去' };
const colors = { visited: '#f7ac35', explore: '#21877b', wish: '#9154bc', other: '#a7beb8', past: '#fff9ea', origin: '#133f3c' };
const locations = {
  London: ['伦敦', -0.1276, 51.5072],
  Beijing: ['北京', 116.4074, 39.9042],
  Shanghai: ['上海', 121.4737, 31.2304],
  HongKong: ['香港', 114.17, 22.32],
  NewYork: ['纽约', -74.006, 40.7128]
};
const world = $('world');
const land = $('land');
const editor = $('editor');
const viewButtons = document.querySelectorAll('[data-view]');
const choices = document.querySelectorAll('[data-status]');
const footprints = new Map();
const visitRows = $('visit-rows');
let places = [];
let byCode = new Map();
let userId = null;
let generation = 0;
let view = 'visited';
let region = '';
let selected = null;
let pendingStatus = '';
let saving = false;
let adding = false;
let pins = {};
let noticeTimer;

function gate(message, action) {
  $('atlas').hidden = true;
  $('gate').hidden = false;
  $('gate-message').textContent = message;
  $('login').hidden = action !== 'login';
  $('open-demo').hidden = action !== 'login';
  $('retry').hidden = action !== 'retry';
}

function clearAccount() {
  clearHighlight();
  generation++;
  travel.clear();
  sharing.reset();
  userId = null;
  footprints.clear();
  $('only-wish').checked = false;
  $('show-extra').checked = false;
  $('entry-type').value = '';
  visitRows.replaceChildren();
  selected = null;
  saving = false;
  adding = false;
  if (editor.open) editor.close();
  document.body.classList.remove('expanded', 'exploring', 'filtered');
  $('notice').hidden = true;
  $('email').textContent = '';
  $('list').replaceChildren();
  $('regions').replaceChildren();
  $('origin').replaceChildren();
  resetSearch();
  $('place-title').textContent = '';
  $('place-info').textContent = '';
  $('distance').textContent = '';
  $('entry-rules').replaceChildren();
  $('entry-title').textContent = '';
  $('hint').hidden = true;
  land.replaceChildren();
  region = '';
  view = 'visited';
}

function loadFootprints(rows) {
  footprints.clear();
  for (const row of rows) {
    if (row.status === 'lived') row.status = 'visited';
    if (byCode.has(row.code)) footprints.set(row.code, row);
  }
  // Keep a legacy north-only record accessible under the single Cyprus pin.
  const north = rows.find(row => row.code === 'XN');
  if (north && !footprints.has('CY')) footprints.set('CY', north);
}

async function connect(session) {
  clearAccount();
  const request = generation;
  if (!demoMode && !session) {
    gate('在地图上点亮足迹，用日历规划下一站。', 'login');
    return;
  }
  gate(demoMode ? '正在加载示例足迹…' : '正在加载你的足迹…');
  try {
    let snapshot,user;
    if (!demoMode) {
      const auth=await cloud.auth.getUser();
      if (request !== generation) return;
      user=auth.data.user;
      if (auth.error || !user || user.id !== session.user.id || user.app_metadata.provider !== 'google') {
        gate('请重新使用 Google 登录。', 'login');
        return;
      }
      snapshot=await sharing.load(request);
      if (request!==generation) return;
    }
    const [result, data, demo] = await Promise.all([
      user && !snapshot ? cloud.from('ilr_footprints').select('code,status,visits').eq('user_id', user.id) : null,
      fetch('world.json?v=11').then(response => {
        if (!response.ok) throw new Error('Map unavailable');
        return response.json();
      }),
      demoMode ? import('./demo.js?v=23') : null
    ]);
    if (request !== generation) return;
    if (result?.error) throw result.error;
    if (demoMode) {
      snapshot=demo.sampleTrips(data.places);
      $('reset-demo').onclick=()=>{
        const fresh=demo.sampleTrips(places);
        resetSearch();
        selected=null;
        visitRows.replaceChildren();
        $('trip-search').value='';
        loadFootprints(fresh.footprints);
        travel.showSnapshot(fresh);
        notify('已恢复示例数据');
      };
      document.title=$('view-title').textContent='示例足迹';
      $('personal-account').hidden=true;
      $('demo-note').hidden=$('leave-demo').hidden=false;
      $('trip-hint').textContent='示例中的修改仅在本页生效，刷新后还原。';
    } else {
      userId = user.id;
      $('email').textContent = user.email;
      $('email').title = user.email;
    }
    const sahara = data.places.find(p => p.code === 'EH');
    if (sahara && sahara.name !== '西撒哈拉') {
      sahara.aliases = [...(sahara.aliases || []), sahara.name];
      sahara.name = '西撒哈拉';
    }
    places = data.places.sort((a, b) => regions.indexOf(a.region) - regions.indexOf(b.region)
      || a.name.localeCompare(b.name, 'zh-CN'));
    for (const place of places) {
      place.extra = !place.country && place.code !== 'AQ' && !separateAreas.has(place.code);
    }
    loadEntryRules();
    byCode = new Map(places.map(place => [place.code, place]));
    loadFootprints(snapshot ? snapshot.footprints : result.data);
    drawMap(data);
    fillOrigins();
    $('gate').hidden = true;
    $('atlas').hidden = false;
    $('logout').disabled = false;
    $('expand').textContent = '⛶';
    $('expand').setAttribute('aria-label', '全屏地图');
    render();
    resetMap();
    travel.start(snapshot);
  } catch {
    if (request === generation) gate('暂时无法读取足迹，请检查网络后重试。', 'retry');
  }
}

$('login').onclick = async () => {
  sharing.remember();
  travel.rememberPage();
  gate('正在打开 Google 登录…');
  const { error } = await cloud.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: new URL('./', location.href).href, queryParams: { prompt: 'select_account' } }
  });
  if (error) gate('登录暂时不可用，请稍后再试。', 'login');
};
$('retry').onclick = () => location.reload();
$('logout').onclick = async () => {
  $('logout').disabled = true;
  const { error } = await cloud.auth.signOut({ scope: 'local' });
  if (error) {
    $('logout').disabled = false;
    notify('退出失败，请稍后重试');
  }
};
$('copy-demo').onclick = async () => {
  const url=$('open-demo').href;
  try {
    await navigator.clipboard.writeText(url);
    $('share-message').textContent='已复制示例链接，访客只能看到示例数据。';
  } catch { $('share-message').textContent=url; }
};
if (demoMode) {
  // Keep shared identifiers and login tokens out of copied demo links.
  const hash=/^#(map|trips|stats|calendar(\/\d{4}-\d{2})?)$/.test(location.hash) ? location.hash : '';
  history.replaceState(null,'',location.pathname+'?demo=1'+hash);
  setTimeout(() => connect(null), 0);
} else cloud.auth.onAuthStateChange((event, session) => {
  if (event === 'TOKEN_REFRESHED' && userId === session?.user.id) return;
  if (event === 'SIGNED_IN' && userId === session?.user.id) return;
  if (event === 'SIGNED_OUT') {
    try { sessionStorage.removeItem('been-share'); } catch {}
    connect(null);
    return;
  }
  // Do not make further auth calls inside the Supabase auth callback.
  setTimeout(() => connect(session), 0);
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden || !userId || !places.length) return;
  const day = new Date().toISOString().slice(0, 10);
  if (places.some(place => place.rules?.some(rule => rule.until && rule.until < day))) {
    loadEntryRules();
    render();
    if (editor.open) showEntryDetails(selected);
  }
});
window.addEventListener('pageshow', event => {
  if (event.persisted) location.reload();
});

function notify(message) {
  clearTimeout(noticeTimer);
  $('notice').textContent = message;
  $('notice').hidden = false;
  noticeTimer = setTimeout(() => { $('notice').hidden = true; }, 2100);
}

function fillOrigins() {
  for (const [id, [name]] of Object.entries(locations)) {
    $('origin').add(new Option(name, id));
  }
  const group = document.createElement('optgroup');
  group.label = '国家和地区';
  for (const place of places) group.append(new Option(displayName(place), place.code));
  $('origin').append(group);
}

function distanceTo(place) {
  const start = locations[$('origin').value]?.slice(1) || byCode.get($('origin').value).lonlat;
  const [lon1, lat1] = start.map(n => n * Math.PI / 180);
  const [lon2, lat2] = place.lonlat.map(n => n * Math.PI / 180);
  const h = Math.sin((lat2 - lat1) / 2) ** 2
    + Math.cos(lat1) * Math.cos(lat2) * Math.sin((lon2 - lon1) / 2) ** 2;
  return Math.round(12742 * Math.asin(Math.sqrt(Math.min(1, h))));
}

const entryLabels = { cn: '护照免签', zone: '申根区', sch: '申根签', uk: '英签', us: '美签', jp: '日签', kr: '韩签', required: '需要另办签证' };

function loadEntryRules() {
  const day = new Date().toISOString().slice(0, 10);
  for (const place of places) {
    place.rules = typeof entryGuide === 'function' ? entryGuide(place.code, day) : [];
    place.entryKeys = [...new Set(place.rules.flatMap(rule => rule.keys))];
  }
}

function matchesEntry(place) {
  const key = $('entry-type').value;
  if (!key) return true;
  return key === 'any' ? place.entryKeys.some(k => k !== 'required') : place.entryKeys.includes(key);
}

function entrySummary(place) {
  const keys = place.entryKeys;
  if (keys.includes('required')) return entryLabels.required;
  if (place.code === 'JP') return '可凭有效日本签证入境';
  if (place.code === 'KR') return '可凭有效韩国签证入境';
  if (keys.includes('cn')) return '中国普通护照免签';
  if (keys.includes('zone')) return '持有效申根签可入境';
  if (place.rules.some(rule => rule.note.startsWith('特殊条件'))) return '普通申根签不适用 · 特定法签可豁免';
  return '符合条件可免办当地签证 · ' + keys.map(key => entryLabels[key]).join(' / ');
}

function showEntryDetails(place) {
  const section = $('entry-detail');
  const rules = $('entry-rules');
  rules.replaceChildren();
  section.hidden = !place.rules.length;
  $('entry-unknown').hidden = !section.hidden || place.code === 'CN';
  if (section.hidden) return;
  const required = place.entryKeys.includes('required');
  section.dataset.kind = required ? 'required' : 'eligible';
  section.open = required || view === 'explore';
  $('entry-title').textContent = entrySummary(place);
  for (const rule of place.rules) {
    const row = document.createElement('p');
    if (place.rules.length > 1) {
      const title = document.createElement('strong');
      title.textContent = rule.keys.includes('cn') ? entryLabels.cn :
        '凭' + rule.keys.map(key => entryLabels[key]).join('或') + '（有条件）';
      row.append(title);
    }
    const link = document.createElement('a');
    link.href = rule.source;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.textContent = '官方说明 ↗';
    row.append(rule.note, rule.until ? ' 政策截至 ' + rule.until + '。 ' : ' ', link);
    rules.append(row);
  }
}

function matchesView(place) {
  const status = footprints.get(place.code)?.status;
  if (view === 'explore') return matchesEntry(place) && (status === 'wish' || (!$('only-wish').checked && !status));
  return status === view;
}

function renderLegend() {
  let entries = [['visited', '去过'], ['other', '没去过']];
  if (view === 'explore') {
    entries = $('only-wish').checked ? [['wish', '想去'], ['origin', '出发地']]
      : [['explore', '没去过'], ['past', '去过'], ['wish', '想去'], ['origin', '出发地']];
  } else if (places.some(place => footprints.get(place.code)?.status === 'wish')) {
    entries.push(['wish', '想去']);
  }
  if (view === 'explore' && $('entry-type').value) {
    entries = $('only-wish').checked ? [['wish', '想去且符合筛选']] :
      [['explore', '符合筛选'], ['wish', '想去且符合筛选']];
    entries.push(['origin', '出发地']);
  }
  $('legend').replaceChildren(...entries.map(([key, label]) => {
    const item = document.createElement('span');
    item.style.setProperty('--dot', colors[key]);
    item.textContent = label;
    return item;
  }));
}

function render() {
  const checklist = places.filter(inChecklist);
  const active = checklist.filter(matchesView);
  const scope = region ? active.filter(place => place.region === region) : active;
  const regionTotal = region && checklist.filter(place => place.region === region).length;
  $('extra-filter').hidden = !!region && !places.some(p => p.extra && p.region === region);
  $('extra-filter').querySelector('span').textContent = $('show-extra').checked ? '已计入地点统计' : '默认不计入进度';
  const exploring = view === 'explore';
  const wishesOnly = exploring && $('only-wish').checked;
  document.body.classList.toggle('exploring', exploring);
  $('wish-filter').hidden = !exploring;
  $('origin-group').hidden = !exploring;
  $('entry-note').hidden = !exploring;
  $('entry-filter').hidden = !exploring || typeof entryGuide !== 'function';
  if (typeof entryGuide !== 'function') $('entry-note').textContent = '入境参考暂时无法加载，仍可浏览足迹。';
  const filtered = exploring && !!$('entry-type').value;
  document.body.classList.toggle('filtered', filtered || wishesOnly);
  $('scope-label').textContent = filtered ? '筛选结果' : wishesOnly ? '想去' : labels[view];
  $('total').textContent = region ? scope.length : active.filter(place => place.country).length;
  $('unit').textContent = region ? '个地点' : '个国家';
  $('detail').textContent = region
    ? region + (exploring ? ' · 共 ' + regionTotal + ' 个地点' : ' · 还剩 ' + (regionTotal - scope.length) + ' 个')
    : '共 ' + active.length + ' 个地点';
  $('detail').title = '国家按 195 个统计。地点默认另计通常需要单独过关或办理入境许可的地区和南极洲。';
  renderLegend();
  $('list-title').textContent = exploring ? (wishesOnly ? '想去的地方' : '没去过的地方')
    : region === '南极洲' ? '南极洲及周边岛屿' : region || (adding ? '选择地点' : '去过的地方');
  $('add').textContent = adding ? '完成' : '＋ 标记地点';
  $('add').hidden = sharing.readOnly || exploring || !!region;
  document.documentElement.style.setProperty('--accent', colors[wishesOnly ? 'wish' : view]);
  for (const button of viewButtons) button.setAttribute('aria-pressed', button.dataset.view === view);
  $('regions').replaceChildren();
  for (const name of regions) {
    const total = checklist.filter(place => place.region === name).length;
    const amount = active.filter(place => place.region === name).length;
    const button = document.createElement('button');
    button.setAttribute('aria-pressed', name === region);
    button.innerHTML = name + '<small><strong>' + amount + '</strong> / ' + total
      + '</small><progress value="' + amount + '" max="' + total + '"></progress>';
    button.onclick = () => {
      region = region === name ? '' : name;
      resetSearch();
      render();
      if (region) focusRegion(region);
      else resetMap();
    };
    $('regions').append(button);
  }
  for (const place of places) {
    // Checklist inclusion affects counts and directory rows, not travel status.
    const isActive = matchesView(place);
    for (const shape of place.shapes) {
      shape.classList.toggle('marked', isActive);
      shape.classList.toggle('wish', (!exploring || isActive) && footprints.get(place.code)?.status === 'wish');
      shape.classList.toggle('dim', !!region && place.region !== region);
    }
  }
  updatePins();
  renderList();
}

function displayName(place) {
  return place.name + (place.country ? '' : '（地区）');
}

function flag(code) {
  if (byCode.get(code)?.localCode) return '📍';
  return String.fromCodePoint(...Array.from(code, c => 127397 + c.charCodeAt(0)));
}

function renderList() {
  clearHighlight();
  const list = $('list');
  const query = $('search').value.trim().toLowerCase();
  const exploring = view === 'explore';
  $('clear').hidden = !query;
  list.replaceChildren();
  const overview = !!region && !exploring;
  list.classList.toggle('regional', overview);
  const results = places.filter(place => {
    if (region && place.region !== region) return false;
    if (!query && !inChecklist(place)) return false;
    if (exploring && !matchesView(place)) return false;
    if (!query) return overview || adding || matchesView(place);
    return [place.name, place.en, place.code, place.region, ...(place.aliases || [])].some(s => s.toLowerCase().includes(query));
  });
  if (exploring) results.sort((a, b) => distanceTo(a) - distanceTo(b));
  if (overview) results.sort((a, b) => Number(matchesView(b)) - Number(matchesView(a)));
  const visitedCount = overview ? results.filter(matchesView).length : 0;
  let group = '';
  function heading(title) {
    const node = document.createElement('h3');
    node.className = 'group';
    node.textContent = title;
    list.append(node);
  }
  for (const place of results) {
    if (!exploring) {
      const key = overview ? (matchesView(place) ? '去过' : '没去过') : place.region;
      if (key !== group) {
        group = key;
        const count = matchesView(place) ? visitedCount : results.length - visitedCount;
        heading(overview ? key + ' · ' + count : key);
      }
    }
    const button = document.createElement('button');
    button.className = 'place';
    button.dataset.code = place.code;
    const icon = document.createElement('span');
    icon.className = 'flag';
    icon.textContent = flag(place.code);
    const text = document.createElement('span');
    text.textContent = place.name;
    if (!place.country) {
      const suffix = document.createElement('span');
      suffix.className = 'territory';
      suffix.textContent = '（地区）';
      text.append(suffix);
    }
    const info = document.createElement('small');
    const { status, visits:rawVisits=[] } = footprints.get(place.code) || {};
    const visits=travel.mapVisits(place.code,rawVisits,true);
    if (status === 'visited' && travel.isHome(place.code)) {
      const home = document.createElement('span');
      home.className = 'home-badge';
      home.textContent = '常居地';
      text.append(home);
    }
    if ((exploring || overview) && status !== 'visited' && place.entryKeys.length) {
      const badges = document.createElement('span');
      badges.className = 'entry-badges';
      for (const key of place.entryKeys) {
        const tag = document.createElement('span');
        tag.className = 'entry-' + key;
        tag.textContent = key === 'sch' && place.rules.some(rule => rule.note.startsWith('特殊条件')) ? '限特定法签' : entryLabels[key];
        badges.append(tag);
      }
      text.append(badges);
    }
    if (overview && !status) button.classList.add('unvisited');
    if (status === 'wish') button.classList.add('wanted');
    if (status !== 'wish' && visits?.length) {
      const dates = document.createElement('span');
      dates.className = 'trip-date';
      dates.textContent = tripSummary(visits);
      if (overview) button.title = dates.textContent;
      else text.append(dates);
    }
    if (overview) {
      if (status === 'wish') {
        info.textContent = '★';
        info.setAttribute('aria-label', '想去');
      }
    } else if (exploring) {
      info.textContent = (status === 'wish' ? '想去 · ' : '') + distanceTo(place).toLocaleString() + ' km';
    } else if (adding || query || status !== view) {
      info.textContent = labels[status] || (sharing.readOnly ? '没去过' : '＋');
    } else {
      info.textContent = '›';
    }
    button.append(icon, text);
    if (info.textContent) button.append(info);
    button.onclick = () => openEditor(place);
    button.onpointerenter = event => {
      if (event.pointerType !== 'touch') highlight(place);
    };
    button.onpointerleave = () => clearHighlight(place);
    button.onfocus = () => {
      if (button.matches(':focus-visible')) highlight(place);
    };
    button.onblur = () => clearHighlight(place);
    list.append(button);
  }
  if (!results.length) {
    const empty = document.createElement('p');
    empty.className = 'empty';
    empty.textContent = query || (exploring && $('entry-type').value) ? '没有匹配的地点' : exploring && $('only-wish').checked
      ? '还没有想去的地方。点选地图上的地点，标记为「想去」。' : exploring ? '这里的地点你都去过了！' : '这里还没有标记，试试点选地图或搜索。';
    list.append(empty);
  }
  list.scrollTop = 0;
}

function resetSearch() {
  adding = false;
  $('search').value = '';
  $('search').placeholder = view !== 'explore' ? '搜索国家或地区'
    : $('only-wish').checked ? '搜索想去的国家或地区' : '搜索没去过的国家或地区';
}
$('search').oninput = renderList;
$('clear').onclick = () => { resetSearch(); renderList(); $('search').focus(); };
$('add').onclick = () => {
  const open = !adding;
  resetSearch();
  adding = open;
  region = '';
  resetMap();
  render();
  if (open) $('search').focus();
};
$('entry-type').onchange = () => { resetSearch(); render(); };
$('show-extra').onchange = () => { resetSearch(); render(); };
$('only-wish').onchange = () => { resetSearch(); render(); };
$('origin').onchange = () => { updatePins(); renderList(); };
for (const button of viewButtons) {
  button.onclick = () => {
    if (view === button.dataset.view) return;
    view = button.dataset.view;
    $('entry-type').value = '';
    $('only-wish').checked = false;
    resetSearch();
    render();
  };
}

function choose(status) {
  pendingStatus = status;
  $('visit-details').hidden = status === 'wish';
  for (const button of choices) button.setAttribute('aria-pressed', button.dataset.status === status);
}

function isMonth(value) {
  return /^\d{4}-\d{2}$/.test(value);
}

function tripSummary(visits) {
  if (visits.length > 1) return visits.length + ' 次行程';
  const { start, end } = visits[0];
  if (isMonth(start || end)) {
    const month = value => value.slice(0, 4) + '年' + Number(value.slice(5)) + '月';
    if (!start || !end || start === end) return month(start || end);
    return month(start) + ' 至 ' + month(end);
  }
  if (!start) return end + ' 返回';
  if (!end) return start + ' 出发';
  if (start === end) return start + ' 当天往返';
  return start + ' 至 ' + (start.slice(0, 4) === end.slice(0, 4) ? end.slice(5) : end);
}

function addVisit(visit = {}) {
  const row = $('visit-template').content.firstElementChild.cloneNode(true);
  const start = row.querySelector('[name=start]');
  const end = row.querySelector('[name=end]');
  const monthly = row.querySelector('.month-only input');
  monthly.checked = isMonth(visit.start || visit.end);
  const syncDates = () => {
    end.min = start.value;
    const reversed = end.value && end.value < start.value;
    end.setCustomValidity(reversed ? '返回时间不能早于出发时间' : '');
  };
  // Keep both drafts while editing. A known month never implies a particular day.
  const drafts = { date: {}, month: {} };
  let precision = monthly.checked ? 'month' : 'date';
  drafts[precision] = { ...visit };
  function showDates() {
    for (const field of [start, end]) {
      const label = field === start ? '出发' : '返回';
      field.parentElement.querySelector('span').textContent = label + (monthly.checked ? '月份' : '日期');
      field.type = precision;
      if (field.type === 'text') {
        field.placeholder = 'YYYY-MM';
        field.pattern = '[0-9]{4}-(0[1-9]|1[0-2])';
      }
      field.value = drafts[precision][field.name] || '';
    }
    syncDates();
  }
  monthly.onchange = () => {
    for (const field of [start, end]) {
      const key = field.name;
      if (precision === 'date' && field.value !== (drafts.date[key] || '')) {
        drafts.month[key] = field.value.slice(0, 7);
      }
      if (precision === 'month' && drafts.date[key]?.slice(0, 7) !== field.value) {
        drafts.date[key] = '';
      }
      drafts[precision][key] = field.value;
    }
    precision = monthly.checked ? 'month' : 'date';
    showDates();
  };
  start.oninput = end.oninput = syncDates;
  showDates();
  row.querySelector('button').onclick = () => {
    row.remove();
    if (!visitRows.children.length) addVisit();
  };
  visitRows.append(row);
  return start;
}

$('add-visit').onclick = () => addVisit().focus();

function readVisits() {
  const visits = [];
  for (const row of visitRows.children) {
    const [start, end] = row.querySelectorAll('input[name]');
    if (!start.reportValidity() || !end.reportValidity()) return null;
    if (start.value || end.value) visits.push({ start: start.value || null, end: end.value || null });
  }
  return visits.sort((a, b) => (b.start || b.end).localeCompare(a.start || a.end));
}

function openEditor(place) {
  clearHighlight();
  selected = place;
  showEntryDetails(place);
  $('crossing').hidden = place.code !== 'CY';
  $('extra-info').hidden = !place.extra;
  $('place-title').textContent = flag(place.code) + ' ' + displayName(place);
  $('place-info').textContent = place.en + ' · ' + place.region;
  $('distance').hidden = view !== 'explore';
  if (view === 'explore') {
    $('distance').textContent = '距' + $('origin').selectedOptions[0].text + '约 '
      + distanceTo(place).toLocaleString() + ' 公里（直线）';
  }
  const existing = footprints.get(place.code);
  $('remove').hidden = !existing;
  $('error').hidden = true;
  visitRows.replaceChildren();
  if (sharing.readOnly) {
    $('place-info').textContent+=' · '+(labels[existing?.status] || '没去过');
    travel.showRelated(place);
    editor.showModal();
    return;
  }
  const dates=travel.mapVisits(place.code,existing?.visits || []);
  if (dates.length) dates.forEach(addVisit);
  else addVisit();
  choose(existing?.status ?? 'wish');
  travel.showRelated(place);
  editor.showModal();
}
for (const button of choices) button.onclick = () => choose(button.dataset.status);
$('close').onclick = () => editor.close();
editor.oncancel = event => { if (saving) event.preventDefault(); };
$('save').onclick = () => save(pendingStatus);
$('remove').onclick = () => save(null);

async function save(status) {
  if (sharing.readOnly || saving || !selected || (!userId && !demoMode)) return;
  const request = generation;
  const code = selected.code;
  const name = selected.name;
  // Switching to the wishlist hides past trips without erasing them.
  const visits = status && status !== 'wish' ? readVisits() : footprints.get(code)?.visits || [];
  if (!visits) return;
  const storageCode = footprints.get(code)?.code || code;
  const record = { user_id: userId, code: storageCode, status, visits:travel.keepOriginals(code,visits) };
  const controls = editor.querySelectorAll('button, input');
  saving = true;
  controls.forEach(control => { control.disabled = true; });
  $('error').hidden = true;
  try {
    const result = demoMode ? {data:record} : status
      ? await cloud.from('ilr_footprints').upsert(record, { onConflict: 'user_id,code' }).select('code,status,visits').single()
      : await cloud.from('ilr_footprints').delete().eq('user_id', userId).eq('code', storageCode);
    if (generation !== request) return;
    if (result.error) throw result.error;
    if (status) footprints.set(code, result.data);
    else footprints.delete(code);
    editor.close();
    travel.refresh();
    if (!adding) resetSearch();
    render();
    notify(status ? name + ' · 已标记为' + labels[status] : '已移除 ' + name + ' 的标记');
  } catch {
    if (request === generation) {
      $('error').textContent = '保存失败，请检查网络后重试。';
      $('error').hidden = false;
    }
  } finally {
    if (request === generation) saving = false;
    editor.querySelectorAll('button, input').forEach(control => { control.disabled = false; });
  }
}

function svg(tag, attributes) {
  const element = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
  return element;
}

function drawMap(data) {
  land.append(svg('path', { d: data.grid, class: 'grid' }));
  for (const landmark of data.landmarks) {
    land.append(svg('path', { d: landmark.path, 'data-landmark': landmark.name }));
  }
  const dots = [];
  for (const place of places) {
    place.shapes = [];
    if (place.path) {
      const path = svg('path', { d: place.path, 'data-code': place.code });
      land.append(path);
      place.shapes.push(path);
    }
    if (place.small) {
      const dot = svg('circle', { cx: place.x, cy: place.y, 'data-code': place.code });
      dots.push(dot);
      place.shapes.push(dot);
    }
  }
  pins = data.pins;
  land.append(...dots, svg('g', { id: 'map-names', 'aria-hidden': 'true' }),
    svg('circle', { class: 'origin', id: 'start-pin' }));
}

let preview = null;

function clearHighlight(place) {
  if (!preview || (place && place !== preview.place)) return;
  const { shapes, timer, frame } = preview;
  clearTimeout(timer);
  if (frame != null) cancelAnimationFrame(frame);
  preview = null;
  $('locator').hidden = true;
  for (const shape of shapes) shape.classList.remove('focused');
}

function highlight(place) {
  clearHighlight();
  if (editor.open || pointers.size) return;
  const box = world.getBoundingClientRect();
  const point = new DOMPoint(place.x, place.y);
  const target = point.matrixTransform(land.getScreenCTM());
  const outside = target.x < box.left || target.x > box.right ||
    target.y < box.top || target.y > box.bottom;
  preview = { place, shapes: [] };
  // A passing pointer should never pull the map along with it.
  preview.timer = setTimeout(() => {
    if (outside) panToPreview(place);
    else showMarker(place);
  }, outside ? 480 : 120);
}

function panToPreview(place) {
  const box = world.getBoundingClientRect();
  const target = new DOMPoint(place.x, place.y).matrixTransform(land.getScreenCTM());
  const unit = world.getScreenCTM().a;
  // Move only the axes that need it. Leave room for neighbours near the edge.
  function shift(pixel, size) {
    if (pixel < 0) return (size * .22 - pixel) / unit;
    if (pixel > size) return (size * .78 - pixel) / unit;
    return 0;
  }
  const dx = shift(target.x - box.left, box.width);
  const dy = shift(target.y - box.top, box.height);
  const { x, y } = pan;
  const start = performance.now();
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  function step(now) {
    const t = reduced ? 1 : Math.min(1, Math.max(0, (now - start) / 340));
    const progress = t * t * (3 - 2 * t);
    setMap(scale, x + dx * progress, y + dy * progress);
    if (t < 1) preview.frame = requestAnimationFrame(step);
    else showMarker(place);
  }
  preview.frame = requestAnimationFrame(step);
}

function showMarker(place) {
  const box = world.getBoundingClientRect();
  const target = new DOMPoint(place.x, place.y).matrixTransform(land.getScreenCTM());
  const shapes = [...place.shapes, ...$('map-names').querySelectorAll('[data-code="' + place.code + '"]')];
  preview.shapes = shapes;
  for (const shape of shapes) shape.classList.add('focused');
  const marker = $('locator');
  const label = $('locator-name');
  const x = target.x - box.left;
  const y = target.y - box.top;
  marker.style.left = x + 'px';
  marker.style.top = y + 'px';
  label.textContent = flag(place.code) + ' ' + displayName(place);
  marker.hidden = false;
  // Clear both the overlay and the country tint even if the pointer stays put.
  preview.timer = setTimeout(() => clearHighlight(place), 2200);
  const left = Math.max(6, Math.min(x - label.offsetWidth / 2, box.width - label.offsetWidth - 6));
  label.style.left = (left - x) + 'px';
  label.style.top = (y < label.offsetHeight + 28 ? 22 : -label.offsetHeight - 22) + 'px';
}

window.addEventListener('blur', () => clearHighlight());

const center = { x: 600, y: 312 };
let scale = 1;
let pan = { x: 0, y: 0 };
const pointers = new Map();
let dragged = false;
let previousGesture = null;

function setMap(zoom, x, y) {
  const previousScale = scale;
  scale = Math.max(1, Math.min(24, zoom));
  const clamp = (v, limit) => Math.max(-limit, Math.min(limit, v));
  pan.x = clamp(x, center.x * (scale - 1));
  pan.y = clamp(y, center.y * (scale - 1));
  land.setAttribute('transform', 'translate(' + (center.x + pan.x) + ' ' + (center.y + pan.y)
    + ') scale(' + scale + ') translate(-600 -312)');
  $('shrink').disabled = scale <= 1;
  $('enlarge').disabled = scale >= 24;
  $('hint').hidden = true;
  if (scale !== previousScale) updatePins();
}
// Pixel offsets keep adjacent islands' names separate at the regional zoom.
const islandOffsets = {
  GS: [0, -48], BV: [0, -18], TF: [0, -36], HM: [-36, 16],
  GG: [-32, 20], JE: [16, 36], IM: [-20, -18]
};

function updatePins() {
  const unit = land.getScreenCTM()?.a;
  if (!unit || !$('start-pin')) return;
  renderNames(unit);
  for (const dot of land.querySelectorAll('circle[data-code]')) {
    const place = byCode.get(dot.dataset.code);
    const marked = (inChecklist(place) || footprints.has(place.code)) &&
      (dot.classList.contains('marked') || dot.classList.contains('wish'));
    const local = inChecklist(place) && place.region === region && (view === 'visited' || matchesView(place));
    dot.classList.toggle('local', local);
    const radius = local ? (islandOffsets[place.code] ? 4 : 2.6) : marked ? 2.2 : 1.2;
    dot.setAttribute('r', radius / unit);
    dot.style.display = local || marked || scale > 2.5 ? '' : 'none';
  }
  const pin = $('start-pin');
  pin.style.display = view === 'explore' ? '' : 'none';
  if (view === 'explore') {
    const id = $('origin').value;
    const [x, y] = pins[id] || [byCode.get(id).x, byCode.get(id).y];
    pin.setAttribute('cx', x);
    pin.setAttribute('cy', y);
    pin.setAttribute('r', 6 / scale);
  }
}
// Positions are in map units. Keep labels legible as the viewport and zoom change.
function renderNames(unit) {
  const group = $('map-names');
  group.replaceChildren();
  if (!region && view !== 'explore' && scale === 1) return;
  const offset = place => region && islandOffsets[place.code];
  const candidates = places.filter(place => (inChecklist(place) || !place.small) && (!region || place.region === region)
    && (view === 'visited' || matchesView(place))
    && (offset(place) || place.area * unit * unit > 550 || unit > 6 || footprints.get(place.code)?.status === 'wish'));
  candidates.sort((a, b) => Number(!!offset(b)) - Number(!!offset(a)) || b.area - a.area);
  const occupied = [];
  group.setAttribute('font-size', 12 / unit);
  group.setAttribute('stroke-width', 3 / unit);
  for (const place of candidates) {
    const [dx, dy] = offset(place) || [0, 0];
    const x = place.x * unit + dx;
    // Center the label inside the narrow middle of the mapped polygon.
    const y = (place.code === 'EH' ? 219.8 : place.y) * unit + dy;
    const half = place.name.length * 6 + 7;
    if (occupied.some(box => Math.abs(box.y - y) < 22 && Math.abs(box.x - x) < box.half + half)) continue;
    if (dy) {
      const line = svg('line', {
        x1: place.x, y1: place.y, x2: x / unit, y2: y / unit,
        'data-code': place.code, 'pointer-events': 'none'
      });
      group.append(line);
    }
    const node = svg('text', { x: x / unit, y: y / unit, 'data-code': place.code });
    // Let the underlying shape handle pointer hits when a long label can
    // cover a neighbour, while keeping displaced island labels clickable.
    if (!dy && places.some(other => other !== place &&
      Math.abs(other.x * unit - x) < half && Math.abs(other.y * unit - y) < 10)) continue;
    if (!dy && place.area * unit * unit < 2 * half * 24) node.setAttribute('pointer-events', 'none');
    node.textContent = place.name;
    group.append(node);
    occupied.push({ x, y, half });
  }
}
new ResizeObserver(() => {
  const place = preview?.place;
  clearHighlight();
  updatePins();
  if (place) highlight(place);
}).observe(world);

function resetMap() { setMap(1, 0, 0); }
function zoomAt(factor, start, end = start) {
  clearHighlight();
  const next = Math.max(1, Math.min(24, scale * factor));
  const ratio = next / scale;
  setMap(next, end.x - center.x - (start.x - center.x - pan.x) * ratio,
    end.y - center.y - (start.y - center.y - pan.y) * ratio);
}
function focusRegion(name) {
  const focus = {
    亚洲: [2.65, 850, 232], 欧洲: [6, 646, 134], 北美洲: [2.5, 305, 153],
    南美洲: [3, 418, 360], 非洲: [3, 660, 295], 大洋洲: [3, 1020, 364], 南极洲: [2, 646, 560]
  }[name];
  const [zoom, x, y] = focus;
  setMap(zoom, zoom * (center.x - x), zoom * (center.y - y));
}
$('enlarge').onclick = () => zoomAt(1.6, center);
$('shrink').onclick = () => zoomAt(1 / 1.6, center);
$('reset').onclick = () => { region = ''; resetSearch(); render(); resetMap(); };
$('expand').onclick = () => {
  clearHighlight();
  const expanded = document.body.classList.toggle('expanded');
  const title = expanded ? '退出全屏' : '全屏地图';
  $('expand').textContent = expanded ? '×' : '⛶';
  $('expand').title = title;
  $('expand').setAttribute('aria-label', title);
};
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !editor.open && document.body.classList.contains('expanded')) $('expand').click();
});
function point(event) {
  return new DOMPoint(event.clientX, event.clientY).matrixTransform(world.getScreenCTM().inverse());
}
function gesture() {
  const [first, second] = pointers.values();
  if (!second) return { point: first, distance: 0 };
  return {
    point: { x: (first.x + second.x) / 2, y: (first.y + second.y) / 2 },
    distance: Math.hypot(first.x - second.x, first.y - second.y)
  };
}
// Let the page scroll until a second finger starts a map gesture.
function keepMultiTouchOnMap(event) {
  if (event.touches.length > 1 && event.cancelable) event.preventDefault();
}
world.addEventListener('touchstart', keepMultiTouchOnMap, { passive: false });
world.addEventListener('touchmove', keepMultiTouchOnMap, { passive: false });

world.onpointerdown = event => {
  clearHighlight();
  if (event.button !== 0) return;
  if (!pointers.size) dragged = false;
  pointers.set(event.pointerId, point(event));
  world.setPointerCapture(event.pointerId);
  if (pointers.size > 1) dragged = true;
  previousGesture = gesture();
};
world.onpointermove = event => {
  if (!pointers.has(event.pointerId)) {
    if (event.pointerType === 'touch') return;
    const place = byCode.get(event.target.dataset.code);
    const landmark = event.target.dataset.landmark;
    $('hint').hidden = !place && !landmark;
    if (place || landmark) {
      const status = footprints.get(place?.code)?.status;
      $('hint').textContent = landmark || displayName(place) + ' · ' + (labels[status] || '没去过');
      const box = world.getBoundingClientRect();
      $('hint').style.left = Math.max(4, Math.min(box.width - $('hint').offsetWidth - 4, event.clientX - box.left + 14)) + 'px';
      $('hint').style.top = Math.max(5, event.clientY - box.top - 36) + 'px';
    }
    return;
  }
  pointers.set(event.pointerId, point(event));
  const next = gesture();
  const prev = previousGesture;
  if (!dragged) {
    const distance = Math.hypot(next.point.x - prev.point.x, next.point.y - prev.point.y);
    if (distance * world.getScreenCTM().a < (event.pointerType === 'touch' ? 8 : 4)) return;
  }
  dragged = true;
  if (event.pointerType === 'touch' && pointers.size === 1 && !document.body.classList.contains('expanded')) return;
  zoomAt(prev.distance ? next.distance / prev.distance : 1, prev.point, next.point);
  previousGesture = next;
};
world.onpointerleave = () => { $('hint').hidden = true; };
world.onpointerup = event => {
  if (!pointers.delete(event.pointerId)) return;
  if (pointers.size) previousGesture = gesture();
  if (dragged) return;
  const target = document.elementFromPoint(event.clientX, event.clientY);
  const place = byCode.get(target?.dataset.code);
  if (place) openEditor(place);
  else if (target?.dataset.landmark) notify(target.dataset.landmark);
};
world.onpointercancel = event => {
  pointers.delete(event.pointerId);
  if (pointers.size) previousGesture = gesture();
};
world.addEventListener('wheel', event => {
  clearHighlight();
  const expanded = document.body.classList.contains('expanded');
  const pixels = event.deltaMode === WheelEvent.DOM_DELTA_PIXEL;
  if (event.ctrlKey || (expanded && (!pixels || scale === 1))) {
    event.preventDefault();
    zoomAt(Math.exp(-event.deltaY * .006), point(event));
    return;
  }
  // Trackpads send two-finger swipes as pixel deltas. Let the page scroll at the map edges.
  if (scale === 1 || !pixels) return;
  const { x, y } = pan;
  const unit = world.getScreenCTM().a;
  setMap(scale, x - event.deltaX / unit, y - event.deltaY / unit);
  if (pan.x !== x || pan.y !== y) event.preventDefault();
}, { passive: false });

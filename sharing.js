// The session always belongs to the signed-in viewer. A shared view is a
// separate, server-authorized snapshot; it never replaces the auth user.
const sharing=(()=>{
  const el=id=>document.getElementById(id);
  const dialog=el('share-dialog');
  const form=el('share-form');
  const selector=el('share-switch');
  let active=null, timer, checking=false, switching=false, available=[];
  let viewRequest=0;
  const valid=id=>/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id || '');
  function link(id) {
    const url=new URL('./',location.href);
    if (valid(id)) url.searchParams.set('share',id);
    return url;
  }
  function updateAddress(id) {
    const url=link(id);
    url.hash=location.hash;
    history.replaceState(null,'',url.href);
  }
  function setSwitching(value) {
    switching=value;
    selector.disabled=value;
    // Keep the old title and data together until the new data is complete.
    for (const id of ['map-page','planner','manage-shares']) el(id).inert=value;
    el('atlas').setAttribute('aria-busy',String(value));
  }
  function closeDetails() {
    if (editor.open) editor.close();
    el('trip-detail').close();
    el('detail-content').replaceChildren();
    el('detail-name').textContent='';
  }
  function applyData(data) {
    closeDetails();
    selected=null;
    adding=false;
    visitRows.replaceChildren();
    clearHighlight();
    loadFootprints(data.footprints);
    travel.showSnapshot(data);
  }
  async function switchTo(id,revoked=false) {
    if (switching || !userId) return;
    const request=++viewRequest;
    checking=false;
    setSwitching(true);
    let committing=false;
    try {
      const rows=id ? await incoming(id) : available;
      if (request!==viewRequest) return;
      const next=rows.find(row=>row.share_id===id && row.snapshot) || null;
      if (id && !next && (!active || rows.some(row=>row.share_id===active.share_id))) {
        showViews(rows,active);
        notify('该共享已取消或不可用');
        return;
      }
      if (id && !next) revoked=true;
      if (revoked) {
        closeDetails();
        gate('共享已取消，正在返回我的足迹…');
      }
      const data=next ? next.snapshot : await travel.ownSnapshot();
      if (request!==viewRequest) return;
      committing=true;
      active=next;
      updateAddress(active?.share_id);
      showViews(rows,active);
      if (revoked) {
        el('gate').hidden=true;
        el('atlas').hidden=false;
        notify('共享已取消，已返回我的足迹');
      }
      applyData(data);
    } catch {
      if (request!==viewRequest) return;
      if (revoked || committing) {
        clearAccount();
        gate('无法读取足迹，请重新加载。','retry');
      } else {
        selector.value=active?.share_id || '';
        notify('切换失败，已保留当前足迹，请重试');
      }
    } finally {
      if (request===viewRequest) setSwitching(false);
    }
  }
  function remember() {
    const id=new URLSearchParams(location.search).get('share');
    try {
      sessionStorage.removeItem('been-share');
      if (valid(id)) sessionStorage.setItem('been-share',id);
    } catch {}
  }
  function reset() {
    viewRequest++;
    setSwitching(false);
    available=[];
    clearInterval(timer);
    checking=false;
    active=null;
    document.body.classList.remove('read-only');
    el('view-title').textContent='我的足迹';
    selector.replaceChildren();
    el('share-bar').hidden=true;
    el('shared-status').hidden=true;
    el('share-people').replaceChildren();
    el('share-message').textContent='';
    form.reset();
    dialog.close();
    closeDetails();
  }

  function showViews(rows,current) {
    // Retain menu labels only. Never reuse another person's data on a later switch.
    available=rows.map(({share_id,display_name})=>({share_id,display_name}));
    clearInterval(timer);
    if (current) timer=setInterval(recheck,60000);
    selector.replaceChildren(new Option('我的足迹',''));
    for (const row of rows) selector.append(new Option(row.display_name+' 的足迹',row.share_id));
    selector.value=current?.share_id || '';
    el('share-bar').hidden=!rows.length;
    el('shared-status').hidden=!current;
    el('view-title').textContent=current ? current.display_name+' 的足迹' : '我的足迹';
    document.body.classList.toggle('read-only',!!current);
  }
  selector.onchange=()=>switchTo(selector.value);
  async function incoming(id) {
    const {data,error}=await cloud.rpc('been_incoming',{requested:id || null});
    if (error || !Array.isArray(data)) throw Error('Sharing unavailable');
    return data;
  }
  async function load(request) {
    const url=new URL(location.href);
    let id=url.searchParams.get('share');
    try {
      id=id || sessionStorage.getItem('been-share');
    } catch {}
    if (!valid(id)) id=null;
    let rows;
    try { rows=await incoming(id); }
    catch {
      if (request!==generation) return null;
      if (id) {
        history.replaceState(null,'',link(id).href);
        throw Error('Sharing unavailable');
      }
      return null;
    }
    if (request!==generation) return null;
    try { sessionStorage.removeItem('been-share'); } catch {}
    active=rows.find(r=>r.share_id===id && r.snapshot) || null;
    if (id) {
      updateAddress(active?.share_id);
      if (!active) notify('当前账号无权查看或共享已取消，已打开自己的足迹');
    }
    showViews(rows,active);
    return active?.snapshot;
  }
  async function recheck() {
    if (!active || !userId || checking || switching || document.hidden) return;
    const request=viewRequest;
    checking=true;
    try {
      const rows=await incoming(active.share_id);
      if (request!==viewRequest) return;
      const next=rows.find(r=>r.share_id===active.share_id && r.snapshot);
      if (!next) {
        available=rows;
        return switchTo('',true);
      }
      if (JSON.stringify(active.snapshot)!==JSON.stringify(next.snapshot)) applyData(next.snapshot);
      active=next;
      showViews(rows,active);
    } catch {
      if (request===viewRequest) {
        clearAccount();
        gate('暂时无法核实共享权限，请重新加载。','retry');
      }
    } finally {
      if (request===viewRequest) checking=false;
    }
  }
  document.addEventListener('visibilitychange',recheck);
  window.addEventListener('focus',recheck);

  const message=text=>{el('share-message').textContent=text;};
  function action(label,fn) {
    const button=document.createElement('button');
    button.type='button';
    button.textContent=label;
    button.onclick=fn;
    return button;
  }
  async function listShares() {
    const request=generation;
    const box=el('share-people');
    const {data,error}=await cloud.from('been_shares').select('id,viewer_email,display_name').eq('owner_id',userId);
    if (request!==generation || !dialog.open) return;
    box.replaceChildren();
    if (error) { message('共享名单加载失败，请重新打开。'); return; }
    if (!data.length) box.textContent='暂未共享';
    if (data.length && !el('share-name').value) el('share-name').value=data[0].display_name;
    for (const row of data) {
      const item=document.createElement('div');
      const address=document.createElement('strong');
      address.textContent=row.viewer_email;
      item.append(address,action('复制链接',async()=>{
        const url=link(row.id).href;
        try { await navigator.clipboard.writeText(url); message('已复制，只有被授权的账号能打开。'); }
        catch { message(url); }
      }),action('取消共享',async e=>{
        if (active || request!==generation || !confirm('取消与 '+row.viewer_email+' 的共享？')) return;
        e.currentTarget.disabled=true;
        const result=await cloud.from('been_shares').delete().eq('owner_id',userId).eq('id',row.id).select('id');
        if (request!==generation) return;
        message(result.error ? '取消失败，请重试。' : '已取消共享。');
        await listShares();
      }));
      box.append(item);
    }
  }
  el('manage-shares').onclick=()=>{
    if (!userId || active) return;
    form.reset();
    message('');
    el('share-people').textContent='正在读取…';
    dialog.showModal();
    listShares();
  };
  el('share-close').onclick=()=>dialog.close();
  form.onsubmit=async e=>{
    e.preventDefault();
    const request=generation;
    if (!userId || active) return;
    const display_name=el('share-name').value.trim();
    const viewer_email=el('share-address').value.trim().toLowerCase();
    if (!display_name) return message('请填写显示给对方的名字。');
    if (viewer_email===el('email').textContent.toLowerCase()) return message('请填写对方的 Google 邮箱。');
    if (!confirm('允许 '+viewer_email+' 只读查看你的地图、旅行记录、日历和统计，包括未来行程和备注？')) return;
    el('share-grant').disabled=true;
    try {
      const {error}=await cloud.from('been_shares').insert({viewer_email,display_name});
      if (request!==generation) return;
      if (error) return message(error.code==='23505' ? '这个账号已有查看权限。' : '未能共享，请检查邮箱后重试。');
      el('share-address').value='';
      message('已授权。复制链接发给对方即可。');
      await listShares();
    } finally { el('share-grant').disabled=false; }
  };
  return {load,remember,reset,get readOnly(){ return !!active; }};
})();

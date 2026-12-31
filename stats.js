// Input is the same normalized, deduplicated list used by the calendar.
const tripStats = (() => {
  function group(rows) {
    const groups = [];
    let active;
    for (const t of [...rows].sort((a,b)=>a.start.localeCompare(b.start))) {
      // The first/last days of an approximate month are display bounds only.
      if (t.rough || t.single) {
        groups.push({start:t.start,end:t.end,partial:true,entries:[t]});
      } else if (active && t.start<=active.end) {
        active.entries.push(t);
        if (t.end>active.end) active.end=t.end;
      } else {
        active={start:t.start,end:t.end,entries:[t]};
        groups.push(active);
      }
    }
    return groups;
  }

  function history(rows, now) {
    // Month-only plans have no known departure day. A dated map visit
    // already marked as visited can be counted in the current month.
    const started=rows.filter(t=>t.start<=now &&
      (!t.rough || t.source==='map' || t.start.slice(0,7)<now.slice(0,7)));
    return group(started);
  }

  function summarize(groups, now, year, priorPlaces=[]) {
    const from=year ? year+'-01-01' : '0001-01-01';
    const to=year && year+'-12-31'<now ? year+'-12-31' : now;
    const months=Array.from({length:12},()=>[]);
    const previous=new Set(priorPlaces);
    const places=new Map();
    let days=0, count=0, partial=0;
    for (const g of groups) {
      if (g.start>to) continue;
      if (g.start>=from) {
        months[Number(g.start.slice(5,7))-1].push(g);
        count++;
      }
      const seen=new Set();
      for (const t of g.entries) {
        const key=t.code || t.country.trim().toLowerCase();
        if (t.start<from) previous.add(key);
        if (t.end<from || t.start>to || seen.has(key)) continue;
        seen.add(key);
        if (!places.has(key)) places.set(key,{code:t.code,name:t.country,count:0});
        places.get(key).count++;
      }
      if (g.end<from) continue;
      if (g.partial) { partial++; continue; }
      const a=g.start<from ? from : g.start;
      const b=g.end>to ? to : g.end;
      days+=(Date.parse(b)-Date.parse(a))/86400000+1;
    }
    for (const [key,p] of places) p.fresh=!previous.has(key);
    const ranked=[...places.values()].sort((a,b)=>b.count-a.count || a.name.localeCompare(b.name,'zh-CN'));
    return {months,days,count,partial,ranked,fresh:ranked.filter(p=>p.fresh).length};
  }
  return {group,history,summarize};
})();
if (typeof module!=='undefined') module.exports=tripStats;

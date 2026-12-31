const test = require('node:test');
const assert = require('node:assert/strict');
const stats = require('./stats.js');
const trip = (country,start,end=start) => ({country,start,end});
const report = (rows,year,now='2028-12-31') => stats.summarize(stats.history(rows,now),now,year);

test('nested and overlapping visits share one trip, with each destination counted once',()=>{
  const rows=[
    trip('B','2028-04-03'),trip('A','2028-04-04','2028-04-07'),
    trip('A','2028-04-01','2028-04-05'),trip('C','2028-04-07','2028-04-08'),
    trip('A','2028-04-09')
  ];
  const s=report(rows,'2028');
  assert.equal(s.count,2);
  assert.equal(s.days,9);
  assert.equal(s.months[3][0].entries.length,4);
  assert.deepEqual(s.ranked.map(p=>[p.name,p.count]),[['A',2],['B',1],['C',1]]);
});

test('a trip spanning New Year departs once, with days and destinations in their actual years',()=>{
  const rows=[trip('A','2027-12-30','2028-01-04'),trip('B','2028-01-02'),trip('C','2028-01-04')];
  const now='2028-01-03';
  const before=report(rows,'2027',now);
  const current=report(rows,'2028',now);
  const all=report(rows,'',now);
  assert.deepEqual([before.count,before.days,before.fresh],[1,2,1]);
  assert.deepEqual([current.count,current.days,current.fresh,current.ranked.length],[0,3,1,2]);
  assert.deepEqual([all.count,all.days,all.ranked.length],[1,5,2]);
});

test('month-only and incomplete records add no invented days or overlap',()=>{
  const rows=[
    {...trip('A','2028-02-01','2028-02-29'),rough:true},
    trip('B','2028-02-28','2028-03-01'),
    {...trip('C','2028-02-29'),single:' 出发'},
    {...trip('D','2028-12-01','2028-12-31'),rough:true}
  ];
  const s=report(rows,'2028','2028-12-10');
  assert.deepEqual([s.count,s.days,s.partial,s.months[1].length],[3,3,2,3]);
});

test('first record follows the earliest known year and normalized code',()=>{
  const rows=[
    {...trip('One','2028-01-01'),code:'AA'},
    {...trip('Uno','2026-12-01'),code:'AA'},
    trip('Two','2028-06-30')
  ];
  const s=report(rows,'2028');
  assert.equal(s.fresh,1);
  assert.equal(s.ranked.find(p=>p.fresh).name,'Two');
  assert.equal(report(rows,'').ranked.length,2);
  assert.equal(report([],'2028').days,0);
});

test('a previously known destination keeps its trips, days and rank without a first visit tag',()=>{
  const now='2028-12-31';
  const history=stats.history([{...trip('A','2028-10-01','2028-10-03'),code:'AA'}],now);
  const s=stats.summarize(history,now,'2028',['AA']);
  assert.deepEqual([s.count,s.days,s.ranked[0].count,s.fresh],[1,3,1,0]);
  assert.equal(stats.summarize(history,now,'2028').fresh,1);
});

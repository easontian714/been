const test = require('node:test');
const assert = require('node:assert/strict');
const { sampleTrips } = require('./demo.js');
const { places } = require('./world.json');

test('all demo destinations exist and each trip is uniquely editable', () => {
  const { plans, footprints } = sampleTrips(places);
  const codes = new Map(places.map(p => [p.code,p.name]));
  assert.ok(footprints.every(p => codes.has(p.code)));
  const names = new Set(footprints.map(p => codes.get(p.code)));
  assert.ok(plans.every(t => names.has(t.country)));
  assert.equal(new Set(plans.map(t => t.id)).size, plans.length);
  assert.equal(new Set(footprints.map(p => p.code)).size, footprints.length);
});

test('calendar has current, past and planned trips over New Year and leap day', () => {
  for (const date of ['2027-12-31','2028-01-01','2028-02-29']) {
    const { plans } = sampleTrips(places,new Date(date+'T00:05:00'));
    assert.ok(plans.some(t => t.start_date <= date && t.end_date >= date));
    assert.ok(plans.some(t => t.end_date < date));
    assert.ok(plans.some(t => t.start_date > date));
  }
});

test('temporary edits never carry over to a fresh example', () => {
  const first = sampleTrips(places);
  first.plans[0].cities.push('edited');
  first.footprints[0].visits.push({start:'2027-01-01'});
  const fresh = sampleTrips(places);
  assert.ok(!fresh.plans[0].cities.includes('edited'));
  assert.deepEqual(fresh.footprints[0].visits,[]);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MIN,
  LIMIT,
  act,
  advance,
  claim,
  empty,
  make,
  importItems,
  repeatLabel,
} from '../public/js/schedule.js';

process.env.TZ = 'America/New_York';
const base = new Date(2026, 2, 6, 8, 15).getTime(); // Friday before US spring DST change
function fixture(repeat = 0) {
  const d = empty();
  d.items.push(make('Drink water', base, repeat, 'a'));
  return d;
}

test('only due items are claimed, once and in order', () => {
  const d = fixture();
  d.items.push(make('Read', base - 1, 0, 'b'));
  assert.deepEqual(claim(d, base - 2), []);
  assert.deepEqual(
    claim(d, base).map((x) => x.id),
    ['b', 'a'],
  );
  assert.equal(claim(d, base + MIN).length, 0);
});
test('an overdue one-time task remains visible through reload until completed', () => {
  const d = fixture();
  claim(d, base + 5 * MIN);
  const copy = JSON.parse(JSON.stringify(d));
  assert.equal(copy.items[0].state, 'ringing');
  assert.ok(act(copy, 'a', 'done', base + 6 * MIN));
  assert.equal(copy.items.length, 0);
  assert.equal(copy.history.length, 1);
  assert.equal(act(copy, 'a', 'done', base + 7 * MIN), false);
});
test('snoozing keeps the interval anchored and rejects stale actions from another tab', () => {
  const d = fixture(15);
  claim(d, base);
  act(d, 'a', 'snooze', base + MIN, base);
  assert.equal(d.items[0].due, base + 6 * MIN);
  claim(d, base + 6 * MIN);
  assert.equal(act(d, 'a', 'done', base + 6 * MIN, base), false);
  act(d, 'a', 'done', base + 6 * MIN, base + 6 * MIN);
  assert.equal(d.items[0].due, base + 15 * MIN);
});
test('skip missed intervals rather than queueing a backlog', () => {
  const d = fixture(30);
  claim(d, base + 250 * MIN);
  act(d, 'a', 'done', base + 250 * MIN);
  assert.equal(d.items[0].due, base + 270 * MIN);
  assert.equal(repeatLabel(120), 'Every 2 hours');
});
test('calendar recurrence follows local time across a DST boundary', () => {
  for (const [r, day] of [
    ['daily', 8],
    ['weekdays', 9],
    ['weekly', 13],
  ]) {
    const item = fixture(r).items[0];
    const next = advance(item, new Date(2026, 2, 7, 11).getTime());
    assert.equal(next, new Date(2026, 2, day, 8, 15).getTime());
  }
});
test('pause prevents firing, resume handles an overdue time and delete removes it', () => {
  const d = fixture();
  act(d, 'a', 'pause', base - 3 * MIN);
  assert.equal(claim(d, base + 2 * MIN).length, 0);
  act(d, 'a', 'resume', base + 2 * MIN);
  assert.equal(d.items[0].due, base + 5 * MIN);
  act(d, 'a', 'delete', base);
  assert.equal(d.items.length, 0);
});
test('imports validate the entire file and deduplicate', () => {
  const d = empty(),
    copy = { app: 'jetping-1', items: fixture().items };
  assert.equal(importItems(d, copy), 1);
  assert.equal(importItems(d, copy), 0);
  assert.notEqual(d.items[0].id, 'a');
  const invalid = [
    { ...copy.items[0], title: 'another' },
    { ...copy.items[0], repeat: -5 },
  ];
  assert.throws(() => importItems(d, { ...copy, items: invalid }));
  assert.throws(() => importItems(d, { ...copy, items: Array(LIMIT + 1).fill(copy.items[0]) }));
  assert.equal(d.items.length, 1);
});
test('completion history stays bounded', () => {
  const d = fixture(1);
  for (let i = 0; i < 105; i++) {
    claim(d, base + i * MIN);
    act(d, 'a', 'done', base + i * MIN);
  }
  assert.equal(d.history.length, 100);
  assert.equal(d.history[0].at, base + 104 * MIN);
});

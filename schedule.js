// Epoch times make sleep/resume safe. "base" stays fixed during a snooze.
export const MIN = 60_000;
export const LIMIT = 250;
export function empty() {
  return { version: 1, items: [], history: [] };
}
export function make(title, due, repeat = 0, id = crypto.randomUUID()) {
  const d = new Date(due);
  return {
    id,
    title: title.trim(),
    base: due,
    due,
    repeat,
    hour: d.getHours(),
    minute: d.getMinutes(),
    state: 'scheduled',
  };
}
export function advance(item, now) {
  if (!item.repeat) return null;
  if (typeof item.repeat === 'number') {
    const step = item.repeat * MIN;
    return item.base + Math.max(1, Math.floor((now - item.base) / step) + 1) * step;
  }
  // Keep a wall-clock time across daylight saving changes. Skip missed days.
  const d = new Date(Math.max(now, item.base));
  d.setHours(item.hour, item.minute, 0, 0);
  const weekday = new Date(item.base).getDay();
  while (
    d.getTime() <= Math.max(item.base, now) ||
    (item.repeat === 'weekly' && d.getDay() !== weekday) ||
    (item.repeat === 'weekdays' && [0, 6].includes(d.getDay()))
  ) {
    d.setDate(d.getDate() + 1);
    d.setHours(item.hour, item.minute, 0, 0);
  }
  return d.getTime();
}
export function claim(data, now) {
  const ready = data.items.filter((x) => x.state === 'scheduled' && x.due <= now);
  for (const x of ready) x.state = 'ringing';
  return ready.sort((a, b) => a.due - b.due);
}
export function act(data, id, action, now, expectedDue) {
  const x = data.items.find((i) => i.id === id);
  if (!x || (expectedDue !== undefined && x.due !== expectedDue)) return false;
  if (action === 'delete') data.items = data.items.filter((i) => i !== x);
  else if (action === 'pause' && x.state === 'scheduled') {
    x.remaining = Math.max(1000, x.due - now);
    x.state = 'paused';
  } else if (action === 'resume' && x.state === 'paused') {
    if (x.due <= now) {
      x.due = advance(x, now) ?? now + x.remaining;
      x.base = x.due;
    }
    delete x.remaining;
    x.state = 'scheduled';
  } else if (action === 'snooze' && x.state === 'ringing') {
    x.due = now + 5 * MIN;
    x.state = 'scheduled';
  } else if (action === 'done' && x.state === 'ringing') {
    data.history.unshift({ title: x.title, at: now });
    data.history.length = Math.min(100, data.history.length);
    const next = advance(x, now);
    if (next) {
      x.base = x.due = next;
      x.state = 'scheduled';
    } else data.items = data.items.filter((i) => i !== x);
  } else return false;
  return true;
}
export function repeatLabel(r) {
  if (!r) return 'Once';
  if (typeof r === 'string') return { daily: 'Daily', weekdays: 'Weekdays', weekly: 'Weekly' }[r];
  if (r === 60) return 'Every hour';
  return r % 60 ? 'Every ' + r + ' min' : 'Every ' + r / 60 + ' hours';
}
function integer(n, low, high) {
  return Number.isSafeInteger(n) && n >= low && n <= high;
}
export function importItems(data, copy) {
  const validTime = (n) => integer(n, 1, 8e13);
  if (copy?.app !== 'jetping-1' || !Array.isArray(copy.items) || copy.items.length > LIMIT)
    throw Error('Choose a Jetping reminders file.');
  const additions = [];
  for (const x of copy.items) {
    if (
      !x ||
      typeof x.title !== 'string' ||
      !x.title.trim() ||
      x.title.length > 100 ||
      !validTime(x.due) ||
      !validTime(x.base) ||
      !integer(x.hour, 0, 23) ||
      !integer(x.minute, 0, 59) ||
      !(integer(x.repeat, 0, 525600) || ['daily', 'weekly', 'weekdays'].includes(x.repeat)) ||
      !['paused', 'ringing', 'scheduled'].includes(x.state) ||
      (x.state === 'paused' && !validTime(x.remaining))
    )
      throw Error('This reminders file is invalid.');
    if (
      [...data.items, ...additions].some(
        (i) => i.title === x.title && i.due === x.due && i.repeat === x.repeat,
      )
    )
      continue;
    const out = make(x.title, x.due, x.repeat);
    Object.assign(out, { base: x.base, hour: x.hour, minute: x.minute });
    if (x.state === 'paused') {
      out.state = 'paused';
      out.remaining = x.remaining;
    }
    additions.push(out);
  }
  if (additions.length + data.items.length > LIMIT) throw Error('You can have up to 250 reminders.');
  data.items.push(...additions);
  return additions.length;
}

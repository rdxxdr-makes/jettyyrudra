import { empty, MIN, LIMIT, act, make, claim, repeatLabel, importItems } from './schedule.js';
import { icon, fillIcons } from './icons.js';
import { Flight } from './flight.js';
import { repository } from './config.js';

const $ = (id) => document.getElementById(id);
const all = (query) => [...document.querySelectorAll(query)];
const native = window.jetDesktop;
const dataKey = 'jetping-reminders-v1',
  prefKey = 'jetping-prefs-v1';
const defaults = { alerts: false, sound: true, reduced: false };
let mode = 'delay',
  delay = 15,
  editing = null,
  tab = 'items',
  storageOK = true;
let memory = empty(),
  prefs = { ...defaults },
  preview = null,
  pip = null,
  pipFlight = null;
let context,
  toastTimer,
  polling = false,
  lastMinute = 0,
  lastDate = localDateNow();
function localDateNow() {
  return new Date().toDateString();
}
const dismissed = new Set();
const webFlight = new Flight($('fly'), answer);
const keyOf = (x) => x.id + ':' + x.due;
const pad = (n) => String(n).padStart(2, '0');
const localDate = (d) => [d.getFullYear(), pad(d.getMonth() + 1), pad(d.getDate())].join('-');
const byDue = (a, b) => Number(a.state === 'paused') - Number(b.state === 'paused') || a.due - b.due;
const allowed = () => 'Notification' in window && Notification.permission === 'granted';
const prefMotion = () => prefs.reduced || matchMedia('(prefers-reduced-motion: reduce)').matches;
const channel = 'BroadcastChannel' in window ? new BroadcastChannel('jetping-presence') : null;
let pipOwnerUntil = 0;
function padTime(at) {
  const date = new Date(at);
  const day =
    date.toDateString() === new Date().toDateString()
      ? 'Today'
      : date.toLocaleDateString(undefined, {
          month: 'short',
          day: 'numeric',
          ...(date.getFullYear() !== new Date().getFullYear() && { year: 'numeric' }),
        });
  return day + ', ' + date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}
function toast(msg) {
  clearTimeout(toastTimer);
  $('message').textContent = msg;
  $('message').hidden = false;
  toastTimer = setTimeout(() => ($('message').hidden = true), 3900);
}
function storageFailed() {
  storageOK = false;
  $('note').textContent = 'Storage is unavailable. Reminders will disappear on reload.';
}
function read() {
  if (storageOK) {
    try {
      memory = JSON.parse(localStorage.getItem(dataKey)) || empty();
    } catch {
      storageFailed();
    }
  }
  return memory;
}
// Lock only the short read-modify-write. Never keep a lock during an animation or OS prompt.
async function change(fn) {
  function run() {
    const data = read();
    const result = fn(data);
    if (storageOK) {
      try {
        const encoded = JSON.stringify(data);
        if (localStorage.getItem(dataKey) !== encoded) localStorage.setItem(dataKey, encoded);
      } catch {
        storageFailed();
      }
    }
    render(data);
    return result;
  }
  return navigator.locks ? navigator.locks.request(dataKey, run) : run();
}
function getPrefs() {
  try {
    prefs = { ...defaults, ...JSON.parse(localStorage.getItem(prefKey)) };
  } catch {
    storageFailed();
  }
  refreshPrefs();
}
function savePrefs() {
  try {
    localStorage.setItem(prefKey, JSON.stringify(prefs));
  } catch {
    storageFailed();
  }
  refreshPrefs();
}
function refreshPrefs() {
  document.documentElement.classList.toggle('reduced', prefs.reduced);
  $('audio').innerHTML = icon(prefs.sound ? 'volume' : 'muted', 21);
  $('audio').title = prefs.sound ? 'Mute chime' : 'Enable chime';
  $('audio').setAttribute('aria-pressed', String(prefs.sound));
  const on = !!(prefs.alerts && allowed());
  $('alerts').classList.toggle('on', on);
  $('alerts').querySelector('span').textContent = on ? 'Alerts on' : 'Enable alerts';
  $('alerts').setAttribute('aria-pressed', String(on));
}
function unlockAudio() {
  if (!prefs.sound || !window.AudioContext) return;
  try {
    context ??= new AudioContext();
    if (context.state === 'suspended') context.resume().catch(() => {});
  } catch {
    /* The visual reminder stays usable without audio. */
  }
}
function chime() {
  if (!prefs.sound) return;
  unlockAudio();
  if (!context || context.state !== 'running') return;
  for (const [i, pitch] of [659.25, 987.77, 1318.51].entries()) {
    const note = context.createOscillator(),
      gain = context.createGain();
    const t = context.currentTime + i * 0.115;
    note.frequency.value = pitch;
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(0.085, t + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.66);
    note.connect(gain).connect(context.destination);
    note.start(t);
    note.stop(t + 0.7);
  }
}
function dialog(title, html) {
  $('panelTitle').textContent = title;
  $('panelBody').innerHTML = html;
  if (!$('panel').open) $('panel').showModal();
}
function closePanel() {
  $('panel').close();
}
$('close').onclick = closePanel;
$('panel').addEventListener('click', (e) => {
  if (e.target !== $('panel')) return;
  const box = $('panel').getBoundingClientRect();
  if (e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom)
    closePanel();
});
async function toggleAlerts() {
  if (prefs.alerts && allowed()) {
    prefs.alerts = false;
    savePrefs();
    toast('System alerts off. Jettyrudra still appears in the app.');
    return;
  }
  if (!('Notification' in window) || !isSecureContext) {
    dialog(
      'Browser alerts',
      '<p>This browser can’t show system alerts here. Use HTTPS in a supported browser. On iPhone or iPad, try adding the site to your Home Screen first.</p><p>You can still use reminders while this page is open.</p>',
    );
    return;
  }
  let permission = Notification.permission;
  if (permission === 'default') {
    try {
      permission = await Notification.requestPermission();
    } catch {
      permission = 'denied';
    }
  }
  prefs.alerts = permission === 'granted';
  savePrefs();
  if (prefs.alerts) toast('Alerts enabled. Keep this tab open for reminders.');
  else if (permission === 'denied')
    dialog(
      'Alerts are blocked',
      '<p>Jettyrudra can still remind you on this page. To enable system alerts, allow notifications in your browser’s site settings, then try again.</p>',
    );
  else toast('System alerts are still off.');
}
async function announce(item, count) {
  if (prefs.sound) setTimeout(chime, prefMotion() ? 0 : 565);
  if (native || !prefs.alerts || !allowed()) return;
  const options = {
    body: item.title + (count > 1 ? '  (+' + (count - 1) + ' more)' : ''),
    tag: keyOf(item),
    icon: './assets/icon-192.png',
    silent: !prefs.sound,
  };
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    if (reg?.active) await reg.showNotification('Jetping reminder', options);
    else {
      const toastAlert = new Notification('Jetping reminder', options);
      toastAlert.onclick = () => {
        window.focus();
        toastAlert.close();
      };
    }
  } catch {
    toast('The browser couldn’t display a system alert.');
  }
}
function clearNotice(key) {
  if (native || !navigator.serviceWorker || !allowed()) return;
  navigator.serviceWorker
    .getRegistration()
    .then((r) => r?.getNotifications({ tag: key }))
    .then((list) => list?.forEach((n) => n.close()))
    .catch(() => {});
}
function refreshFlight(data) {
  const ringingKeys = new Set(data.items.filter((x) => x.state === 'ringing').map(keyOf));
  for (const key of dismissed) if (!ringingKeys.has(key)) dismissed.delete(key);
  const active = data.items.filter((x) => x.state === 'ringing' && !dismissed.has(keyOf(x))).sort(byDue);
  const due = active[0];
  if (due) preview = null;
  const msg = due
    ? { key: keyOf(due), title: due.title, id: due.id, due: due.due, reduced: prefMotion() }
    : preview;
  if (native) native.show(msg);
  else {
    const floating = pip && !pip.closed;
    const elsewhere = !floating && Date.now() < pipOwnerUntil && !preview;
    webFlight.show(floating || elsewhere ? null : msg);
    if (floating) {
      const next = data.items.filter((x) => x.state !== 'paused').sort(byDue)[0];
      const doc = pip.document;
      doc.getElementById('miniTitle').textContent = next?.title || 'Jettyrudra is ready';
      doc.getElementById('miniLabel').textContent = next ? 'Next reminder' : 'Jetping';
      doc.getElementById('miniTime').textContent = next
        ? padTime(next.due)
        : 'Set a reminder in the main tab.';
      doc.getElementById('miniIdle').style.visibility = msg ? 'hidden' : 'visible';
      pipFlight.show(msg);
    }
  }
}
async function answer(action, msg) {
  if (!msg) return;
  if (msg.preview) {
    preview = null;
    refreshFlight(read());
  } else if (action === 'dismiss') {
    dismissed.add(msg.key);
    refreshFlight(read());
  } else if (['done', 'snooze'].includes(action)) {
    const changed = await change((data) => act(data, msg.id, action, Date.now(), msg.due));
    if (changed) {
      clearNotice(msg.key);
      toast(action === 'done' ? 'Reminder completed' : 'Snoozed for 5 minutes');
    }
  }
}
function runPreview() {
  const data = read();
  if (data.items.some((x) => x.state === 'ringing' && !dismissed.has(keyOf(x)))) {
    toast('Finish or dismiss your current reminder first.');
    return;
  }
  if (preview) {
    answer('dismiss', preview);
    return;
  }
  preview = {
    key: 'preview-' + Date.now(),
    title: $('task').value.trim() || 'Time to drink water!',
    preview: true,
    reduced: prefMotion(),
  };
  refreshFlight(data);
  setTimeout(chime, prefMotion() ? 0 : 565);
}
function rowButton(action, label, symbol, wide = false) {
  return (
    '<button class="' +
    (wide ? 'pill' : 'bare') +
    '" title="' +
    label +
    '" aria-label="' +
    label +
    '" data-act="' +
    action +
    '">' +
    icon(symbol, 17) +
    (wide ? label : '') +
    '</button>'
  );
}
function render(data = read()) {
  const list = $('list'),
    past = tab === 'history';
  const rows = past ? data.history : [...data.items].sort(byDue);
  $('count').textContent = rows.length;
  $('clear').hidden = !past || !rows.length;
  list.replaceChildren();
  if (!rows.length)
    list.innerHTML =
      '<div class="empty"><div class="itemIcon">' +
      icon(past ? 'done' : 'clock', 22) +
      '</div><span>' +
      (past ? 'Completed reminders will appear here.' : 'No upcoming reminders. Give Jettyrudra a task above.') +
      '</span></div>';
  for (const x of rows) {
    const el = document.createElement('article');
    const paused = x.state === 'paused',
      due = x.state === 'ringing';
    el.className = 'item';
    const symbol = past
      ? 'done'
      : paused
        ? 'pause'
        : due
          ? 'ring'
          : x.title === 'Drink water'
            ? 'water'
            : x.title === 'Stretch'
              ? 'stretch'
              : x.title === 'Take a break'
                ? 'cup'
                : 'clock';
    el.innerHTML =
      '<div class="itemIcon">' +
      icon(symbol, 22) +
      '</div><div class="itemText"><strong></strong><small></small></div>';
    el.querySelector('strong').textContent = x.title;
    el.querySelector('small').textContent = past
      ? 'Completed · ' + padTime(x.at)
      : (paused ? 'Paused · ' : due ? 'Due now · ' : x.base !== x.due ? 'Snoozed · ' : '') +
        padTime(x.due) +
        ' · ' +
        repeatLabel(x.repeat);
    if (!past) {
      const actions = document.createElement('div');
      actions.className = 'actions';
      actions.innerHTML =
        (due
          ? rowButton('snooze', 'Snooze 5 min', 'clock', true) + rowButton('done', 'Done', 'done', true)
          : rowButton(paused ? 'resume' : 'pause', paused ? 'Resume' : 'Pause', paused ? 'play' : 'pause')) +
        rowButton('edit', 'Edit', 'edit') +
        rowButton('delete', 'Delete', 'delete');
      actions.onclick = async (e) => {
        const action = e.target.closest('button')?.dataset.act;
        if (!action) return;
        if (action === 'edit') return startEdit(x);
        if (action === 'delete') return confirmRemove(x);
        await answerOrChange(action, x);
      };
      el.append(actions);
    }
    list.append(el);
  }
  const total = data.items.filter((x) => x.state === 'ringing').length;
  document.title = (total ? '(' + total + ') ' : '') + 'Jetping • Your flying reminder buddy';
  refreshFlight(data);
}
function answerOrChange(action, x) {
  if (['snooze', 'done'].includes(action)) return answer(action, { ...x, key: keyOf(x) });
  return change((data) => act(data, x.id, action, Date.now(), x.due));
}
function confirmRemove(x) {
  dialog(
    'Delete reminder?',
    '<p class="break" id="removeText"></p><div class="actionRow"><button class="primary" id="confirm">Delete</button><button class="pill" id="cancel">Cancel</button></div>',
  );
  $('removeText').textContent = x.title;
  $('cancel').onclick = closePanel;
  $('confirm').onclick = async () => {
    await answerOrChange('delete', x);
    if (editing?.id === x.id) resetForm();
    clearNotice(keyOf(x));
    closePanel();
  };
}
async function poll() {
  if (polling) return;
  polling = true;
  try {
    const now = Date.now();
    if (read().items.some((x) => x.state === 'scheduled' && x.due <= now)) {
      const batch = await change((data) => claim(data, Date.now()));
      if (batch.length) announce(batch[0], batch.length);
    }
    const minute = Math.floor(now / MIN);
    if (minute !== lastMinute) {
      lastMinute = minute;
      $('date').min = localDate(new Date());
      if (lastDate !== localDateNow()) {
        lastDate = localDateNow();
        render();
      }
    }
  } finally {
    polling = false;
  }
}
// Composer
function mark(query, field, value) {
  for (const b of all(query)) b.setAttribute('aria-pressed', String(b.dataset[field] === String(value)));
}
function toggleFields(id, show) {
  $(id).hidden = !show;
  for (const el of $(id).querySelectorAll('input, select')) el.disabled = !show;
}
function refreshForm() {
  mark('[data-min]', 'min', delay);
  mark('[data-mode]', 'mode', mode);
  mark('[data-task]', 'task', $('task').value);
  toggleFields('delay', mode === 'delay');
  toggleFields('custom', mode === 'delay' && !delay);
  toggleFields('clock', mode === 'clock');
  toggleFields('interval', $('repeat').value === 'custom');
  $('error').hidden = true;
}
function setDate(due) {
  const d = new Date(Math.ceil(due / MIN) * MIN);
  $('date').value = localDate(d);
  $('time').value = pad(d.getHours()) + ':' + pad(d.getMinutes());
}
function resetForm() {
  $('composer').reset();
  editing = null;
  mode = 'delay';
  delay = 15;
  $('cancelEdit').hidden = true;
  $('titleText').textContent = 'Set a reminder';
  $('submit').querySelector('span').textContent = 'Set reminder';
  setDate(Date.now() + delay * MIN);
  refreshForm();
}
function startEdit(x) {
  resetForm();
  editing = x;
  mode = 'clock';
  $('cancelEdit').hidden = false;
  $('titleText').textContent = 'Edit reminder';
  $('submit').querySelector('span').textContent = 'Save changes';
  $('task').value = x.title;
  setDate(Math.max(x.due, Date.now() + MIN));
  $('repeat').value = String(x.repeat);
  if (!$('repeat').value) {
    $('repeat').value = 'custom';
    $('frequency').value = x.repeat;
  }
  refreshForm();
  $('composer').scrollIntoView({ block: 'center', behavior: prefMotion() ? 'instant' : 'smooth' });
  $('task').focus({ preventScroll: true });
}
$('task').oninput = refreshForm;
for (const b of all('[data-task]'))
  b.onclick = () => {
    $('task').value = b.dataset.task;
    refreshForm();
  };
for (const b of all('[data-mode]'))
  b.onclick = () => {
    mode = b.dataset.mode;
    refreshForm();
  };
for (const b of all('[data-min]'))
  b.onclick = () => {
    delay = Number(b.dataset.min);
    refreshForm();
    if (!delay) $('amount').focus();
  };
$('repeat').onchange = refreshForm;
$('cancelEdit').onclick = resetForm;
$('composer').onsubmit = async (e) => {
  e.preventDefault();
  const title = $('task').value.trim();
  const minutes = delay || Number($('amount').value) * Number($('unit').value);
  const dt = $('date').value + 'T' + $('time').value;
  const due = mode === 'delay' ? Date.now() + minutes * MIN : new Date(dt).getTime();
  const r = $('repeat').value;
  const repeat = r === 'custom' ? Number($('frequency').value) : Number.isNaN(Number(r)) ? r : Number(r);
  function problem(msg) {
    $('error').textContent = msg;
    $('error').hidden = false;
  }
  if (!title) return problem('Enter a reminder first.');
  if (!Number.isFinite(due) || due <= Date.now() || due > 8e13)
    return problem('Choose a time in the future.');
  if (mode === 'clock' && new Date(due).getHours() !== Number($('time').value.slice(0, 2)))
    return problem('That time doesn’t exist locally. Choose another hour.');
  if (mode === 'delay' && minutes > 525600) return problem('Choose a delay of up to 365 days.');
  if (repeat === 'weekdays' && [0, 6].includes(new Date(due).getDay()))
    return problem('Choose a weekday for the first reminder.');
  const previous = editing;
  const next = make(title, due, repeat, previous?.id);
  $('submit').disabled = true;
  try {
    const result = await change((data) => {
      if (previous) {
        const index = data.items.findIndex((x) => x.id === previous.id && x.due === previous.due);
        if (index < 0) return 'This reminder changed elsewhere. Cancel this edit and try again.';
        data.items[index] = next;
      } else {
        if (data.items.length >= LIMIT) return 'The limit is 250 active reminders.';
        data.items.push(next);
      }
      tab = 'items';
      mark('[data-tab]', 'tab', tab);
    });
    if (result) return problem(result);
    if (previous) clearNotice(keyOf(previous));
    resetForm();
    toast('Reminder set · ' + padTime(due) + (native ? '' : ' · Keep this tab open'));
  } catch {
    problem('Couldn’t save. Check storage access and try again.');
  } finally {
    $('submit').disabled = false;
  }
};
for (const b of all('[data-tab]'))
  b.onclick = () => {
    tab = b.dataset.tab;
    mark('[data-tab]', 'tab', tab);
    render();
  };
$('clear').onclick = () => {
  dialog(
    'Clear history?',
    '<p>This removes all completed reminders from this device.</p><div class="actionRow"><button class="primary" id="confirm">Clear history</button><button class="pill" id="cancel">Cancel</button></div>',
  );
  $('cancel').onclick = closePanel;
  $('confirm').onclick = () => {
    change((data) => {
      data.history = [];
    });
    closePanel();
  };
};

// An always-on-top HTML mini window is opt-in and needs a user gesture.
function aboutDesktop() {
  const hasRepo = /^[a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+$/.test(repository);
  dialog(
    'Jettyrudra on your desktop',
    '<p>For a transparent character over other apps, install the companion and set reminders there. Jettyrudra can run in the system tray after you close its main window.</p>' +
      (hasRepo
        ? '<div class="actionRow"><a class="primary" target="_blank" rel="noopener noreferrer" href="https://github.com/' +
          repository +
          '/releases">Check desktop releases ' +
          icon('arrow', 16) +
          '</a></div><p>Pick the installer for your system if a release is available.</p>'
        : '<p>Desktop downloads aren’t available on this host yet.</p>') +
      '<h3>Already set reminders here?</h3><p>Export them from Settings, then import the file in the desktop app. Each copy runs independently.</p>' +
      '<h3>Prefer the browser?</h3><p>Keep the tab open. On supported desktop browsers, Float Jettyrudra opens a small window over your apps. Background tabs can delay alerts.</p>',
  );
}
async function floatJet() {
  if (pip && !pip.closed) {
    pip.close();
    return;
  }
  if (!window.documentPictureInPicture) {
    dialog(
      'Float Jettyrudra',
      '<p>Floating windows need a supported desktop browser such as Chrome or Edge. You can still preview and use Jettyrudra here while the tab is open.</p><button id="desktopInfo" class="pill">' +
        icon('laptop') +
        'Desktop app</button>',
    );
    $('desktopInfo').onclick = aboutDesktop;
    return;
  }
  try {
    pip = await documentPictureInPicture.requestWindow({ width: 430, height: 222 });
    const doc = pip.document;
    doc.documentElement.className = 'floating';
    doc.title = 'Jetping';
    const style = doc.createElement('link');
    style.rel = 'stylesheet';
    style.href = new URL('../style.css', import.meta.url).href;
    doc.head.append(style);
    doc.body.innerHTML =
      '<div id="miniIdle" class="miniIdle"><img alt="Jettyrudra" src="' +
      new URL('../assets/jet.webp', import.meta.url).href +
      '"><div><small id="miniLabel"></small><strong id="miniTitle"></strong><span id="miniTime"></span></div></div><div class="layer" id="miniLayer" aria-live="polite"></div>';
    pipFlight = new Flight(doc.getElementById('miniLayer'), answer);
    $('pin').querySelector('span').textContent = 'Dock Jettyrudra';
    const ping = () => channel?.postMessage('floating');
    ping();
    const heartbeat = pip.setInterval(() => {
      ping();
      poll();
    }, 1500);
    pip.addEventListener(
      'pagehide',
      () => {
        pip?.clearInterval(heartbeat);
        pipFlight?.destroy();
        pipFlight = null;
        pip = null;
        channel?.postMessage('docked');
        $('pin').querySelector('span').textContent = 'Float Jettyrudra';
        refreshFlight(read());
      },
      { once: true },
    );
    refreshFlight(read());
  } catch {
    if (pip && !pip.closed) pip.close();
    dialog(
      'Couldn’t float Jettyrudra',
      '<p>Open this site directly in a supported desktop browser, then select Float Jettyrudra again. Browser settings can block the window.</p>',
    );
  }
}
if (channel)
  channel.onmessage = (e) => {
    if (e.data === 'floating') pipOwnerUntil = Date.now() + 5500;
    if (e.data === 'docked') pipOwnerUntil = 0;
    if (!pip) refreshFlight(read());
  };
function settings() {
  function toggle(name, title) {
    return (
      '<div class="dialogRow">' +
      title +
      '<button class="toggle" aria-label="' +
      title +
      '" aria-pressed="' +
      prefs[name] +
      '" data-pref="' +
      name +
      '"></button></div>'
    );
  }
  dialog(
    'Settings',
    toggle('sound', 'Reminder chime') +
      toggle('reduced', 'Reduce motion') +
      '<h3>On this device</h3><p>Reminders stay in this ' +
      (native ? 'app' : 'browser') +
      '. There is no account or cloud sync. Export active reminders to move them to another device. The file contains your reminder text.</p>' +
      '<div class="actionRow"><button id="export" class="pill">Export reminders</button><button class="pill" id="import">Import file</button><input type="file" hidden id="file" accept="application/json,.json"></div>' +
      '<h3>How alerts work</h3><p>' +
      (native
        ? native.linux
          ? 'Minimize Jetping to keep reminders running on Linux. Closing the main window quits the app.'
          : 'Keep Jetping running. Closing the main window hides it to the tray when available. Quit from the tray to stop alerts.'
        : 'Keep this tab open. Your browser can delay background timers. System alerts may show reminder text on the lock screen. Select Alerts on to turn them off.') +
      ' Missed reminders appear when you return.</p>',
  );
  for (const el of all('[data-pref]'))
    el.onclick = () => {
      const key = el.dataset.pref;
      prefs[key] = !prefs[key];
      savePrefs();
      el.setAttribute('aria-pressed', String(prefs[key]));
      if (key === 'sound' && prefs.sound) chime();
    };
  $('export').onclick = async () => {
    const items = read().items;
    const raw = JSON.stringify({ app: 'jetping-1', items }, null, 2);
    if (native) {
      const ok = await native.save(raw);
      if (ok) {
        closePanel();
        toast('Reminders exported');
      }
      return;
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([raw], { type: 'application/json' }));
    a.download = 'jetping-reminders.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };
  $('import').onclick = () => $('file').click();
  $('file').onchange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    closePanel();
    try {
      if (file.size > 500000) throw Error('File is too large.');
      const payload = JSON.parse(await file.text());
      const count = await change((data) => importItems(data, payload));
      toast('Imported ' + count + ' reminder' + (count === 1 ? '' : 's'));
      poll();
    } catch (err) {
      toast(err instanceof SyntaxError ? 'Choose a valid Jetping file.' : err.message);
    }
  };
}
$('alerts').onclick = toggleAlerts;
$('desktop').onclick = aboutDesktop;
$('pin').onclick = floatJet;
$('preview').onclick = runPreview;
$('settings').onclick = settings;
$('audio').onclick = () => {
  prefs.sound = !prefs.sound;
  savePrefs();
  if (prefs.sound) chime();
  toast(prefs.sound ? 'Chime on' : 'Chime off');
};
document.addEventListener('pointerdown', unlockAudio, { passive: true });
document.addEventListener('keydown', (e) => {
  unlockAudio();
  if (e.key === 'Escape' && !$('panel').open && webFlight.current) answer('dismiss', webFlight.current);
});
window.addEventListener('storage', (e) => {
  if (e.key === prefKey || !e.key) getPrefs();
  if (e.key === dataKey || !e.key) render();
});
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) {
    refreshPrefs();
    render();
    poll();
  }
});
if (native) {
  document.documentElement.classList.add('native');
  native.onAnswer(answer);
  native.onWake(poll);
} else if ('serviceWorker' in navigator && isSecureContext) {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}
$('note').textContent = native
  ? 'Saved on this device. Keep Jetping running for alerts.'
  : 'Saved in this browser. Keep the tab open for reminders. Background alerts may be delayed.';
fillIcons();
getPrefs();
resetForm();
render();
poll();
setInterval(poll, 1000);

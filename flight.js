import { nozzles } from './nozzles.js';
import { icon } from './icons.js';

const atlas = new Image();
const portrait = new Image();
atlas.src = new URL('../assets/motion.webp', import.meta.url).href;
portrait.src = new URL('../assets/jet.webp', import.meta.url).href;
const ease = (t) => 1 - (1 - t) ** 3;

// One canvas renderer drives the tab, floating window and transparent desktop overlay.
// Poses come from the 3D rig. The exhaust follows the projected nozzle of each boot.
export class Flight {
  constructor(layer, onAction, onEmpty = () => {}) {
    this.layer = layer;
    this.onAction = onAction;
    this.onEmpty = onEmpty;
    this.win = layer.ownerDocument.defaultView;
    this.next = null;
    this.current = null;
    this.leaving = false;
    this.raf = null;
  }
  show(msg) {
    this.next = msg;
    if (this.leaving) return;
    if (this.current?.key === msg?.key) return;
    if (this.current) {
      this.leaving = true;
      this.win.clearTimeout(this.hold);
      this.card.classList.remove('landed');
      this.play(true);
    } else if (msg) this.enter(msg);
  }
  destroy() {
    this.win.clearTimeout(this.hold);
    this.win.cancelAnimationFrame(this.raf);
    this.layer.replaceChildren();
    this.current = this.next = null;
  }
  enter(msg) {
    this.current = msg;
    this.layer.innerHTML =
      '<div class="pad"></div><canvas class="pilot" width="660" height="820" aria-hidden="true"></canvas>' +
      '<div class="alertCard"><div class="alertTop"><span>' +
      icon('ring', 16) +
      (msg.preview ? 'Preview' : 'Reminder') +
      '</span><button class="bare" aria-label="Dismiss" data-act="dismiss">' +
      icon('close', 19) +
      '</button></div>' +
      '<strong class="alertTitle"></strong><div class="actionRow">' +
      (msg.preview
        ? '<button class="pill" data-act="dismiss">Got it ' + icon('done', 16) + '</button>'
        : '<button class="pill" data-act="snooze">Snooze 5 min</button><button class="primary" data-act="done">' +
          icon('done', 16) +
          'Done</button>') +
      '</div></div>';
    this.ctx = this.layer.querySelector('canvas').getContext('2d');
    this.pad = this.layer.querySelector('.pad');
    this.card = this.layer.querySelector('.alertCard');
    this.card.querySelector('.alertTitle').textContent = msg.title;
    for (const b of this.card.querySelectorAll('button')) {
      b.onclick = () => {
        if (!this.leaving) this.onAction(b.dataset.act, msg);
      };
    }
    this.play(false);
  }
  play(out) {
    const w = this.win;
    w.cancelAnimationFrame(this.raf);
    const reduced = this.current.reduced || w.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const start = w.performance.now();
    const tick = () => {
      const age = w.performance.now() - start;
      const t = reduced ? 1 : Math.min(1, age / (out ? 740 : 1340));
      const f = out ? 39 + Math.round(15 * t) : Math.round(t * 39);
      const landing = Math.min(1, (t * 39) / 17);
      const away = Math.max(0, (t - 0.35) / 0.65) ** 2;
      const lift = out ? away * 1.52 : (1 - landing) ** 1.18 * 1.38;
      const size = (out ? 1 - 0.35 * away : 0.44 + 0.56 * ease(landing)) * 500;
      const x = 376 - (out ? -130 * away : 228 * (1 - landing) ** 2);
      const y = 740 - 550 * lift;
      this.draw(f, x, y, size, out);
      this.pad.style.opacity = String(Math.max(0, 1 - lift * 3));
      if (!out && t > 0.65) this.card.classList.add('landed');
      if (t < 1) this.raf = w.requestAnimationFrame(tick);
      else if (out) {
        this.leaving = false;
        this.layer.replaceChildren();
        this.current = null;
        if (this.next) this.enter(this.next);
        else this.onEmpty();
      } else {
        if (this.current.preview)
          this.hold = w.setTimeout(() => {
            if (this.current && !this.leaving) this.onAction('dismiss', this.current);
          }, 5500);
        if (!atlas.naturalWidth) {
          const key = this.current.key;
          atlas
            .decode()
            .then(() => {
              if (!this.leaving && this.current?.key === key) this.draw(39, x, y, size, false);
            })
            .catch(() => {});
        }
      }
    };
    tick();
  }
  draw(f, x, y, size, out) {
    const c = this.ctx;
    c.clearRect(0, 0, c.canvas.width, c.canvas.height);
    c.save();
    c.translate(x - size / 2, y - 0.92 * size);
    const boost = out ? Math.min(1, Math.max(0, (f - 42) / 3)) : Math.min(1, Math.max(0, (18 - f) / 4));
    if (boost) {
      for (const [a, b] of nozzles[f]) {
        c.save();
        c.translate(a * size, b * size);
        c.rotate(out ? 0.16 : Math.max(0, 0.93 - 0.068 * f));
        c.scale(1, boost * (0.85 + 0.16 * Math.sin(f * 4)));
        const grad = c.createLinearGradient(0, 0, 0, 180);
        grad.addColorStop(0, '#fffdf3');
        grad.addColorStop(0.18, '#fff59b');
        grad.addColorStop(0.43, '#ff903b');
        grad.addColorStop(1, '#ff5a1700');
        c.shadowColor = '#ff8d2b';
        c.shadowBlur = 16;
        c.fillStyle = grad;
        c.beginPath();
        c.moveTo(-19, -15);
        c.quadraticCurveTo(-19, 55, 0, 182);
        c.quadraticCurveTo(21, 61, 18, -15);
        c.fill();
        c.restore();
      }
    }
    if (atlas.naturalWidth) {
      c.drawImage(atlas, (f % 8) * 320, Math.floor(f / 8) * 320, 320, 320, 0, 0, size, size);
    } else if (portrait.naturalWidth) c.drawImage(portrait, 0, 0, size, size);
    c.restore();
    if (f >= 17 && f <= 29) {
      const p = (f - 17) / 12;
      c.strokeStyle = 'rgba(255,127,54,' + (1 - p) + ')';
      c.lineWidth = 8 * (1 - p);
      c.beginPath();
      c.ellipse(x, y, 75 + 162 * p, 10 + 19 * p, 0, 0, 2 * Math.PI);
      c.stroke();
      for (let i = 0; i < 17; i++) {
        const dx = Math.cos(i * 2.4);
        c.fillStyle = i % 2 ? '#ffac46' : '#ff613d';
        c.beginPath();
        c.arc(
          x + dx * (64 + p * 182),
          y - Math.sin(p * Math.PI) * (14 + (71 * (i % 4)) / 3),
          5 * (1 - p),
          0,
          2 * Math.PI,
        );
        c.fill();
      }
    }
  }
}

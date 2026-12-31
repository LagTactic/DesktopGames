// The small amount of interface: a place to type, two speech bubbles, a few quiet lines.
const $ = (id) => document.getElementById(id);

class Bubble {
  constructor(el) {
    this.el = el;
    this.words = el.querySelector('span');
    this.text = '';
    this.shown = 0;
    this.left = 0;
    this.isThinking = false;
    el.addEventListener('click', () => { this.left = 0; });
  }

  say(text) {
    this.isThinking = false;
    this.text = text;
    this.shown = 0;
    this.left = 4 + text.length * 0.075;
    this.words.textContent = '';
    this.el.classList.remove('thinking');
  }

  thinking(on) {
    this.isThinking = on;
    if (on) { this.text = ''; this.words.textContent = '· · ·'; this.left = 999; }
    else if (!this.text) this.left = 0;
    this.el.classList.toggle('thinking', on);
  }

  /** Returns the box it took up, so the other bubble can keep out of the way. */
  update(dt, anchor, onBlip, taken) {
    if (this.shown < this.text.length) {
      const before = Math.floor(this.shown);
      this.shown = Math.min(this.text.length, this.shown + dt * 34);
      this.words.textContent = this.text.slice(0, Math.floor(this.shown));
      if (Math.floor(this.shown / 3) !== Math.floor(before / 3)) onBlip();
    } else if (this.left > 0 && !this.isThinking) this.left -= dt;
    const on = this.left > 0;
    this.el.classList.toggle('on', on);
    if (!on) return null;
    const w = this.el.offsetWidth, h = this.el.offsetHeight;
    const x = Math.max(12, Math.min(window.innerWidth - w - 12, anchor.x - w / 2));
    let y = Math.max(12, Math.min(window.innerHeight - h - 90, anchor.y - h - 12));
    if (taken && x < taken.x + taken.w && x + w > taken.x && y < taken.y + taken.h && y + h > taken.y) {
      y = taken.y - h - 14 >= 12 ? taken.y - h - 14 : taken.y + taken.h + 14;
    }
    this.el.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
    this.el.style.setProperty('--tail', `${Math.max(14, Math.min(w - 14, anchor.x - x))}px`);
    this.el.classList.toggle('detached', Math.abs(anchor.y - h - 12 - y) > 30 || Math.abs(anchor.x - (x + w / 2)) > w / 2);
    return { x, y, w, h };
  }
}

const PROMPTS = { him: 'say something…', wizard: 'speak to the wizard…' };

export class UI {
  constructor({ onSend, onGame, onBye }) {
    this.onSend = onSend;
    this.typing = false;
    this.target = 'him';             // who the input bar is talking to
    this.bubbles = { him: new Bubble($('bubble')), wizard: new Bubble($('bubble-wizard')) };
    this.input = $('say');
    $('talk').addEventListener('submit', (e) => {
      e.preventDefault();
      const text = this.input.value.trim();
      if (!text) return this.close();
      this.input.value = '';
      this.onSend(text, this.target);
    });
    $('close').addEventListener('click', () => this.close());
    this.input.addEventListener('keydown', (e) => { if (e.key === 'Escape') this.close(); e.stopPropagation(); });
    $('game-leave').addEventListener('click', () => onGame('leave'));
    $('game-new').addEventListener('click', () => onGame('new'));
    $('bye').addEventListener('click', onBye);
    $('hint').classList.add('on');
    setTimeout(() => $('hint').classList.remove('on'), 9000);
  }

  open(target = 'him') {
    this.typing = true;
    this.target = target;
    this.input.placeholder = PROMPTS[target];
    this.input.setAttribute('aria-label', PROMPTS[target]);
    $('talk').classList.add('open');
    $('talk').dataset.to = target;
    this.input.disabled = false;
    this.input.focus();
    $('hint').classList.remove('on');
  }

  close() {
    this.typing = false;
    this.target = 'him';
    $('talk').classList.remove('open');
    this.input.blur();
    this.input.disabled = true;
  }

  say(text, who = 'him') { this.bubbles[who].say(text); }
  thinking(on, who = 'him') { this.bubbles[who].thinking(on); }

  update(dt, anchors, onBlip) {
    const first = this.bubbles.him.update(dt, anchors.him, onBlip);
    this.bubbles.wizard.update(dt, anchors.wizard, onBlip, first);
  }

  /** What is missing for him to think, and how to fix it. Pass null to put it away. */
  setup(ai, { download, check } = {}) {
    const card = $('setup');
    if (!ai) return card.classList.remove('on');
    card.classList.add('on');
    const dl = ai.download || {};
    $('setup-title').textContent = dl.active ? 'Downloading his model' : ai.title;
    $('setup-detail').textContent = dl.active ? `${dl.percent}% · ${dl.status}. You can keep playing chess while you wait.` : dl.error || ai.detail;
    const box = $('setup-commands');
    const key = dl.active ? '' : (ai.commands || []).join('\n');
    if (box.dataset.key !== key) {
      box.dataset.key = key;
      box.textContent = '';
      for (const command of key ? ai.commands : []) {
        const row = document.createElement('div'), code = document.createElement('code'), copy = document.createElement('button');
        row.className = 'command';
        code.textContent = command;
        copy.textContent = 'copy';
        copy.onclick = async () => {
          try { await navigator.clipboard.writeText(command); copy.textContent = 'copied'; } catch { copy.textContent = 'select it'; }
        };
        row.append(code, copy);
        box.append(row);
      }
    }
    $('setup-bar').hidden = !dl.active;
    $('setup-bar').firstElementChild.style.width = `${dl.percent || 0}%`;
    $('setup-download').hidden = !ai.canDownload || dl.active;
    $('setup-download').onclick = download;
    $('setup-check').onclick = check;
    $('setup-hide').onclick = () => card.classList.remove('on');
  }

  get setupOpen() { return $('setup').classList.contains('on'); }

  note(text, seconds = 5) {
    const el = $('note');
    el.textContent = text;
    el.classList.add('on');
    clearTimeout(this.noteTimer);
    this.noteTimer = setTimeout(() => el.classList.remove('on'), seconds * 1000);
  }

  status(text) { if ($('status').textContent !== text) $('status').textContent = text; }

  game(info) {
    const el = $('game');
    el.classList.toggle('on', !!info);
    if (info) { $('game-text').textContent = info.text; $('game-new').hidden = !info.over; }
  }

  log(who, text) {
    const row = document.createElement('p');
    row.className = who;
    row.textContent = who === 'player' ? text : who === 'wizard' ? `the wizard: “${text}”` : `“${text}”`;
    const box = $('log-lines');
    box.appendChild(row);
    while (box.children.length > 60) box.firstChild.remove();
    box.scrollTop = box.scrollHeight;
  }

  clearLog() { $('log-lines').textContent = ''; }
  toggle(id) { $(id).classList.toggle('on'); if (id === 'log') $('log-lines').scrollTop = 1e6; }
  hideAll() { for (const id of ['log', 'help']) $(id).classList.remove('on'); }

  promote() {
    const el = $('promo');
    el.classList.add('on');
    return new Promise((resolve) => {
      const done = (e) => {
        const piece = e.target.dataset?.piece;
        if (!piece) return;
        el.classList.remove('on');
        el.removeEventListener('click', done);
        resolve(piece);
      };
      el.addEventListener('click', done);
    });
  }

  /** The one-time question about where the player is. */
  askLocation({ geo, city, skip }) {
    const card = $('where'), form = $('city-form'), msg = $('where-msg');
    card.classList.add('on');
    const hide = () => card.classList.remove('on');
    const showCity = (why) => { form.hidden = false; msg.textContent = why || 'Which town or city?'; $('city').focus(); };
    $('use-geo').onclick = async () => {
      msg.textContent = 'Asking your browser…';
      try { await geo(); hide(); } catch { showCity('Your browser would not share it. You can type a city instead.'); }
    };
    $('use-city').onclick = () => showCity();
    $('no-where').onclick = () => { hide(); skip(); };
    $('city').onkeydown = (e) => e.stopPropagation();
    form.onsubmit = async (e) => {
      e.preventDefault();
      const name = $('city').value.trim();
      if (!name) return;
      msg.textContent = 'Looking…';
      try { await city(name); hide(); } catch (err) { msg.textContent = err.message; }
    };
  }
}

// Settings and match history, kept in this browser.
export const DEFAULT_SETTINGS = {
  version: 2,
  uiTheme: 'dark',
  theme: 'pixel',
  custom: { light: '#e9e2d0', dark: '#7d8b7a', border: '#3d443c', bg: '#1f221f', select: '#d9a441', last: '#e3cd5b', check: '#cc4033', legal: '#232a21' },
  pieces: { w: { set: 'pixel', fill: null, line: null }, b: { set: 'pixel', fill: null, line: null } },
  sound: true,
  animation: 1,
  showEval: true,
  depth: 14,
  thinkMs: 2000,
  moveDelay: 1400,
  modelPicks: true,
  pickTimeout: 8000,
  waitForTalk: true,
  chattiness: 'normal',
  ollamaBase: '',
  coach: 'kind',
  coachModel: 'gemma4:12b',
  setup: {
    mode: 'watch',
    w: { kind: 'ai', personality: 'brilliant', strength: 8, model: 'gemma4:12b' },
    b: { kind: 'ai', personality: 'tricky', strength: 7, model: 'bonsai-2:27b' },
  },
};

const read = (key, fallback) => {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
};
const write = (key, value) => {
  try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch { return false; }
};

export function loadSettings() {
  const saved = read('tt.settings', {});
  // The pixel-art update: switch saved board and pieces over once. They stay changeable.
  if (saved.version !== 2) {
    delete saved.theme;
    delete saved.pieces;
  }
  const base = structuredClone(DEFAULT_SETTINGS);
  return {
    ...base, ...saved,
    custom: { ...base.custom, ...saved.custom },
    pieces: { w: { ...base.pieces.w, ...saved.pieces?.w }, b: { ...base.pieces.b, ...saved.pieces?.b } },
    setup: { ...base.setup, ...saved.setup },
  };
}
export const saveSettings = (s) => write('tt.settings', s);

export const loadHistory = () => read('tt.history', []);

export function saveGame(record) {
  const list = [record, ...loadHistory().filter((g) => g.id !== record.id)].slice(0, 60);
  // If storage is full, drop the oldest games until it fits.
  while (!write('tt.history', list) && list.length > 1) list.pop();
}
export const deleteGame = (id) => write('tt.history', loadHistory().filter((g) => g.id !== id));

// Board themes, piece colours and how they become CSS variables.
export const BOARD_FIELDS = [
  ['light', 'Light squares'], ['dark', 'Dark squares'], ['border', 'Board border'], ['bg', 'Background'],
  ['select', 'Selection'], ['last', 'Last move'], ['check', 'Check'], ['legal', 'Legal moves'],
];

const t = (name, light, dark, border, bg, select, last, check, legal, texture = '') =>
  ({ name, light, dark, border, bg, select, last, check, legal, texture });

export const THEMES = {
  wood: t('Classic wood', '#e8cb9b', '#a8744a', '#5b3a22', '#241c16', '#5f8f4e', '#d9b23c', '#c73b2b', '#2b1d0e', 'wood'),
  green: t('Tournament green', '#ebecd0', '#739552', '#3f5130', '#22261f', '#e8d44d', '#f2e24b', '#d8382b', '#1f2a14'),
  charcoal: t('Dark charcoal', '#8d8f93', '#4b4d52', '#27282b', '#161719', '#7fa0b8', '#b9a35a', '#c64b40', '#101113'),
  brown: t('Warm brown', '#f0d9b5', '#b58863', '#6f4e37', '#2a211b', '#6e8b4f', '#cdbb45', '#c8402f', '#33241a'),
  minimal: t('Minimalist', '#f4f3ef', '#c3c2bc', '#f4f3ef', '#dedcd5', '#5b7c99', '#d8c77a', '#cf4d40', '#3a3a36'),
  bluegray: t('Blue-gray', '#dee3e6', '#8ca2ad', '#4d6270', '#222a30', '#5f8a5a', '#c9c56a', '#cb4a3e', '#1d2b33'),
  marble: t('Marble', '#e9e6df', '#8f9691', '#4a4f4c', '#202322', '#8a7a4a', '#c8ae62', '#b94338', '#1c201e', 'marble'),
  pixel: t('Retro pixel', '#e0d1a4', '#6b7f5e', '#33402f', '#1d2119', '#d98c3f', '#e6c14a', '#c23b2e', '#1d2416', 'pixel'),
};

export const PIECE_COLORS = {
  w: { fill: '#f7f3e8', line: '#2d2924', detail: '#2d2924' },
  b: { fill: '#3a3632', line: '#141210', detail: '#e2dccd' },
};
export const WOOD_COLORS = {
  w: { fill: '#e2bd88', line: '#5a3b1e', detail: '#5a3b1e' },
  b: { fill: '#6b4026', line: '#22130a', detail: '#e6c49a' },
};

const svgUrl = (body, size) => `url("data:image/svg+xml,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}">${body}</svg>`)}")`;

const TEXTURES = {
  wood: svgUrl("<filter id='f'><feTurbulence type='fractalNoise' baseFrequency='.008 .16' numOctaves='3' seed='4'/><feColorMatrix values='0 0 0 0 .25 0 0 0 0 .13 0 0 0 0 .03 0 0 0 .7 -.18'/></filter><rect width='800' height='800' filter='url(#f)'/>", 800),
  marble: svgUrl("<filter id='f'><feTurbulence type='turbulence' baseFrequency='.012 .018' numOctaves='5' seed='11'/><feColorMatrix values='0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 -1.9 0 0 0 .62'/></filter><rect width='800' height='800' filter='url(#f)'/>", 800),
  pixel: svgUrl("<path d='M0 0h4v4H0zM4 4h4v4H4z' fill='black' fill-opacity='.07'/>", 8),
};

export function boardTheme(settings) {
  return settings.theme === 'custom' ? { ...THEMES.green, ...settings.custom, texture: '' } : THEMES[settings.theme] || THEMES.green;
}

/** Apply board colours (and optionally the page background) to an element. */
export function applyBoardTheme(el, theme) {
  for (const [field] of BOARD_FIELDS) el.style.setProperty(`--sq-${field}`, theme[field]);
  el.style.setProperty('--sq-texture', TEXTURES[theme.texture] || 'none');
  el.dataset.texture = theme.texture || '';
}

export const pieceSet = (settings, color) => settings.pieces[color].set;

export function applyPieceColors(el, settings) {
  for (const c of ['w', 'b']) {
    const own = settings.pieces[c];
    const palette = own.set === 'wooden' ? WOOD_COLORS[c] : PIECE_COLORS[c];
    el.style.setProperty(`--${c}-fill`, own.fill || palette.fill);
    el.style.setProperty(`--${c}-line`, own.line || palette.line);
    el.style.setProperty(`--${c}-detail`, own.line && own.fill ? (c === 'w' ? own.line : palette.detail) : palette.detail);
  }
}

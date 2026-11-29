// Cores, mascote e utilidades de desenho no terminal (sem dependências).

const usarCor = process.stdout.isTTY && !process.env.NO_COLOR;
const c = (cod) => (t) => (usarCor ? `\x1b[${cod}m${t}\x1b[0m` : String(t));

export const cor = {
  negrito: c('1'),
  fraco: c('2'),
  vermelho: c('38;5;196'),
  laranja: c('38;5;208'),
  amarelo: c('38;5;220'),
  verde: c('38;5;114'),
  azul: c('38;5;75'),
  cinza: c('38;5;244'),
  branco: c('38;5;255'),
  preto: c('38;5;238'),
};

export const corPrioridade = { P0: cor.vermelho, P1: cor.laranja, P2: cor.amarelo };

// Carcará em pixel art 24×24 (busto de perfil): boné preto, face laranja, bico claro com gancho,
// peito creme barrado. Cada caractere ▀/▄ desenha 2 pixels, então o desenho ocupa 24 colunas × 12 linhas.
export const PALETA = {
  K: '#1E1815', C: '#EEE1CF', c: '#D3C2A8', O: '#FD4C00', o: '#C23A00', B: '#C9D6DA', b: '#A3B4BA',
  G: '#6E7F86', E: '#050504', M: '#6B3A1A', W: '#FFFFFF', N: '#2A211C', n: '#15100D', S: '#4A3B30',
};
export const PIXELS = [
  '........KKKKKK..........',
  '.....KKKKKKKKKKK........',
  '...KKKKKKKKKKKKKKK......',
  '..KKKKKKKKKKKKKKKKK.....',
  '.KKKKKKKKKKKKKOOOOBB....',
  'KK.KKKKKKKKKOOOOOOBBBB..',
  'K..KCCCCKKOOOMMOOOBBBbb.',
  '...CCCCCCOOOMEWOOBBBBBGG',
  '...CCCCCCCOOOMMOOBBBBBGG',
  '...cCCCCCCCOOOOOBBBBBGG.',
  '...cCCCCCCCCOooBBbb..GG.',
  '....cCCCCCCCCCCBb....G..',
  '....ccCCCCCCCCC.........',
  '....cCCCCCCCCCC.........',
  '...NcCCSCCSCCSCN........',
  '..NNCCCCCCCCCCCNN.......',
  '..NNSCCSSCCSSCSNN.......',
  '.nNNCCCCCCCCCCCNNN......',
  '.nNNSSCSSSCSSSSNNN......',
  'nnNNCCCCCCCCCCNNNN......',
  'nnNNSSSSCSSSSSSNNNN.....',
  'nnnNNSSSSSSSSSSNNNN.....',
  'nnnNNNSSSSSSSNNNNNN.....',
  'nnnnNNNNNNNNNNNNNNN.....',
];

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

/** Cor mais próxima no cubo 6×6×6 do modo 256 cores. */
function para256([r, g, b]) {
  const n = (v) => (v < 48 ? 0 : v < 115 ? 1 : Math.min(5, Math.round((v - 35) / 40)));
  return 16 + 36 * n(r) + 6 * n(g) + n(b);
}

/** Desenha a matriz de pixels com meio-blocos. modo: 'truecolor' | '256'. */
export function desenharPixels(linhas = PIXELS, paleta = PALETA, modo = 'truecolor') {
  const sgr = (hex, fundo) => {
    const c = rgb(hex);
    return modo === 'truecolor' ? `${fundo ? 48 : 38};2;${c.join(';')}` : `${fundo ? 48 : 38};5;${para256(c)}`;
  };
  const largura = Math.max(...linhas.map((l) => l.length));
  const out = [];
  for (let y = 0; y < linhas.length; y += 2) {
    let s = '';
    for (let x = 0; x < largura; x++) {
      const cima = paleta[linhas[y][x]];
      const baixo = paleta[linhas[y + 1]?.[x]];
      if (!cima && !baixo) s += ' ';
      else if (cima && baixo) s += `\x1b[${sgr(cima)};${sgr(baixo, true)}m▀\x1b[0m`;
      else if (cima) s += `\x1b[${sgr(cima)}m▀\x1b[0m`;
      else s += `\x1b[${sgr(baixo)}m▄\x1b[0m`;
    }
    out.push(s);
  }
  return out;
}

const temTruecolor = () =>
  /truecolor|24bit/i.test(process.env.COLORTERM || '') || !!process.env.WT_SESSION || process.env.TERM_PROGRAM === 'vscode';

export function mascote() {
  if (!usarCor) return [];
  return desenharPixels(PIXELS, PALETA, temTruecolor() ? 'truecolor' : '256');
}

export function lado(esq, dir, largura = 22) {
  const linhas = Math.max(esq.length, dir.length);
  const out = [];
  for (let i = 0; i < linhas; i++) {
    const e = esq[i] ?? '';
    const visivel = e.replace(/\x1b\[[0-9;]*m/g, '').length;
    out.push(e + ' '.repeat(Math.max(1, largura - visivel)) + (dir[i] ?? ''));
  }
  return out.join('\n');
}

export function cortar(t, n) {
  t = String(t ?? '');
  return t.length > n ? t.slice(0, Math.max(0, n - 1)) + '…' : t;
}

/** O mascote como SVG (para as telas no navegador). */
export function mascoteSvg() {
  let rects = '';
  PIXELS.forEach((linha, y) => [...linha].forEach((ch, x) => {
    if (PALETA[ch]) rects += `<rect x="${x}" y="${y}" width="1" height="1" fill="${PALETA[ch]}"/>`;
  }));
  return `<svg viewBox="0 0 24 24" shape-rendering="crispEdges" aria-hidden="true">${rects}</svg>`;
}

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

// Carcará de perfil: boné preto, face laranja, bico amarelo-azulado.
export function mascote() {
  const P = cor.preto, L = cor.laranja, A = cor.amarelo, B = cor.branco, C = cor.cinza;
  return [
    `      ${P('▄▄▄████▄▄')}`,
    `    ${P('▄██████████▄')}`,
    `   ${C('██')}${L('▓▓▓▓')}${B('◉')}${L('▓▓')}${A('▄▄▄▖')}`,
    `   ${C('██')}${L('▓▓▓▓▓▓▓')}${A('▀▀█▘')}`,
    `    ${C('▀█▄')}${L('▓▓▓▓')}${C('▄█▀')}`,
    `      ${C('▀▀████▀')}`,
  ];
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

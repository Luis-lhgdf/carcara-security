// Gera a arte do README a partir da mesma pixel art da CLI (cli/tela.mjs),
// para o terminal e o GitHub mostrarem sempre o mesmo mascote.
// Uso: node scripts/gerar-arte.mjs  →  grava assets/banner.svg, assets/mascote.svg e assets/avatar.svg

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PIXELS, PALETA } from '../cli/tela.mjs';

const raiz = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const pasta = path.join(raiz, 'assets');
fs.mkdirSync(pasta, { recursive: true });

const TINTA = '#050504';
const CREME = '#EEE1CF';
const LARANJA = '#FD4C00';
const CEU = '#4F86B8'; // céu das fotos do carcará: contrasta com boné, face laranja e bico

/** Pixels como <rect>, com origem (x, y) e lado de cada pixel em `escala`. */
function pixels(x0, y0, escala) {
  const out = [];
  PIXELS.forEach((linha, y) =>
    [...linha].forEach((ch, x) => {
      if (PALETA[ch]) out.push(`<rect x="${x0 + x * escala}" y="${y0 + y * escala}" width="${escala}" height="${escala}" fill="${PALETA[ch]}"/>`);
    }),
  );
  return out.join('');
}

const svg = (w, h, titulo, corpo) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${titulo}" shape-rendering="crispEdges">\n<title>${titulo}</title>\n${corpo}\n</svg>\n`;

const FONTE = "font-family=\"'Segoe UI', Helvetica, Arial, sans-serif\"";
const MONO = "font-family=\"'Cascadia Code', Consolas, 'Courier New', monospace\"";

// Banner 1280×320: mascote num disco azul-céu (contraste do boné preto no fundo escuro) + nome.
const banner = svg(
  1280,
  320,
  'Carcará: segurança do seu projeto, em português',
  [
    `<rect width="1280" height="320" rx="16" fill="${TINTA}"/>`,
    `<defs><clipPath id="disco"><circle cx="190" cy="160" r="120"/></clipPath></defs>`,
    `<circle cx="190" cy="160" r="120" fill="${CEU}"/>`,
    `<g clip-path="url(#disco)">${pixels(80, 64, 9)}</g>`,
    `<g shape-rendering="auto">`,
    `<text x="360" y="148" ${FONTE} font-size="76" font-weight="700" letter-spacing="4" fill="${CREME}">CARCAR<tspan fill="${LARANJA}">Á</tspan></text>`,
    `<rect x="362" y="168" width="96" height="6" rx="3" fill="${LARANJA}"/>`,
    `<text x="360" y="214" ${FONTE} font-size="28" fill="${CREME}">Segurança do seu projeto, em português.</text>`,
    `<text x="360" y="252" ${FONTE} font-size="20" fill="#9C9286">CVEs das libs · análise de código · pentest</text>`,
    `<text x="360" y="292" ${MONO} font-size="22" fill="${LARANJA}">$ npx carcara</text>`,
    `</g>`,
  ].join('\n'),
);

// Mascote sozinho, fundo transparente (24 px × 10).
const mascote = svg(240, 240, 'Mascote do Carcará em pixel art', pixels(0, 0, 10));

// Avatar: cabeça no disco azul-céu, para npm, redes e favicon grande.
const avatar = svg(
  256,
  256,
  'Avatar do Carcará',
  `<defs><clipPath id="d"><circle cx="128" cy="128" r="128"/></clipPath></defs><circle cx="128" cy="128" r="128" fill="${CEU}"/><g clip-path="url(#d)">${pixels(-8, 20, 12)}</g>`,
);

for (const [nome, conteudo] of Object.entries({ 'banner.svg': banner, 'mascote.svg': mascote, 'avatar.svg': avatar })) {
  fs.writeFileSync(path.join(pasta, nome), conteudo);
  console.log(`assets/${nome}  ${(conteudo.length / 1024).toFixed(1)} KB`);
}

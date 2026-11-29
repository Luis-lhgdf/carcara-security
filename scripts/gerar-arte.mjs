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
  'Carcará: segurança do seu projeto',
  [
    `<rect width="1280" height="320" rx="16" fill="${TINTA}"/>`,
    `<defs><clipPath id="disco"><circle cx="190" cy="160" r="120"/></clipPath></defs>`,
    `<circle cx="190" cy="160" r="120" fill="${CEU}"/>`,
    `<g clip-path="url(#disco)">${pixels(80, 64, 9)}</g>`,
    `<g shape-rendering="auto">`,
    `<text x="360" y="148" ${FONTE} font-size="76" font-weight="700" letter-spacing="4" fill="${CREME}">CARCAR<tspan fill="${LARANJA}">Á</tspan></text>`,
    `<rect x="362" y="168" width="96" height="6" rx="3" fill="${LARANJA}"/>`,
    `<text x="360" y="214" ${FONTE} font-size="28" fill="${CREME}">Segurança do seu projeto.</text>`,
    `<text x="360" y="252" ${FONTE} font-size="20" fill="#9C9286">CVEs das libs · análise de código · pentest</text>`,
    `<text x="360" y="292" ${MONO} font-size="22" fill="${LARANJA}">$ npx carcara-security</text>`,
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

// ---------- ícones 12×12 do fluxo (os mesmos da página luisfonseca.com.br/carcara-security) ----------
const PALETA_ICONE = { C: CREME, O: LARANJA, K: '#5A5550', S: CEU, D: '#1E1815' };
const ICONES = {
  arquivo: ['..CCCCCC....', '..C....CC...', '..C....CCC..', '..C......C..', '..C.KKKK.C..', '..C......C..', '..C.KKK..C..', '..C......C..', '..C.KKKK.C..', '..C......C..', '..CCCCCCCC..', '............'],
  base: ['..SSSSSSSS..', '.S........S.', '..SSSSSSSS..', '.S........S.', '.S........S.', '..SSSSSSSS..', '.S........S.', '.S........S.', '..SSSSSSSS..', '.S........S.', '.S........S.', '..SSSSSSSS..'],
  lista: ['............', '.OO.CCCCCCC.', '.OO.........', '............', '.CC.CCCCC...', '.CC.........', '............', '.KK.CCCCCC..', '.KK.........', '............', '.KK.CCCC....', '.KK.........'],
};
const icone = (grade, x0, y0, e) =>
  grade
    .flatMap((linha, y) => [...linha].map((ch, x) => (PALETA_ICONE[ch] ? `<rect x="${x0 + x * e}" y="${y0 + y * e}" width="${e}" height="${e}" fill="${PALETA_ICONE[ch]}"/>` : '')))
    .join('');
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// Como funciona: 3 passos ilustrados, 1280×400.
const PASSOS = [
  ['arquivo', 'Lê o seu projeto', ['Versões exatas das bibliotecas,', 'do Node, PHP, Python e Docker.']],
  ['base', 'Procura falhas conhecidas', ['OSV, CISA KEV, EPSS e endoflife.date,', 'consultados na hora.']],
  ['lista', 'Diz o que corrigir', ['P0, P1 e P2, com a versão', 'que resolve cada falha.']],
];
const comoFunciona = svg(
  1280,
  400,
  'Como o Carcará funciona: lê o projeto, procura falhas conhecidas e diz o que corrigir',
  [
    `<rect width="1280" height="400" rx="16" fill="${TINTA}"/>`,
    ...PASSOS.map(([ic, titulo, linhas], i) => {
      const x = 60 + i * 410;
      return [
        `<rect x="${x}" y="50" width="360" height="300" rx="8" fill="#0F0D0C" stroke="#2A2420"/>`,
        icone(ICONES[ic], x + 32, 82, 8),
        `<g shape-rendering="auto">`,
        `<text x="${x + 328}" y="100" text-anchor="end" ${MONO} font-size="20" fill="${LARANJA}">${i + 1}</text>`,
        `<text x="${x + 32}" y="236" ${FONTE} font-size="28" fill="${CREME}">${esc(titulo)}</text>`,
        ...linhas.map((l, j) => `<text x="${x + 32}" y="${276 + j * 28}" ${FONTE} font-size="18" fill="#9C9286">${esc(l)}</text>`),
        `</g>`,
        i < 2 ? `<text x="${x + 385}" y="210" text-anchor="middle" ${MONO} font-size="26" fill="${LARANJA}" shape-rendering="auto">→</text>` : '',
      ].join('');
    }),
  ].join('\n'),
);

// Demonstração: o terminal da execução real do SaaS de exemplo, linha a linha, em loop.
const demo = JSON.parse(fs.readFileSync(path.join(pasta, 'demo-saas.json'), 'utf8'));
const TAG = { inventario: ['inventário', '#E8C15A'], consulta: ['consulta', '#7DB0DB'], prioridade: ['prioridade', '#FD8A3D'], relatorio: ['relatório', '#8CCB8A'] };
const etapa = (e) => (e.agente === 'inventario' ? 'inventario' : e.agente === 'relatorio' ? 'relatorio' : /KEV|EPSS/.test(e.mensagem) ? 'prioridade' : 'consulta');
const corP = { P0: '#FF6B5E', P1: '#FD8A3D', P2: '#E3B94A' };
const linhasDemo = [];
for (const e of demo.eventos.filter((x) => x.tipo !== 'fim')) {
  const aviso = e.tipo === 'aviso';
  const msg = aviso ? e.mensagem.replace(/\. Instale:.*$/, '').replace(/; tag pode.*$/, '').replace(/ \(cobertura menor\)/, '') : e.mensagem;
  const [nomeTag, corTag] = aviso ? ['aviso', '#E3B94A'] : TAG[etapa(e)];
  linhasDemo.push(`<tspan fill="${corTag}">${esc(nomeTag.padStart(10))}</tspan>  <tspan fill="${aviso ? '#E3B94A' : '#C8C5C0'}">${esc(msg.length > 82 ? msg.slice(0, 81) + '…' : msg)}</tspan>`);
}
const ct = demo.contagem;
linhasDemo.push('');
linhasDemo.push(`<tspan fill="${corP.P0}" font-weight="700">P0 ${ct.P0}</tspan>   <tspan fill="${corP.P1}" font-weight="700">P1 ${ct.P1}</tspan>   <tspan fill="${corP.P2}" font-weight="700">P2 ${ct.P2}</tspan>`);
for (const a of demo.achados.slice(0, 4)) {
  linhasDemo.push(`<tspan fill="${corP[a.prioridade]}">${a.prioridade}</tspan> ${esc(a.id.padEnd(16))} <tspan fill="#C8C5C0">${esc(`${a.pacote ?? a.componente} ${a.versao}`.padEnd(22))}</tspan> <tspan fill="#8CCB8A">→ ${esc(String(a.correcao).replace('atualizar para ', ''))}</tspan>`);
}
linhasDemo.push(`<tspan fill="#8C847A">Relatório:</tspan> .carcara/relatorios/${demo.geradoEm}-cves.md`);

const DUR = 14; // segundos do loop inteiro
const passo = 0.42;
const H_DEMO = 150 + linhasDemo.length * 28 + 40;
const quadros = [];
const textos = linhasDemo.map((conteudo, i) => {
  const inicio = 1.2 + i * passo;
  const p = ((inicio / DUR) * 100).toFixed(2);
  const q = (((inicio + 0.12) / DUR) * 100).toFixed(2);
  quadros.push(`@keyframes l${i}{0%,${p}%{opacity:0}${q}%,94%{opacity:1}100%{opacity:0}}.l${i}{animation:l${i} ${DUR}s linear infinite}`);
  return conteudo ? `<text class="l${i}" x="64" y="${150 + i * 28}" ${MONO} font-size="17" fill="#E6DED2" xml:space="preserve">${conteudo}</text>` : '';
});
const terminal = svg(
  1280,
  H_DEMO,
  'Carcará analisando um SaaS em Next.js: execução real com 81 achados',
  [
    `<style>${quadros.join('')}@media (prefers-reduced-motion: reduce){text{animation:none!important;opacity:1!important}}</style>`,
    `<rect width="1280" height="${H_DEMO}" rx="16" fill="#0E0C0B"/>`,
    `<rect width="1280" height="52" rx="16" fill="#1B1714"/><rect y="36" width="1280" height="16" fill="#1B1714"/>`,
    `<circle cx="34" cy="26" r="7" fill="#3A332D"/><circle cx="58" cy="26" r="7" fill="#3A332D"/><circle cx="82" cy="26" r="7" fill="#3A332D"/>`,
    `<g shape-rendering="auto">`,
    `<text x="112" y="32" ${MONO} font-size="16" fill="#8C847A">PowerShell · meu-saas</text>`,
    `<text x="64" y="100" ${MONO} font-size="17" fill="#E6DED2" xml:space="preserve"><tspan fill="#8C847A">PS C:\\projetos\\meu-saas&gt;</tspan> npx carcara-security cves</text>`,
    ...textos,
    `</g>`,
  ].join('\n'),
);

for (const [nome, conteudo] of Object.entries({ 'banner.svg': banner, 'mascote.svg': mascote, 'avatar.svg': avatar, 'como-funciona.svg': comoFunciona, 'demo.svg': terminal })) {
  fs.writeFileSync(path.join(pasta, nome), conteudo);
  console.log(`assets/${nome}  ${(conteudo.length / 1024).toFixed(1)} KB`);
}

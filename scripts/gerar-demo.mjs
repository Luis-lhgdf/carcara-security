// Gera os dados de uma execução REAL do Carcará num projeto de exemplo (com versões antigas de
// propósito), para páginas de demonstração animarem sem inventar nada.
//
// Uso: node scripts/gerar-demo.mjs [--cenario saas|loja] [saida.json]
//   saas  um SaaS em Next.js com login, banco, pagamento e deploy (padrão)
//   loja  uma loja virtual em Laravel 8 com front em Vite
// O projeto de exemplo é criado numa pasta temporária e apagado no fim: os lockfiles vulneráveis
// nunca entram neste repositório (evita alertas falsos do grafo de dependências).

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const raiz = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const iCenario = args.indexOf('--cenario');
const nomeCenario = iCenario >= 0 ? args.splice(iCenario, 2)[1] : 'saas';

const lockNpm = (nome, pacotes) =>
  JSON.stringify({
    name: nome,
    lockfileVersion: 3,
    packages: { '': { name: nome }, ...Object.fromEntries(Object.entries(pacotes).map(([p, v]) => [`node_modules/${p}`, { version: v }])) },
  });

// Cada arquivo: [conteúdo, o que ele diz]. O Carcará lê todos; o .env nunca é criado nem aberto.
const CENARIOS = {
  saas: {
    nome: 'meu-saas',
    descricao: 'SaaS em Next.js com login, banco, pagamento e deploy automático',
    arquivos: {
      'package.json': [JSON.stringify({ name: 'meu-saas', private: true, engines: { node: '>=18' } }), 'pede Node 18 ou mais novo'],
      'package-lock.json': [
        lockNpm('meu-saas', {
          next: '14.1.0',
          'next-auth': '4.24.4',
          jsonwebtoken: '8.5.1',
          axios: '1.6.0',
          '@prisma/client': '5.10.0',
          stripe: '14.20.0',
          ws: '8.16.0',
        }),
        'next 14.1.0, next-auth 4.24.4, jsonwebtoken 8.5.1, axios 1.6.0…',
      ],
      '.nvmrc': ['18\n', 'Node 18'],
      Dockerfile: ['FROM node:18-alpine\nWORKDIR /app\nCOPY . .\n', 'FROM node:18-alpine'],
      '.github/workflows/deploy.yml': [
        'name: deploy\non: push\njobs:\n  d:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: actions/checkout@v4\n      - uses: actions/setup-node@v4\n',
        'actions/checkout@v4',
      ],
    },
  },
  loja: {
    nome: 'loja-online',
    descricao: 'Loja virtual em Laravel 8 com front em Vite, Docker e CI no GitHub',
    arquivos: {
      'composer.json': [JSON.stringify({ name: 'exemplo/loja-online', require: { php: '^8.1', 'laravel/framework': '^8.75', 'guzzlehttp/guzzle': '^7.2' } }), 'pede PHP ^8.1'],
      'composer.lock': [
        JSON.stringify({
          packages: [
            { name: 'laravel/framework', version: 'v8.75.0' },
            { name: 'guzzlehttp/guzzle', version: '7.4.0' },
            { name: 'guzzlehttp/psr7', version: '2.1.0' },
            { name: 'symfony/http-kernel', version: 'v5.4.0' },
          ],
          'packages-dev': [],
        }),
        'laravel/framework 8.75.0, guzzle 7.4.0…',
      ],
      'package-lock.json': [lockNpm('loja-online', { lodash: '4.17.15', axios: '0.21.0', vite: '4.0.0' }), 'lodash 4.17.15, axios 0.21.0, vite 4.0.0'],
      '.nvmrc': ['16\n', 'Node 16'],
      Dockerfile: ['FROM php:8.1-fpm\nCOPY . /var/www\n', 'FROM php:8.1-fpm'],
      '.github/workflows/ci.yml': [
        'name: ci\non: push\njobs:\n  t:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: actions/checkout@v3\n      - uses: shivammathur/setup-php@v2\n',
        'actions/checkout@v3',
      ],
    },
  },
};

const cenario = CENARIOS[nomeCenario];
if (!cenario) throw new Error(`cenário desconhecido: ${nomeCenario} (use ${Object.keys(CENARIOS).join(' ou ')})`);
const saida = path.resolve(args[0] || path.join(raiz, '.carcara', `demo-${cenario.nome}.json`));

const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'carcara-demo-'));
const projeto = path.join(pasta, cenario.nome);
try {
  for (const [nome, [conteudo]] of Object.entries(cenario.arquivos)) {
    fs.mkdirSync(path.dirname(path.join(projeto, nome)), { recursive: true });
    fs.writeFileSync(path.join(projeto, nome), conteudo);
  }

  const r = spawnSync(process.execPath, [path.join(raiz, 'cli', 'carcara.mjs'), 'cves', projeto, '--json'], { encoding: 'utf8' });
  if (r.status !== 0 && r.status !== 2) throw new Error(`a CLI falhou (${r.status}): ${r.stderr}`);
  const res = JSON.parse(r.stdout);

  const eventos = fs
    .readFileSync(path.join(projeto, '.carcara', 'eventos.jsonl'), 'utf8')
    .trim()
    .split('\n')
    .map((l) => JSON.parse(l));
  const t0 = Date.parse(eventos[0].ts);
  const limpar = (s) => String(s ?? '').split(projeto).join(`C:\\projetos\\${cenario.nome}`);

  const achado = (a) => ({
    prioridade: a.prioridade,
    id: a.id,
    componente: a.pacote ?? a.titulo,
    versao: a.versao ?? null,
    correcao: a.corrigida ? `atualizar para ${a.corrigida}` : a.correcao,
    titulo: a.titulo,
    motivo: a.motivo,
    onde: a.origem,
    kev: a.kev?.adicionada ?? null,
    epss: a.epss ? Math.round(a.epss.epss * 1000) / 10 : null,
  });

  const demo = {
    geradoEm: new Date().toISOString().slice(0, 10),
    versao: res.versao,
    fonte: res.fonte,
    projeto: {
      nome: cenario.nome,
      descricao: cenario.descricao,
      arquivos: Object.entries(cenario.arquivos).map(([caminho, [, nota]]) => ({ caminho, nota })),
    },
    eventos: eventos
      .filter((e) => e.tipo !== 'achado')
      .map((e) => ({ ms: Date.parse(e.ts) - t0, agente: e.agente, tipo: e.tipo, mensagem: limpar(e.mensagem) })),
    contagem: res.contagem,
    achados: res.achados.slice(0, 12).map(achado),
    fimDeSuporte: res.achados.filter((a) => String(a.id).startsWith('EOL-')).map(achado),
    avisos: res.avisos.map(limpar),
  };

  fs.mkdirSync(path.dirname(saida), { recursive: true });
  fs.writeFileSync(saida, JSON.stringify(demo, null, 2) + '\n');
  console.log(`${saida}: ${demo.eventos.length} eventos, ${res.achados.length} achados (${JSON.stringify(res.contagem)})`);
} finally {
  fs.rmSync(pasta, { recursive: true, force: true });
}

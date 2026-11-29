// Testes offline (sem rede). Rodar: npm test

import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { lerPackageLock, lerYarnLock, lerComposerLock, lerRequirements, lerTomlPackages, lerGemfileLock, encontrarLockfiles } from '../agentes/cves/lockfiles.mjs';
import { normalizar, versaoCorrigida, extrairDoOsvScanner } from '../agentes/cves/osv.mjs';
import { inventariarRuntime, interpretarStack } from '../agentes/cves/runtime.mjs';
import { classificar } from '../lib/prioridade.mjs';
import { compararVersoes, versaoExata } from '../lib/versao.mjs';
import { criarRegistro, lerEventos } from '../lib/eventos.mjs';
import { estadoInicial, aplicar, desenhar } from '../cli/monitor.mjs';

function pastaTemp() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'carcara-teste-'));
}

test('versões: comparação e exatidão', () => {
  assert.equal(compararVersoes('4.17.15', '4.17.21'), -1);
  assert.equal(compararVersoes('10.0.0', '9.9.9'), 1);
  assert.equal(compararVersoes('v1.2.3', '1.2.3'), 0);
  assert.equal(compararVersoes('1.0.0-rc1', '1.0.0'), -1);
  assert.ok(versaoExata('8.2.10'));
  assert.ok(!versaoExata('8.2'));
});

test('lockfiles: npm v3 e v1', () => {
  const v3 = lerPackageLock(JSON.stringify({ packages: { '': {}, 'node_modules/a': { version: '1.0.0' }, 'node_modules/a/node_modules/@s/b': { version: '2.0.0', dev: true }, 'node_modules/l': { link: true } } }));
  assert.deepEqual(v3.map((p) => p.nome + '@' + p.versao), ['a@1.0.0', '@s/b@2.0.0']);
  const v1 = lerPackageLock(JSON.stringify({ dependencies: { a: { version: '1.0.0', dependencies: { c: { version: '3.0.0' } } } } }));
  assert.deepEqual(v1.map((p) => p.nome), ['a', 'c']);
});

test('lockfiles: yarn clássico e berry', () => {
  const classico = '"@babel/core@^7.0.0", "@babel/core@^7.1.0":\n  version "7.2.0"\n\nlodash@^4:\n  version "4.17.15"\n';
  assert.deepEqual(lerYarnLock(classico).map((p) => p.nome + '@' + p.versao), ['@babel/core@7.2.0', 'lodash@4.17.15']);
  const berry = '__metadata:\n  version: 6\n\n"lodash@npm:^4":\n  version: 4.17.21\n\n"app@workspace:.":\n  version: 0.0.0-use.local\n';
  assert.deepEqual(lerYarnLock(berry).map((p) => p.nome + '@' + p.versao), ['lodash@4.17.21']);
});

test('lockfiles: composer, requirements, toml, gemfile', () => {
  assert.deepEqual(lerComposerLock(JSON.stringify({ packages: [{ name: 'laravel/framework', version: 'v10.1.0' }, { name: 'x/y', version: 'dev-main' }] })), [{ nome: 'laravel/framework', versao: '10.1.0', dev: false }]);
  assert.deepEqual([...lerRequirements('Django==3.2.0\nrequests[socks] == 2.0.1 ; python_version>"3"\nflask>=2\n# c\n')], [{ nome: 'django', versao: '3.2.0' }, { nome: 'requests', versao: '2.0.1' }]);
  assert.deepEqual(lerTomlPackages('[[package]]\nname = "serde"\nversion = "1.0.1"\n\n[[package]]\nname = "rand"\nversion = "0.8.0"\n'), [{ nome: 'serde', versao: '1.0.1' }, { nome: 'rand', versao: '0.8.0' }]);
  assert.deepEqual(lerGemfileLock('GEM\n  remote: https://rubygems.org/\n  specs:\n    rails (7.0.1)\n      actionpack (= 7.0.1)\n    nokogiri (1.13.0-x86_64-linux)\n\nPLATFORMS\n'), [{ nome: 'rails', versao: '7.0.1' }, { nome: 'nokogiri', versao: '1.13.0' }]);
});

test('lockfiles: descoberta ignora node_modules e vendor', () => {
  const r = encontrarLockfiles('/x', ['package-lock.json', 'api/composer.lock', 'requirements-dev.txt', 'README.md']);
  assert.deepEqual(r.map((l) => l.caminho + ':' + l.ecossistema), ['package-lock.json:npm', 'api/composer.lock:Packagist', 'requirements-dev.txt:PyPI']);
});

const VULN_GHSA = {
  id: 'GHSA-35jh-r3h4-6jhm',
  aliases: ['CVE-2021-23337'],
  summary: 'Command Injection in lodash',
  database_specific: { severity: 'HIGH' },
  affected: [{ package: { name: 'lodash', ecosystem: 'npm' }, ranges: [{ type: 'SEMVER', events: [{ introduced: '0' }, { fixed: '4.17.21' }] }] }],
};
const VULN_CVE_DUPLICADA = { id: 'CVE-2021-23337', aliases: ['GHSA-35jh-r3h4-6jhm'], affected: [] };

test('OSV: versão corrigida e junção de aliases', () => {
  const pacote = { nome: 'lodash', versao: '4.17.15', ecossistema: 'npm', origem: 'package-lock.json' };
  assert.equal(versaoCorrigida(VULN_GHSA, pacote), '4.17.21');
  const achados = normalizar([{ pacote, vulns: [VULN_GHSA, VULN_CVE_DUPLICADA], grupos: [] }], 'osv-api');
  assert.equal(achados.length, 1);
  assert.equal(achados[0].id, 'CVE-2021-23337');
  assert.equal(achados[0].severidade, 'ALTA');
  assert.equal(achados[0].corrigida, '4.17.21');
});

test('OSV: pacote malicioso vira P0', () => {
  const pacote = { nome: 'evil', versao: '1.0.0', ecossistema: 'npm', origem: 'package-lock.json' };
  const [a] = normalizar([{ pacote, vulns: [{ id: 'MAL-2025-1', summary: 'Malicious code in evil' }], grupos: [] }], 'osv-api');
  assert.equal(a.malicioso, true);
  assert.equal(classificar(a).prioridade, 'P0');
});

test('OSV: leitura da saída do osv-scanner', () => {
  const json = { results: [{ source: { path: path.join('/proj', 'package-lock.json') }, packages: [{ package: { name: 'lodash', version: '4.17.15', ecosystem: 'npm' }, vulnerabilities: [VULN_GHSA], groups: [{ ids: ['GHSA-35jh-r3h4-6jhm'], max_severity: '7.2' }] }] }] };
  const r = extrairDoOsvScanner(json, '/proj');
  assert.equal(r[0].pacote.origem, 'package-lock.json');
  assert.equal(r[0].grupos.length, 1);
});

test('prioridade: regras P0/P1/P2', () => {
  assert.equal(classificar({ severidade: 'MEDIA', kev: { adicionada: '2024-01-01' } }).prioridade, 'P0');
  assert.equal(classificar({ severidade: 'CRITICA', epss: { epss: 0.5 } }).prioridade, 'P0');
  assert.equal(classificar({ severidade: 'CRITICA', epss: { epss: 0.01 } }).prioridade, 'P1');
  assert.equal(classificar({ severidade: 'MEDIA', epss: { epss: 0.2 } }).prioridade, 'P1');
  assert.equal(classificar({ severidade: 'BAIXA' }).prioridade, 'P2');
});

test('runtime: Dockerfile, .nvmrc, composer.json e workflows', () => {
  const raiz = pastaTemp();
  fs.mkdirSync(path.join(raiz, '.github/workflows'), { recursive: true });
  fs.writeFileSync(path.join(raiz, 'Dockerfile'), 'FROM node:20.11.1-alpine AS build\nFROM nginx\nFROM ${BASE}\n');
  fs.writeFileSync(path.join(raiz, '.nvmrc'), 'v22.3.0\n');
  fs.writeFileSync(path.join(raiz, 'composer.json'), JSON.stringify({ require: { php: '^8.2' } }));
  fs.writeFileSync(path.join(raiz, '.github/workflows/ci.yml'), 'steps:\n  - uses: actions/checkout@v4\n  - uses: actions/setup-node@3d3c42e5aac5ba805825da76410c181273ba90b1\n  - uses: ./local\n');
  const arquivos = ['Dockerfile', '.nvmrc', 'composer.json', '.github/workflows/ci.yml'];
  const c = inventariarRuntime(raiz, arquivos);
  const img = c.filter((x) => x.tipo === 'imagem' && !x.ignorar);
  assert.deepEqual(img.map((x) => `${x.imagem}:${x.tag}:${x.produto}:${x.versao}`), ['node:20.11.1-alpine:nodejs:20.11.1', 'nginx:latest:nginx:']);
  assert.ok(c.some((x) => x.nome === 'node' && x.versao === '22.3.0'));
  assert.ok(c.some((x) => x.nome === 'php' && x.versao === '8.2' && x.piso));
  const acoes = c.filter((x) => x.tipo === 'action');
  assert.deepEqual(acoes.map((a) => a.fixadaPorSha), [false, true]);
});

test('stack descrita', () => {
  const s = interpretarStack('Laravel 10.48.2, PHP 8.2, MySQL 8 e Redis');
  assert.deepEqual(s.map((x) => [x.nome, x.versao, x.produto]), [['Laravel', '10.48.2', 'laravel'], ['PHP', '8.2', 'php'], ['MySQL', '8', 'mysql'], ['Redis', '', 'redis']]);
  assert.equal(s[0].osv.nome, 'laravel/framework');
});

test('eventos + monitor: gravação, leitura incremental e desenho', () => {
  const raiz = pastaTemp();
  const reg = criarRegistro(raiz);
  assert.ok(fs.readFileSync(path.join(raiz, '.carcara/.gitignore'), 'utf8').includes('*'));
  reg.emitir('cves', 'inicio', { mensagem: 'casando' });
  reg.emitir('cves', 'achado', { prioridade: 'P2', titulo: 'b', id: 'CVE-2', correcao: 'x' });
  reg.emitir('cves', 'achado', { prioridade: 'P0', titulo: 'a', id: 'CVE-1', correcao: 'atualizar para 2' });
  const { eventos, posicao } = lerEventos(reg.arquivo);
  assert.equal(eventos.length, 3);
  fs.appendFileSync(reg.arquivo, '{"incompleto":');
  assert.equal(lerEventos(reg.arquivo, posicao).eventos.length, 0);

  const estado = estadoInicial();
  for (const ev of eventos) aplicar(estado, ev);
  assert.deepEqual(estado.achados.map((a) => a.id), ['CVE-1', 'CVE-2']);
  const tela = desenhar(estado, { raiz, largura: 100, altura: 30 });
  assert.match(tela, /CVE-1/);
  assert.throws(() => reg.emitir('cves', 'inventado'));
});

test('aviso de versão nova: só quando a release é mais nova que a versão em uso', async () => {
  const { versaoMaisNova } = await import('../lib/atualizacao.mjs');
  assert.deepEqual(versaoMaisNova('v0.2.0', '0.1.0', 'x'), { versao: '0.2.0', link: 'x' });
  assert.equal(versaoMaisNova('v0.1.0', '0.1.0'), null);
  assert.equal(versaoMaisNova('v0.1.0', '0.2.0'), null);
  assert.equal(versaoMaisNova('v0.10.0', '0.9.9').versao, '0.10.0');
  assert.equal(versaoMaisNova('nightly', '0.1.0'), null);
  assert.equal(versaoMaisNova(undefined, '0.1.0'), null);
});

test('CHANGELOG tem a entrada da versão do package.json', () => {
  const raiz = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
  const { version } = JSON.parse(fs.readFileSync(path.join(raiz, 'package.json'), 'utf8'));
  const changelog = fs.readFileSync(path.join(raiz, 'CHANGELOG.md'), 'utf8');
  const titulos = changelog.split(/\r?\n/).filter((l) => l.startsWith('## ['));
  assert.ok(titulos.some((l) => l.startsWith(`## [${version}]`)), `falta "## [${version}]" no CHANGELOG`);
});

test('leitores novos: pnpm, Pipfile.lock, go.sum, pom.xml, gradle, NuGet, csproj, pyproject', async () => {
  const L = await import('../agentes/cves/lockfiles.mjs');
  assert.deepEqual(L.lerPnpmLock("lockfileVersion: '6.0'\n\npackages:\n\n  /express@4.17.1:\n    resolution: {}\n\n  /@nestjs/core@10.0.0(rxjs@7.8.1):\n    resolution: {}\n").map((p) => p.nome + '@' + p.versao), ['express@4.17.1', '@nestjs/core@10.0.0']);
  assert.deepEqual(L.lerPnpmLock('packages:\n  /lodash/4.17.15:\n    x: 1\n').map((p) => p.versao), ['4.17.15']);
  assert.deepEqual(L.lerPipfileLock(JSON.stringify({ default: { Celery: { version: '==5.0.0' } }, develop: { pytest: { version: '==6.0.0' } } })), [
    { nome: 'celery', versao: '5.0.0', dev: false },
    { nome: 'pytest', versao: '6.0.0', dev: true },
  ]);
  assert.deepEqual(L.lerGoSum('github.com/gin-gonic/gin v1.7.0 h1:a=\ngithub.com/gin-gonic/gin v1.7.0/go.mod h1:b=\n'), [{ nome: 'github.com/gin-gonic/gin', versao: '1.7.0' }]);
  const pom = L.lerPomXml('<project><properties><log4j.version>2.14.1</log4j.version></properties><dependencies><dependency><groupId>org.apache.logging.log4j</groupId><artifactId>log4j-core</artifactId><version>${log4j.version}</version></dependency><dependency><groupId>a</groupId><artifactId>b</artifactId><version>${fora}</version></dependency></dependencies></project>');
  assert.deepEqual([...pom], [{ nome: 'org.apache.logging.log4j:log4j-core', versao: '2.14.1' }]);
  assert.equal(pom.semVersaoExata.length, 1);
  assert.deepEqual(L.lerGradle("implementation 'org.springframework:spring-web:5.3.0'\nimplementation(\"com.x:y:1.2\")"), [
    { nome: 'org.springframework:spring-web', versao: '5.3.0' },
    { nome: 'com.x:y', versao: '1.2' },
  ]);
  assert.deepEqual(L.lerNugetLock(JSON.stringify({ dependencies: { 'net6.0': { 'Newtonsoft.Json': { resolved: '12.0.1' } } } })), [{ nome: 'Newtonsoft.Json', versao: '12.0.1' }]);
  assert.deepEqual(L.lerCsproj('<PackageReference Include="Serilog" Version="2.10.0" />'), [{ nome: 'Serilog', versao: '2.10.0' }]);
  const py = L.lerPyproject('[project]\ndependencies = ["pandas==1.3.0", "httpx>=0.20"]\n');
  assert.deepEqual([...py], [{ nome: 'pandas', versao: '1.3.0' }]);
  assert.deepEqual(py.semVersaoExata, ['httpx>=0.20']);
  const req = L.lerRequirements('Django==3.2.0\nflask>=1.0 # web\n-r base.txt\n');
  assert.deepEqual(req.map((p) => p.nome), ['django']);
  assert.deepEqual(req.semVersaoExata, ['flask>=1.0']);
});

test('manifesto só conta onde não há lockfile do mesmo ecossistema na pasta', async () => {
  const { encontrarLockfiles } = await import('../agentes/cves/lockfiles.mjs');
  const r = encontrarLockfiles('.', ['ml/pyproject.toml', 'ml/poetry.lock', 'etl/pyproject.toml', 'gw/go.mod', 'gw/go.sum']);
  assert.deepEqual(r.map((l) => l.caminho).sort(), ['etl/pyproject.toml', 'gw/go.sum', 'ml/poetry.lock']);
});

test('--stack: ecossistemas prováveis de uma biblioteca citada pelo nome', async () => {
  const { ecossistemasProvaveis, codigoSemManifesto } = await import('../agentes/cves/index.mjs');
  assert.deepEqual(ecossistemasProvaveis('pypi:Pillow'), [{ nome: 'Pillow', ecossistema: 'PyPI' }]);
  assert.equal(ecossistemasProvaveis('org.apache.logging.log4j:log4j-core')[0].ecossistema, 'Maven');
  assert.equal(ecossistemasProvaveis('laravel/framework')[0].ecossistema, 'Packagist');
  assert.equal(ecossistemasProvaveis('github.com/gin-gonic/gin')[0].ecossistema, 'Go');
  assert.equal(ecossistemasProvaveis('@nestjs/core')[0].ecossistema, 'npm');
  assert.deepEqual(ecossistemasProvaveis('Pillow').map((e) => e.ecossistema), ['PyPI', 'npm', 'RubyGems', 'crates.io']);
  const avisos = codigoSemManifesto(['scripts/a.py', 'api/b.py', 'api/requirements.txt', 'web/package.json'], [{ caminho: 'api/requirements.txt', ecossistema: 'PyPI' }]);
  assert.equal(avisos.length, 2);
  assert.match(avisos[0], /1 arquivo\(s\) Python .* em scripts/);
  assert.match(avisos[1], /web\/package\.json sem lockfile/);
});

test('varreduras: configuração, frequência, diferença e avisos', async () => {
  const v = await import('../lib/varreduras.mjs');
  const home = pastaTemp();
  const env = { CARCARA_HOME: home, CARCARA_SIMULAR_AGENDA: '1' };
  const proj = pastaTemp();

  // a tela manda qualquer coisa: só pastas absolutas, hora válida, frequência conhecida, sem repetir
  const cfg = v.gravarConfig({ ativo: true, hora: '25:99', avisar: 'x', projetos: [
    { pasta: proj, ativo: true, frequencia: 'toda semana' }, { pasta: proj, ativo: false }, { pasta: 'relativa', ativo: true },
  ] }, env);
  assert.equal(cfg.hora, '09:00');
  assert.equal(cfg.avisar, 'novo');
  assert.equal(cfg.projetos.length, 1);
  assert.deepEqual(v.lerConfig(env).projetos[0].frequencia, 'toda semana');

  const agora = new Date('2026-12-10T09:00:00Z');
  assert.equal(v.estaNoDia({ frequencia: 'todo dia' }, null, agora), true);
  assert.equal(v.estaNoDia({ frequencia: 'todo dia' }, { ts: '2026-12-09T09:30:00Z' }, agora), true); // atrasou meia hora ontem
  assert.equal(v.estaNoDia({ frequencia: 'toda semana' }, { ts: '2026-12-08T09:00:00Z' }, agora), false);
  assert.equal(v.estaNoDia({ frequencia: 'toda semana' }, { ts: '2026-12-03T09:00:00Z' }, agora), true);

  // primeira rodada: P1 → avisa; segunda igual → não avisa; terceira com P0 novo → avisa a falha nova
  const avisos = [];
  let achados = [{ id: 'GHSA-1', pacote: 'next', versao: '14.1.0', prioridade: 'P1', corrigida: '14.2.25' }];
  const analisar = async () => ({ contagem: { P0: achados.filter((a) => a.prioridade === 'P0').length, P1: achados.filter((a) => a.prioridade === 'P1').length, P2: 0 }, achados, relatorio: path.join(proj, 'r.md') });
  const rodar = (dia) => v.rodarVarreduras({ analisar, env, avisar: (m) => avisos.push(m), agora: () => new Date(dia) });
  assert.equal((await rodar('2026-12-01T09:00:00Z')).length, 1);
  assert.equal(avisos.length, 1);
  assert.equal((await rodar('2026-12-02T09:00:00Z')).length, 0); // semanal: ainda não é o dia
  assert.equal((await v.rodarVarreduras({ analisar, env, avisar: (m) => avisos.push(m), todos: true })).length, 1);
  assert.equal(avisos.length, 1); // nada novo
  achados = [...achados, { id: 'CVE-2', pacote: 'axios', versao: '1.6.0', prioridade: 'P0', corrigida: '1.8.2' }];
  const [ultima] = await rodar('2026-12-20T09:00:00Z');
  assert.equal(ultima.novos, 1);
  assert.equal(avisos.length, 2);
  assert.match(avisos[1].texto, /Falha nova P0: axios 1\.6\.0\. Atualize para 1\.8\.2/);
  assert.equal(v.historicoGeral(10, env).length, 3);

  // agenda: npx (pasta temporária) usa a versão fixada; instalado usa o node e a CLI
  const npx = v.comandoDaTarefa({ cli: '/home/a/.npm/_npx/x/node_modules/carcara-security/cli/carcara.mjs', node: '/usr/bin/node', versao: '0.2.0', plataforma: 'linux' });
  assert.deepEqual(npx, { exe: '/usr/bin/npx', args: ['-y', 'carcara-security@0.2.0', 'varredura', '--rodar'] });
  const cron = v.crontabCom('0 1 * * * backup\n', { exe: '/usr/bin/node', args: ["/opt/it's/cli.mjs", 'varredura', '--rodar'] }, '07:30');
  assert.equal(cron, String.raw`0 1 * * * backup
30 7 * * * '/usr/bin/node' '/opt/it'\''s/cli.mjs' 'varredura' '--rodar' >/dev/null 2>&1 # carcara-security varredura
`);
  assert.equal(v.crontabCom(cron, null, null), '0 1 * * * backup\n');
  assert.match(v.scriptNotificacaoWindows({ titulo: 'a<b', texto: "it's" }, 'C:\r.md'), /a&lt;b.*it&apos;&apos;s|a&lt;b/);
});

test('auditoria completa: comando evento e tela que espera o fim', async () => {
  const { spawnSync } = await import('node:child_process');
  const { abrirTelaAuditoria } = await import('../cli/tela-analise.mjs');
  const raiz = pastaTemp();
  const cli = fileURLToPath(new URL('../cli/carcara.mjs', import.meta.url));
  const evento = (...a) => spawnSync(process.execPath, [cli, 'evento', raiz, ...a], { encoding: 'utf8' });

  assert.equal(evento('--tipo', 'achado', '--prioridade', 'p1', '--id', 'SEC-AUT-07', '--titulo', 'Login sem limite').status, 0);
  assert.equal(evento('--tipo', 'invalido').status, 64);
  assert.equal(evento('--senha', 'x').status, 64);
  const [ev] = lerEventos(path.join(raiz, '.carcara', 'eventos.jsonl')).eventos;
  assert.equal(ev.prioridade, 'P1');
  assert.equal(ev.escopo, 'auditoria');
  assert.equal(ev.agente, 'checklist');

  process.env.CARCARA_SEM_NAVEGADOR = '1';
  const tela = await abrirTelaAuditoria({ arquivo: path.join(raiz, '.carcara', 'eventos.jsonl'), projeto: 'teste', intervaloMs: 50 });
  const resposta = await fetch(tela.url.replace('/?', '/eventos?'));
  const leitor = resposta.body.getReader();
  evento('--tipo', 'achado', '--prioridade', 'P0', '--id', 'X', '--titulo', 'novo', '--frente', 'auth');
  evento('--tipo', 'fim', '--frente', 'auth'); // fim de uma frente não encerra a auditoria
  evento('--tipo', 'fim', '--relatorio', 'r.md');
  let texto = '';
  while (!texto.includes('"resumo"')) texto += new TextDecoder().decode((await leitor.read()).value);
  assert.doesNotMatch(texto, /SEC-AUT-07/); // só o que veio depois de abrir
  assert.match(texto, /"contagem":\{"P0":1,"P1":0,"P2":0\}/);
  assert.match(texto, /"relatorio":"r\.md"/);
  assert.equal(texto.split('"tipo":"fim","resumo"').length - 1, 1);
  assert.match(texto, /"frente":"auth"/);
  await leitor.cancel();
  await fetch(tela.url.replace('/?', '/recebido?'), { method: 'POST' });
  await tela.aguardar();
});

test('tela: abre por padrão e fica fechada só quando deve', async () => {
  const { motivoSemTela, gravarPreferencia } = await import('../lib/preferencias.mjs');
  const env = { CARCARA_HOME: pastaTemp() };
  assert.equal(motivoSemTela(env, 'win32'), null);
  assert.equal(motivoSemTela(env, 'darwin'), null);
  assert.equal(motivoSemTela({ ...env, DISPLAY: ':0' }, 'linux'), null);
  assert.match(motivoSemTela(env, 'linux'), /interface gráfica/);
  assert.match(motivoSemTela({ ...env, CI: 'true' }, 'win32'), /CI/);
  assert.match(motivoSemTela({ ...env, SSH_CONNECTION: '1 2 3 4' }, 'darwin'), /SSH/);
  assert.match(motivoSemTela({ ...env, CARCARA_SEM_TELA: '1' }, 'win32'), /CARCARA_SEM_TELA/);
  gravarPreferencia('tela', false, env);
  assert.match(motivoSemTela(env, 'win32'), /desligada por você/);
  gravarPreferencia('tela', true, env);
  assert.equal(motivoSemTela(env, 'win32'), null);
});

test('agente e caminho: instruções completas com a pasta do pacote', async () => {
  const { spawnSync } = await import('node:child_process');
  const cli = fileURLToPath(new URL('../cli/carcara.mjs', import.meta.url));
  const raiz = path.resolve(path.dirname(cli), '..');
  const rodar = (cmd) => spawnSync(process.execPath, [cli, cmd], { encoding: 'utf8' });
  assert.equal(rodar('caminho').stdout.trim(), raiz);
  const texto = rodar('agente').stdout;
  const pasta = raiz.split(path.sep).join('/');
  assert.match(texto, /^# Instruções do Carcará/);
  assert.ok(texto.includes(`${pasta}/AGENTS.md`));
  assert.ok(texto.includes(`node "${pasta}/cli/carcara.mjs" cves`));
  assert.ok(!texto.includes('<diretório deste skill>'));
  assert.ok(!texto.startsWith('---'));
  for (const arq of ['AGENTS.md', 'checklist/INDICE.md']) assert.ok(fs.existsSync(path.join(raiz, arq)), arq);
});

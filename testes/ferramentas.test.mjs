// Registro de ferramentas, quadro de cobertura e leitor do Trivy.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { FERRAMENTAS, cobertura, receitaDeInstalacao, comoInstalar, textoCobertura, detectar } from '../lib/ferramentas.mjs';
import { lerSaidaTrivy, argumentosTrivy } from '../agentes/cves/trivy.mjs';

test('ferramentas: registro coerente', () => {
  for (const f of FERRAMENTAS) {
    assert.ok(f.id && f.nome && f.repo && f.licenca && f.etapa && f.para, f.id);
    if (!f.futura) assert.ok(f.instalar && f.pagina && (f.versao || f.skill), f.id);
    for (const receitas of Object.values(f.instalar || {})) for (const r of receitas) assert.doesNotMatch(r.cmd, /curl|wget|\|\s*(ba)?sh/, `${f.id}: nada de curl | bash`);
  }
  assert.equal(detectar('gitleaks'), null, 'futura não é detectada');
});

test('ferramentas: skill da Cloudflare é detectada pela pasta, sem rodar nada', () => {
  const so = (...pastas) => ({ home: '/home/a', cwd: '/proj', existe: (p) => pastas.some((x) => p === path.join(x, 'SKILL.md')), rodar: () => assert.fail('skill não se executa') });
  assert.equal(detectar('security-audit', so()), null);
  const global = detectar('security-audit', so(path.join('/home/a', '.claude', 'skills', 'security-audit')));
  assert.deepEqual(global, { exe: path.join('/home/a', '.claude', 'skills', 'security-audit'), versao: 'skill' });
  assert.ok(detectar('security-audit', so(path.join('/proj', '.agents', 'skills', 'security-audit'))), 'no projeto também vale');
  const r = receitaDeInstalacao('security-audit', { plataforma: 'win32', achar: (c) => (c === 'npx' ? 'C:/npx.cmd' : null) });
  assert.match(r.cmd, /skills add https:\/\/github\.com\/cloudflare\/security-audit-skill --skill security-audit .*-y$/);
});

test('ferramentas: receita pelo gerenciador que existe, ou a página oficial', () => {
  const so = (...tem) => ({ plataforma: 'win32', achar: (c) => (tem.includes(c) ? `C:/${c}.exe` : null) });
  assert.equal(receitaDeInstalacao('osv-scanner', so('scoop', 'winget')).com, 'scoop'); // oficial primeiro
  assert.equal(receitaDeInstalacao('osv-scanner', so('winget')).com, 'winget');
  assert.match(comoInstalar('trivy', so('winget')), /AquaSecurity\.Trivy.*comunidade/);
  assert.match(comoInstalar('nuclei', so('winget')), /^baixe em https:\/\/docs\.projectdiscovery\.io/);
  assert.equal(receitaDeInstalacao('nuclei', { plataforma: 'darwin', achar: (c) => (c === 'brew' ? '/opt/brew' : null) }).cmd, 'brew install nuclei');
});

test('ferramentas: cobertura só sugere o que faz diferença no projeto', () => {
  const op = { plataforma: 'linux', achar: () => null };
  const semDocker = cobertura('bibliotecas', { arquivos: ['package.json', 'package-lock.json'], lockfiles: 1 }, {}, op);
  assert.deepEqual(semDocker.map((c) => c.id), ['osv-scanner']);
  const comDocker = cobertura('bibliotecas', { arquivos: ['api/Dockerfile', 'docker-compose.yml'], lockfiles: 0 }, { 'osv-scanner': '2.7.1' }, op);
  assert.deepEqual(comDocker.map((c) => [c.id, c.usada]), [['osv-scanner', true], ['trivy', false]]);
  assert.match(textoCobertura(comDocker)[1], /Trivy não instalado \(o projeto tem Dockerfile/);
  assert.deepEqual(cobertura('pentest', { pentest: true }, { nuclei: '3.11.0' }).map((c) => c.usada), [true]);
});

test('trivy: lê o JSON do trivy config', () => {
  assert.deepEqual(argumentosTrivy('/p').slice(0, 2), ['config', '--format']);
  const json = {
    Results: [
      {
        Target: 'Dockerfile',
        Misconfigurations: [
          { ID: 'DS002', AVDID: 'AVD-DS-0002', Title: "Image user should not be 'root'", Severity: 'HIGH', Status: 'FAIL', Resolution: 'Add USER', Message: 'Specify at least 1 USER command', PrimaryURL: 'https://avd.aquasec.com/misconfig/ds002', CauseMetadata: { StartLine: 12 } },
          { ID: 'DS026', Title: 'No HEALTHCHECK', Severity: 'LOW', Status: 'FAIL' },
          { ID: 'DS001', Title: 'ok', Severity: 'MEDIUM', Status: 'PASS' },
        ],
      },
    ],
  };
  const a = lerSaidaTrivy(json);
  assert.equal(a.length, 2);
  assert.deepEqual([a[0].id, a[0].prioridade, a[0].origem, a[0].item], ['AVD-DS-0002', 'P1', 'Dockerfile:12', 'SEC-DEP-05']);
  assert.equal(a[1].prioridade, 'P2');
});

test('agendar: seletor de pastas', async () => {
  const fs = await import('node:fs');
  const os = await import('node:os');
  const path = await import('node:path');
  const { listarPastas, atalhosDePastas } = await import('../lib/varreduras.mjs');
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'carcara-teste-'));
  for (const d of ['loja', 'Api', '.git', 'node_modules', 'docs']) fs.mkdirSync(path.join(raiz, d));
  fs.writeFileSync(path.join(raiz, 'loja', 'package.json'), '{}');
  fs.writeFileSync(path.join(raiz, 'Api', 'requirements.txt'), '');
  const r = listarPastas(raiz);
  assert.deepEqual(r.pastas.map((p) => p.nome), ['Api', 'docs', 'loja']); // ocultas e node_modules fora, ordem alfabética
  assert.deepEqual(r.pastas.map((p) => p.stack), ['Python', '', 'Node.js']);
  assert.equal(r.stack, '', 'a pasta de cima não vira projeto por causa das de dentro');
  assert.equal(r.pai, path.dirname(raiz));
  const at = atalhosDePastas('/proj', { home: '/home/a', plataforma: 'linux', existe: (p) => p.endsWith('Documents') });
  assert.deepEqual(at.map((a) => a.nome), ['Início', 'Documentos', 'Pasta atual']);
});

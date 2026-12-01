// Ferramentas de terceiros que o Carcará usa quando estão instaladas.
//
// Regra: toda opção funciona sem nenhuma delas (código próprio + OSV, KEV, EPSS, endoflife.date).
// Instaladas, aumentam a cobertura. Faltando, o Carcará mostra o que cada uma acrescentaria NAQUELE
// projeto e como instalar — e só instala com confirmação, pelo gerenciador de pacotes, nunca com
// `curl | bash` nem desligando antivírus.
//
// Este registro é a fonte única: o comando `ferramentas`, o quadro "Cobertura" (tela, relatório,
// JSON) e os créditos leem daqui.

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { acharExecutavel } from './sistema.mjs';

const tem = (arquivos, re) => arquivos.some((a) => re.test(a));

// Skills de terceiros não são executáveis: quem as usa é a IA, na auditoria completa. O instalador
// `skills` (skills.sh) grava em uma destas pastas, no usuário (-g) ou no projeto.
const pastasDeSkill = (nome, { home = os.homedir(), cwd = process.cwd() } = {}) =>
  [home, cwd].flatMap((base) => ['.claude', '.agents', '.codex'].map((d) => path.join(base, d, 'skills', nome)));

const receitaSkill = (cmd) => ({ win32: [{ com: 'npx', cmd, oficial: true }], darwin: [{ com: 'npx', cmd, oficial: true }], linux: [{ com: 'npx', cmd, oficial: true }] });

/**
 * instalar: por sistema, receitas em ordem de preferência. `com` é o gerenciador que precisa existir;
 * `oficial` diz se o método é o documentado pelo projeto (os outros são pacotes da comunidade).
 */
export const FERRAMENTAS = [
  {
    id: 'osv-scanner',
    nome: 'osv-scanner',
    repo: 'https://github.com/google/osv-scanner',
    licenca: 'Apache-2.0',
    etapa: 'bibliotecas',
    desde: 'v0.1',
    para: 'lê mais formatos de lockfile e casa versões direto no banco do OSV',
    relevante: ({ lockfiles = 0 }) => (lockfiles ? 'o projeto tem lockfiles: ele lê formatos que os leitores próprios não cobrem' : null),
    versao: ['--version'],
    instalar: {
      win32: [
        { com: 'scoop', cmd: 'scoop install osv-scanner', oficial: true },
        { com: 'winget', cmd: 'winget install --id Google.OSVScanner -e', oficial: false },
        { com: 'go', cmd: 'go install github.com/google/osv-scanner/v2/cmd/osv-scanner@latest', oficial: true },
      ],
      darwin: [{ com: 'brew', cmd: 'brew install osv-scanner', oficial: true }],
      linux: [
        { com: 'brew', cmd: 'brew install osv-scanner', oficial: true },
        { com: 'go', cmd: 'go install github.com/google/osv-scanner/v2/cmd/osv-scanner@latest', oficial: true },
      ],
    },
    pagina: 'https://google.github.io/osv-scanner/installation',
  },
  {
    id: 'trivy',
    nome: 'Trivy',
    repo: 'https://github.com/aquasecurity/trivy',
    licenca: 'Apache-2.0',
    etapa: 'bibliotecas',
    desde: 'v0.3',
    para: 'confere a configuração de Dockerfile e docker-compose (usuário root, imagem sem versão, segredo na imagem)',
    relevante: ({ arquivos = [] }) => (tem(arquivos, /(^|\/)(Dockerfile[^/]*|[^/]+\.dockerfile|docker-compose[^/]*\.ya?ml|compose\.ya?ml)$/i) ? 'o projeto tem Dockerfile ou docker-compose' : null),
    versao: ['--version'],
    instalar: {
      win32: [
        { com: 'winget', cmd: 'winget install --id AquaSecurity.Trivy -e', oficial: false },
        { com: 'choco', cmd: 'choco install trivy', oficial: false },
      ],
      darwin: [{ com: 'brew', cmd: 'brew install trivy', oficial: true }],
      linux: [{ com: 'brew', cmd: 'brew install trivy', oficial: true }],
    },
    pagina: 'https://trivy.dev/docs/latest/getting-started/installation/',
  },
  {
    id: 'nuclei',
    nome: 'Nuclei',
    repo: 'https://github.com/projectdiscovery/nuclei',
    licenca: 'MIT',
    etapa: 'pentest',
    desde: 'v0.3',
    para: 'milhares de verificações da comunidade no pentest (no passivo, só as seguras)',
    relevante: ({ pentest }) => (pentest ? 'soma as verificações da comunidade às do Carcará' : null),
    versao: ['-version'],
    instalar: {
      win32: [{ com: 'go', cmd: 'go install -v github.com/projectdiscovery/nuclei/v3/cmd/nuclei@latest', oficial: true }],
      darwin: [{ com: 'brew', cmd: 'brew install nuclei', oficial: true }],
      linux: [
        { com: 'brew', cmd: 'brew install nuclei', oficial: true },
        { com: 'go', cmd: 'go install -v github.com/projectdiscovery/nuclei/v3/cmd/nuclei@latest', oficial: true },
      ],
    },
    pagina: 'https://docs.projectdiscovery.io/tools/nuclei/install',
  },
  {
    // Skill da Cloudflare (MIT, jun/2026): a IA caça falhas no código por classe de ataque e um
    // verificador independente tenta derrubar cada candidato. Não casa versões com bases de CVE
    // (isso é a etapa Bibliotecas), por isso as duas se somam. Usada pela skill do Carcará na
    // auditoria completa, só com o aceite da pessoa (gasta muitos subagentes).
    id: 'security-audit',
    nome: 'security-audit',
    skill: 'security-audit',
    repo: 'https://github.com/cloudflare/security-audit-skill',
    licenca: 'MIT',
    etapa: 'código',
    desde: 'v0.3.2',
    para: 'skill da Cloudflare para a IA: caça falhas no código e confirma cada uma com um verificador independente (auditoria completa)',
    instalar: receitaSkill('npx -y skills add https://github.com/cloudflare/security-audit-skill --skill security-audit -g -a claude-code -y'),
    pagina: 'https://github.com/cloudflare/security-audit-skill#installation',
  },
  // ainda não integradas: aparecem no comando `ferramentas` como "em breve", para ninguém achar que faltam
  { id: 'gitleaks', nome: 'Gitleaks', repo: 'https://github.com/gitleaks/gitleaks', licenca: 'MIT', etapa: 'código', desde: 'v0.4', futura: true, para: 'segredos no código e no histórico do Git' },
  { id: 'semgrep', nome: 'Semgrep', repo: 'https://github.com/semgrep/semgrep', licenca: 'LGPL-2.1', etapa: 'código', desde: 'v0.4', futura: true, para: 'padrões inseguros no código (SQL montado com texto, eval…)' },
  { id: 'zizmor', nome: 'zizmor', repo: 'https://github.com/zizmorcore/zizmor', licenca: 'MIT', etapa: 'código', desde: 'v0.4', futura: true, para: 'falhas nos workflows do GitHub Actions' },
  { id: 'strix', nome: 'Strix', repo: 'https://github.com/usestrix/strix', licenca: 'Apache-2.0', etapa: 'pentest', desde: 'futuro', futura: true, para: 'pentest guiado por IA, só em staging (precisa de Docker e de uma chave de IA)' },
];

export const ferramenta = (id) => FERRAMENTAS.find((f) => f.id === id);

/** Caminho e versão, ou null se não estiver instalada (ou ainda não for integrada). Skill: a pasta dela. */
export function detectar(id, { achar = acharExecutavel, rodar = spawnSync, existe = fs.existsSync, home, cwd } = {}) {
  const f = ferramenta(id);
  if (!f || f.futura) return null;
  if (f.skill) {
    const pasta = pastasDeSkill(f.skill, { home, cwd }).find((d) => existe(path.join(d, 'SKILL.md')));
    return pasta ? { exe: pasta, versao: 'skill' } : null;
  }
  const exe = achar(f.id);
  if (!exe) return null;
  const r = rodar(exe, f.versao, { encoding: 'utf8', windowsHide: true, timeout: 15000 });
  const v = `${r.stdout || ''}\n${r.stderr || ''}`.match(/v?(\d+\.\d+\.\d+)/);
  return { exe, versao: v ? v[1] : '?' };
}

/** A receita de instalação que dá para usar nesta máquina (o primeiro gerenciador presente). */
export function receitaDeInstalacao(id, { plataforma = process.platform, achar = acharExecutavel } = {}) {
  const f = ferramenta(id);
  const receitas = f?.instalar?.[plataforma] || [];
  return receitas.find((r) => achar(r.com)) || null;
}

/** Texto curto de como instalar: o comando, ou a página oficial quando não há gerenciador. */
export function comoInstalar(id, opcoes) {
  const f = ferramenta(id);
  const r = receitaDeInstalacao(id, opcoes);
  if (r) return r.oficial ? r.cmd : `${r.cmd} (pacote da comunidade)`;
  return `baixe em ${f.pagina}`;
}

/**
 * Quadro de cobertura de uma etapa: o que rodou e, do que faltou, só o que faria diferença aqui.
 * `usadas` é {id: versao} das que rodaram nesta execução.
 */
export function cobertura(etapa, contexto, usadas = {}, opcoes) {
  const linhas = [];
  for (const f of FERRAMENTAS.filter((x) => x.etapa === etapa && !x.futura)) {
    if (usadas[f.id]) {
      linhas.push({ id: f.id, nome: f.nome, usada: true, versao: usadas[f.id], para: f.para });
      continue;
    }
    const motivo = f.relevante?.(contexto);
    if (motivo) linhas.push({ id: f.id, nome: f.nome, usada: false, motivo, para: f.para, instalar: comoInstalar(f.id, opcoes) });
  }
  return linhas;
}

/** Linhas de texto do quadro (terminal e relatório). */
export function textoCobertura(linhas) {
  return linhas.map((l) => (l.usada ? `✓ ${l.nome} ${l.versao}: ${l.para}` : `– ${l.nome} não instalado (${l.motivo}). Instalar: ${l.instalar}`));
}

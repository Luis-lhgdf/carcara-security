// Localiza manifestos e lockfiles e extrai pacotes com versão exata.
// Os leitores aqui são o modo reserva, usado quando o osv-scanner não está instalado.

import fs from 'node:fs';
import path from 'node:path';

const IGNORAR = new Set(['node_modules', 'vendor', '.git', '.carcara', 'dist', 'build', '.venv', 'venv', '__pycache__', 'target', '.next', '.nuxt', 'coverage']);

/** Percorre o projeto (até `profundidade`) e devolve caminhos relativos de arquivos. */
export function listarArquivos(raiz, profundidade = 6) {
  const saida = [];
  function andar(dir, nivel) {
    let entradas;
    try {
      entradas = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entradas) {
      if (e.isSymbolicLink()) continue;
      const abs = path.join(dir, e.name);
      if (e.isDirectory()) {
        if (IGNORAR.has(e.name)) continue;
        if (nivel < profundidade) andar(abs, nivel + 1);
      } else if (e.isFile()) {
        saida.push(path.relative(raiz, abs).split(path.sep).join('/'));
      }
    }
  }
  andar(raiz, 0);
  return saida;
}

function ler(raiz, rel) {
  return fs.readFileSync(path.join(raiz, rel), 'utf8');
}

// ---------- leitores ----------

export function lerPackageLock(texto) {
  const j = JSON.parse(texto);
  const out = [];
  if (j.packages) {
    for (const [chave, v] of Object.entries(j.packages)) {
      if (!chave || v.link || !v.version) continue;
      const nome = v.name || chave.slice(chave.lastIndexOf('node_modules/') + 'node_modules/'.length);
      out.push({ nome, versao: v.version, dev: !!v.dev });
    }
  } else if (j.dependencies) {
    (function rec(deps) {
      for (const [nome, v] of Object.entries(deps)) {
        if (v.version && !String(v.version).startsWith('file:')) out.push({ nome, versao: v.version, dev: !!v.dev });
        if (v.dependencies) rec(v.dependencies);
      }
    })(j.dependencies);
  }
  return out;
}

export function lerYarnLock(texto) {
  const out = [];
  let nome = null;
  for (const linha of texto.split(/\r?\n/)) {
    if (/^\S/.test(linha) && linha.trimEnd().endsWith(':')) {
      const spec = linha.trimEnd().slice(0, -1).split(',')[0].trim().replace(/^"|"$/g, '');
      const arroba = spec.lastIndexOf('@');
      nome = arroba > 0 ? spec.slice(0, arroba) : spec;
      if (nome === '__metadata') nome = null;
      continue;
    }
    const m = linha.match(/^\s+version:?\s+"?([^"\s]+)"?/);
    if (m && nome) {
      if (!m[1].includes('use.local')) out.push({ nome, versao: m[1] });
      nome = null;
    }
  }
  return out;
}

export function lerComposerLock(texto) {
  const j = JSON.parse(texto);
  const out = [];
  for (const [lista, dev] of [[j.packages, false], [j['packages-dev'], true]]) {
    for (const p of lista || []) {
      if (!p.name || !p.version || String(p.version).startsWith('dev-')) continue;
      out.push({ nome: p.name, versao: String(p.version).replace(/^v/i, ''), dev });
    }
  }
  return out;
}

export function lerRequirements(texto) {
  const out = [];
  for (const linha of texto.split(/\r?\n/)) {
    const m = linha.trim().match(/^([A-Za-z0-9_.\-]+)(?:\[[^\]]*\])?\s*==\s*([^\s;#\\]+)/);
    if (m) out.push({ nome: m[1].toLowerCase(), versao: m[2] });
  }
  return out;
}

/** Cargo.lock, poetry.lock e uv.lock usam blocos [[package]] com name/version. */
export function lerTomlPackages(texto) {
  const out = [];
  for (const bloco of texto.split(/^\[\[package\]\]\s*$/m).slice(1)) {
    const nome = bloco.match(/^name\s*=\s*"([^"]+)"/m);
    const versao = bloco.match(/^version\s*=\s*"([^"]+)"/m);
    if (nome && versao) out.push({ nome: nome[1], versao: versao[1] });
  }
  return out;
}

export function lerGemfileLock(texto) {
  const out = [];
  let emSpecs = false;
  for (const linha of texto.split(/\r?\n/)) {
    if (/^\S/.test(linha)) emSpecs = false;
    if (/^ {2}specs:\s*$/.test(linha)) {
      emSpecs = true;
      continue;
    }
    if (!emSpecs) continue;
    const m = linha.match(/^ {4}([^\s(]+) \(([^)]+)\)\s*$/);
    if (m) out.push({ nome: m[1], versao: m[2].split('-')[0] });
  }
  return out;
}

// nome do arquivo → ecossistema OSV e leitor reserva (null = só com osv-scanner)
export const LOCKFILES = [
  { arquivo: 'package-lock.json', ecossistema: 'npm', ler: lerPackageLock },
  { arquivo: 'npm-shrinkwrap.json', ecossistema: 'npm', ler: lerPackageLock },
  { arquivo: 'yarn.lock', ecossistema: 'npm', ler: lerYarnLock },
  { arquivo: 'pnpm-lock.yaml', ecossistema: 'npm', ler: null },
  { arquivo: 'bun.lock', ecossistema: 'npm', ler: null },
  { arquivo: 'composer.lock', ecossistema: 'Packagist', ler: lerComposerLock },
  { arquivo: 'poetry.lock', ecossistema: 'PyPI', ler: lerTomlPackages },
  { arquivo: 'uv.lock', ecossistema: 'PyPI', ler: lerTomlPackages },
  { arquivo: 'Pipfile.lock', ecossistema: 'PyPI', ler: null },
  { arquivo: /^requirements.*\.txt$/, ecossistema: 'PyPI', ler: lerRequirements },
  { arquivo: 'Cargo.lock', ecossistema: 'crates.io', ler: lerTomlPackages },
  { arquivo: 'Gemfile.lock', ecossistema: 'RubyGems', ler: lerGemfileLock },
  { arquivo: 'go.sum', ecossistema: 'Go', ler: null },
  { arquivo: 'pom.xml', ecossistema: 'Maven', ler: null },
  { arquivo: 'gradle.lockfile', ecossistema: 'Maven', ler: null },
  { arquivo: 'packages.lock.json', ecossistema: 'NuGet', ler: null },
  { arquivo: 'pubspec.lock', ecossistema: 'Pub', ler: null },
  { arquivo: 'mix.lock', ecossistema: 'Hex', ler: null },
];

function casa(regra, nome) {
  return typeof regra === 'string' ? regra === nome : regra.test(nome);
}

/** Lockfiles encontrados no projeto, com o leitor reserva correspondente. */
export function encontrarLockfiles(raiz, arquivos = listarArquivos(raiz)) {
  const achados = [];
  for (const rel of arquivos) {
    const base = rel.split('/').pop();
    const regra = LOCKFILES.find((l) => casa(l.arquivo, base));
    if (regra) achados.push({ caminho: rel, ecossistema: regra.ecossistema, ler: regra.ler });
  }
  return achados;
}

/** Lê os pacotes de um lockfile com o leitor reserva. */
export function lerPacotes(raiz, lock) {
  if (!lock.ler) return null;
  const pacotes = lock.ler(ler(raiz, lock.caminho));
  const vistos = new Set();
  return pacotes
    .filter((p) => {
      const k = p.nome + '@' + p.versao;
      if (vistos.has(k)) return false;
      vistos.add(k);
      return true;
    })
    .map((p) => ({ ...p, ecossistema: lock.ecossistema, origem: lock.caminho }));
}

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

/**
 * Leitores de manifesto (não lockfile) devolvem em `semVersaoExata` o que foi visto sem versão
 * fixa: sem a versão instalada não dá para casar CVE, mas a pessoa precisa saber o que ficou de fora.
 */
function comIgnorados(lista, ignorados) {
  lista.semVersaoExata = ignorados;
  return lista;
}

export function lerRequirements(texto) {
  const out = [];
  const ignorados = [];
  for (const bruta of texto.split(/\r?\n/)) {
    const linha = bruta.replace(/#.*/, '').trim();
    if (!linha || linha.startsWith('-')) continue;
    const m = linha.match(/^([A-Za-z0-9_.\-]+)(?:\[[^\]]*\])?\s*===?\s*([^\s;#\\,]+)/);
    if (m) out.push({ nome: m[1].toLowerCase(), versao: m[2] });
    else {
      const nome = linha.match(/^([A-Za-z0-9_.\-]+)/);
      if (nome) ignorados.push(linha);
    }
  }
  return comIgnorados(out, ignorados);
}

/** pnpm-lock.yaml (v5 a v9): chaves da seção packages, "/nome@1.2.3:", "nome@1.2.3:" ou "/nome/1.2.3:". */
export function lerPnpmLock(texto) {
  const out = [];
  const secao = texto.split(/^packages:\s*$/m)[1] ?? '';
  const fim = secao.search(/^\S/m);
  for (const linha of (fim >= 0 ? secao.slice(0, fim) : secao).split(/\r?\n/)) {
    let m = linha.match(/^ {2}['"]?\/?((?:@[^@/\s]+\/)?[^@/\s'"]+)@(\d[^:()\s'"]*)/);
    if (!m) m = linha.match(/^ {2}['"]?\/((?:@[^/\s]+\/)?[^/\s]+)\/(\d[^:()\s'"/]*)/);
    if (m) out.push({ nome: m[1], versao: m[2] });
  }
  return out;
}

/** Pipfile.lock: JSON com "default" e "develop", versões "==1.2.3". */
export function lerPipfileLock(texto) {
  const j = JSON.parse(texto);
  const out = [];
  for (const [grupo, dev] of [['default', false], ['develop', true]]) {
    for (const [nome, d] of Object.entries(j[grupo] || {})) {
      const v = String(d?.version || '').replace(/^==/, '');
      if (v) out.push({ nome: nome.toLowerCase(), versao: v, dev });
    }
  }
  return out;
}

/** go.sum: "módulo v1.2.3 h1:..."; as linhas "/go.mod" repetem o módulo. */
export function lerGoSum(texto) {
  const out = [];
  for (const linha of texto.split(/\r?\n/)) {
    const m = linha.match(/^(\S+)\s+v?([^\s/]+)\s+h1:/);
    if (m) out.push({ nome: m[1], versao: m[2].replace(/\+incompatible$/, '') });
  }
  return out;
}

/** go.mod: bloco require (para quando não há go.sum). */
export function lerGoMod(texto) {
  const out = [];
  for (const m of texto.matchAll(/^\s*(?:require\s+)?([a-z0-9][\w.\-]*\.[a-z]{2,}\/\S+)\s+v([\w.\-+]+)/gim)) {
    out.push({ nome: m[1], versao: m[2].replace(/\+incompatible$/, '') });
  }
  return out;
}

/** pom.xml: dependências com versão literal ou ${propriedade} definida no próprio arquivo. */
export function lerPomXml(texto) {
  const props = {};
  const blocoProps = texto.match(/<properties>([\s\S]*?)<\/properties>/);
  if (blocoProps) for (const m of blocoProps[1].matchAll(/<([\w.\-]+)>([^<]+)<\/\1>/g)) props[m[1]] = m[2].trim();
  const out = [];
  const ignorados = [];
  for (const dep of texto.matchAll(/<dependency>([\s\S]*?)<\/dependency>/g)) {
    const g = dep[1].match(/<groupId>([^<]+)<\/groupId>/)?.[1]?.trim();
    const a = dep[1].match(/<artifactId>([^<]+)<\/artifactId>/)?.[1]?.trim();
    let v = dep[1].match(/<version>([^<]+)<\/version>/)?.[1]?.trim();
    if (!g || !a) continue;
    if (v) v = v.replace(/\$\{([^}]+)\}/g, (_, k) => props[k] ?? `\${${k}}`);
    if (v && !v.includes('${') && !/^\[|^\(/.test(v)) out.push({ nome: `${g}:${a}`, versao: v });
    else ignorados.push(`${g}:${a}${v ? ' ' + v : ''}`);
  }
  return comIgnorados(out, ignorados);
}

/** build.gradle(.kts) e gradle.lockfile: coordenadas "grupo:artefato:versão". */
export function lerGradle(texto) {
  const out = [];
  for (const m of texto.matchAll(/["']?([\w.\-]+):([\w.\-]+):(\d[\w.\-]*)["'=]?/g)) out.push({ nome: `${m[1]}:${m[2]}`, versao: m[3] });
  return out;
}

/** packages.lock.json do NuGet: dependencies.<alvo>.<pacote>.resolved. */
export function lerNugetLock(texto) {
  const j = JSON.parse(texto);
  const out = [];
  for (const alvo of Object.values(j.dependencies || {})) {
    for (const [nome, d] of Object.entries(alvo || {})) if (d?.resolved) out.push({ nome, versao: d.resolved });
  }
  return out;
}

/** .csproj: <PackageReference Include="X" Version="1.2.3" />. */
export function lerCsproj(texto) {
  const out = [];
  for (const m of texto.matchAll(/<PackageReference\s+Include="([^"]+)"\s+Version="([^"]+)"/gi)) out.push({ nome: m[1], versao: m[2] });
  return out;
}

/** pyproject.toml sem lockfile: PEP 621 (dependencies = ["x==1.2"]) e Poetry (x = "1.2.3"). */
export function lerPyproject(texto) {
  const out = [];
  const ignorados = [];
  const pep = texto.match(/^\s*dependencies\s*=\s*\[([\s\S]*?)\]/m);
  if (pep) {
    for (const s of pep[1].matchAll(/["']([^"']+)["']/g)) {
      const m = s[1].match(/^([A-Za-z0-9_.\-]+)(?:\[[^\]]*\])?\s*===?\s*([\w.\-+]+)/);
      if (m) out.push({ nome: m[1].toLowerCase(), versao: m[2] });
      else ignorados.push(s[1].trim());
    }
  }
  const poetry = texto.match(/^\[tool\.poetry(?:\.group\.[\w-]+)?\.dependencies\]([\s\S]*?)(?=^\[|$(?![\s\S]))/m);
  if (poetry) {
    for (const m of poetry[1].matchAll(/^([A-Za-z0-9_.\-]+)\s*=\s*["']([^"']+)["']/gm)) {
      if (m[1] === 'python') continue;
      if (/^\d[\w.\-]*$/.test(m[2])) out.push({ nome: m[1].toLowerCase(), versao: m[2] });
      else ignorados.push(`${m[1]} ${m[2]}`);
    }
  }
  return comIgnorados(out, ignorados);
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
  { arquivo: 'pnpm-lock.yaml', ecossistema: 'npm', ler: lerPnpmLock },
  { arquivo: 'bun.lock', ecossistema: 'npm', ler: null },
  { arquivo: 'composer.lock', ecossistema: 'Packagist', ler: lerComposerLock },
  { arquivo: 'poetry.lock', ecossistema: 'PyPI', ler: lerTomlPackages },
  { arquivo: 'uv.lock', ecossistema: 'PyPI', ler: lerTomlPackages },
  { arquivo: 'Pipfile.lock', ecossistema: 'PyPI', ler: lerPipfileLock },
  { arquivo: /^requirements.*\.txt$/, ecossistema: 'PyPI', ler: lerRequirements },
  // manifesto: só vale quando não há lockfile do mesmo ecossistema na mesma pasta
  { arquivo: 'pyproject.toml', ecossistema: 'PyPI', ler: lerPyproject, manifesto: true },
  { arquivo: 'Cargo.lock', ecossistema: 'crates.io', ler: lerTomlPackages },
  { arquivo: 'Gemfile.lock', ecossistema: 'RubyGems', ler: lerGemfileLock },
  { arquivo: 'go.sum', ecossistema: 'Go', ler: lerGoSum },
  { arquivo: 'go.mod', ecossistema: 'Go', ler: lerGoMod, manifesto: true },
  { arquivo: 'pom.xml', ecossistema: 'Maven', ler: lerPomXml },
  { arquivo: 'gradle.lockfile', ecossistema: 'Maven', ler: lerGradle },
  { arquivo: /^build\.gradle(\.kts)?$/, ecossistema: 'Maven', ler: lerGradle, manifesto: true },
  { arquivo: 'packages.lock.json', ecossistema: 'NuGet', ler: lerNugetLock },
  { arquivo: /\.csproj$/, ecossistema: 'NuGet', ler: lerCsproj, manifesto: true },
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
    if (regra) achados.push({ caminho: rel, ecossistema: regra.ecossistema, ler: regra.ler, manifesto: !!regra.manifesto });
  }
  // manifesto (pyproject, go.mod, build.gradle, .csproj) só conta onde não há lockfile do mesmo
  // ecossistema na mesma pasta: o lockfile tem a versão instalada, o manifesto só a pedida
  const pasta = (c) => c.split('/').slice(0, -1).join('/');
  const comLock = new Set(achados.filter((a) => !a.manifesto).map((a) => `${pasta(a.caminho)}|${a.ecossistema}`));
  return achados.filter((a) => !a.manifesto || !comLock.has(`${pasta(a.caminho)}|${a.ecossistema}`));
}

/** Lê os pacotes de um lockfile com o leitor reserva. `semVersaoExata` lista o que ficou de fora. */
export function lerPacotes(raiz, lock) {
  if (!lock.ler) return null;
  const lidos = lock.ler(ler(raiz, lock.caminho));
  const vistos = new Set();
  const pacotes = lidos
    .filter((p) => {
      const k = p.nome + '@' + p.versao;
      if (vistos.has(k)) return false;
      vistos.add(k);
      return true;
    })
    .map((p) => ({ ...p, ecossistema: lock.ecossistema, origem: lock.caminho }));
  pacotes.semVersaoExata = lidos.semVersaoExata || [];
  return pacotes;
}

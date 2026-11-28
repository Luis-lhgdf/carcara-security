// Inventário de runtime: linguagens, imagens Docker, serviços, frameworks e GitHub Actions.
// Fim de suporte e última correção vêm do endoflife.date (determinístico).

import fs from 'node:fs';
import path from 'node:path';
import { obterJSON } from '../../lib/rede.mjs';
import { compararVersoes, versaoExata } from '../../lib/versao.mjs';

// imagem Docker / nome usado em .tool-versions → produto no endoflife.date
const PRODUTO = {
  node: 'nodejs', nodejs: 'nodejs', 'node.js': 'nodejs',
  php: 'php', python: 'python', ruby: 'ruby', golang: 'go', go: 'go',
  nginx: 'nginx', mysql: 'mysql', mariadb: 'mariadb', postgres: 'postgresql', postgresql: 'postgresql',
  redis: 'redis', mongo: 'mongodb', mongodb: 'mongodb', alpine: 'alpine', debian: 'debian', ubuntu: 'ubuntu',
  'eclipse-temurin': 'eclipse-temurin', openjdk: 'java', java: 'java', dotnet: 'dotnet', elixir: 'elixir',
  laravel: 'laravel', django: 'django', rails: 'rails', symfony: 'symfony', wordpress: 'wordpress',
  react: 'react', vue: 'vue', angular: 'angular', next: 'nextjs', 'next.js': 'nextjs', nextjs: 'nextjs',
  'spring boot': 'spring-boot', 'spring-boot': 'spring-boot', express: 'express', nuxt: 'nuxt',
};

// pacote de lockfile → framework com ciclo de suporte no endoflife.date
export const FRAMEWORKS = {
  'laravel/framework': 'laravel', 'symfony/http-kernel': 'symfony', django: 'django', rails: 'rails',
  react: 'react', vue: 'vue', '@angular/core': 'angular', next: 'nextjs', nuxt: 'nuxt', express: 'express',
};

// nome na descrição da stack → pacote OSV (para checar CVE quando a versão é exata)
const PACOTE_OSV = {
  laravel: { ecossistema: 'Packagist', nome: 'laravel/framework' },
  symfony: { ecossistema: 'Packagist', nome: 'symfony/http-kernel' },
  django: { ecossistema: 'PyPI', nome: 'django' },
  flask: { ecossistema: 'PyPI', nome: 'flask' },
  fastapi: { ecossistema: 'PyPI', nome: 'fastapi' },
  rails: { ecossistema: 'RubyGems', nome: 'rails' },
  react: { ecossistema: 'npm', nome: 'react' },
  vue: { ecossistema: 'npm', nome: 'vue' },
  angular: { ecossistema: 'npm', nome: '@angular/core' },
  next: { ecossistema: 'npm', nome: 'next' }, 'next.js': { ecossistema: 'npm', nome: 'next' }, nextjs: { ecossistema: 'npm', nome: 'next' },
  express: { ecossistema: 'npm', nome: 'express' },
  nuxt: { ecossistema: 'npm', nome: 'nuxt' },
};

function lerSeExiste(raiz, rel) {
  try {
    return fs.readFileSync(path.join(raiz, rel), 'utf8');
  } catch {
    return null;
  }
}

function limparVersao(v) {
  // "^8.2" → "8.2"; ">=20 <23" → "20"; "lts/iron" → null
  const m = String(v || '').match(/(\d+(?:\.\d+){0,2})/);
  return m ? m[1] : null;
}

/** Componentes de runtime encontrados no projeto. */
export function inventariarRuntime(raiz, arquivos) {
  const comps = [];
  const add = (c) => comps.push(c);

  for (const rel of arquivos) {
    const base = rel.split('/').pop();
    const texto = () => lerSeExiste(raiz, rel) || '';

    if (base === '.nvmrc' || base === '.node-version') {
      const v = limparVersao(texto().trim());
      if (v) add({ tipo: 'runtime', nome: 'node', produto: 'nodejs', versao: v, origem: rel });
    } else if (base === '.python-version') {
      const v = limparVersao(texto().trim());
      if (v) add({ tipo: 'runtime', nome: 'python', produto: 'python', versao: v, origem: rel });
    } else if (base === '.ruby-version') {
      const v = limparVersao(texto().trim());
      if (v) add({ tipo: 'runtime', nome: 'ruby', produto: 'ruby', versao: v, origem: rel });
    } else if (base === '.tool-versions') {
      for (const linha of texto().split(/\r?\n/)) {
        const [nome, versao] = linha.trim().split(/\s+/);
        if (nome && versao && PRODUTO[nome] && limparVersao(versao)) {
          add({ tipo: 'runtime', nome, produto: PRODUTO[nome], versao: limparVersao(versao), origem: rel });
        }
      }
    } else if (base === 'package.json') {
      try {
        const j = JSON.parse(texto());
        const v = limparVersao(j.engines?.node);
        if (v) add({ tipo: 'runtime', nome: 'node', produto: 'nodejs', versao: v, origem: rel + ' (engines)', piso: true });
      } catch {}
    } else if (base === 'composer.json') {
      try {
        const j = JSON.parse(texto());
        const v = limparVersao(j.require?.php);
        if (v) add({ tipo: 'runtime', nome: 'php', produto: 'php', versao: v, origem: rel + ' (require.php)', piso: true });
      } catch {}
    } else if (/^Dockerfile/i.test(base) || /\.dockerfile$/i.test(base)) {
      for (const m of texto().matchAll(/^\s*FROM\s+(?:--platform=\S+\s+)?(\S+)/gim)) add(imagem(m[1], rel));
    } else if (/^(docker-)?compose.*\.ya?ml$/i.test(base)) {
      for (const m of texto().matchAll(/^\s*image:\s*["']?([^\s"'#]+)/gim)) add(imagem(m[1], rel));
    } else if (/^\.github\/workflows\/[^/]+\.ya?ml$/.test(rel)) {
      const t = texto();
      for (const m of t.matchAll(/^\s*-?\s*uses:\s*["']?([^\s"'#]+)/gm)) {
        const uses = m[1];
        if (uses.startsWith('./') || uses.startsWith('docker://')) continue;
        const [acao, ref = ''] = uses.split('@');
        add({ tipo: 'action', nome: acao, versao: ref, origem: rel, fixadaPorSha: /^[0-9a-f]{40}$/i.test(ref) });
      }
      for (const m of t.matchAll(/^\s*node-version:\s*["']?([\d.x]+)/gm)) {
        const v = limparVersao(m[1]);
        if (v) add({ tipo: 'runtime', nome: 'node', produto: 'nodejs', versao: v, origem: rel + ' (setup-node)' });
      }
      for (const m of t.matchAll(/^\s*(?:php-version|python-version):\s*["']?([\d.]+)/gm)) {
        const ehPhp = /php-version/.test(m[0]);
        add({ tipo: 'runtime', nome: ehPhp ? 'php' : 'python', produto: ehPhp ? 'php' : 'python', versao: m[1], origem: rel });
      }
    }
  }
  return comps;
}

function imagem(ref, origem) {
  if (ref.includes('$') || ref.toLowerCase() === 'scratch') return { tipo: 'imagem', nome: ref, versao: '', origem, ignorar: true };
  const semDigest = ref.split('@')[0];
  const temDigest = ref.includes('@sha256:');
  const ultimo = semDigest.split('/').pop();
  const [nomeCurto, tag = ''] = ultimo.split(':');
  const versao = limparVersao(tag);
  return {
    tipo: 'imagem',
    nome: semDigest,
    imagem: nomeCurto,
    tag: tag || (temDigest ? '(digest)' : 'latest'),
    produto: PRODUTO[nomeCurto] || null,
    versao: versao || '',
    fixadaPorDigest: temDigest,
    origem,
  };
}

/** Interpreta "Laravel 10, PHP 8.2, MySQL 8" em componentes. */
export function interpretarStack(descricao) {
  const comps = [];
  for (const parte of descricao.split(/[,;+\n]|\se\s/)) {
    const t = parte.trim();
    if (!t) continue;
    const m = t.match(/^(.+?)\s+v?(\d[\w.\-]*)$/i);
    const nome = (m ? m[1] : t).trim().toLowerCase();
    const versao = m ? m[2] : '';
    comps.push({
      tipo: 'stack',
      nome: m ? m[1].trim() : t,
      produto: PRODUTO[nome] || null,
      osv: PACOTE_OSV[nome] || null,
      versao,
      origem: 'descrição da stack',
    });
  }
  return comps;
}

// ---------- endoflife.date ----------

async function ciclos(produto) {
  return obterJSON(`https://endoflife.date/api/${encodeURIComponent(produto)}.json`, { cacheMs: 24 * 3600e3 });
}

function acharCiclo(lista, versao) {
  const v = String(versao).replace(/^v/i, '');
  const candidatos = lista.filter((c) => v === String(c.cycle) || v.startsWith(String(c.cycle) + '.'));
  // ciclo mais específico primeiro ("8.2" ganha de "8")
  candidatos.sort((a, b) => String(b.cycle).length - String(a.cycle).length);
  return candidatos[0] || null;
}

/** Verifica fim de suporte e correção mais recente. Devolve achados/avisos já com prioridade. */
export async function verificarSuporte(comp, hoje = new Date()) {
  if (!comp.produto || !comp.versao) return [];
  let lista;
  try {
    lista = await ciclos(comp.produto);
  } catch (e) {
    return [{ tipo: 'aviso', mensagem: `endoflife.date indisponível para ${comp.produto}: ${e.message}` }];
  }
  if (!Array.isArray(lista)) return [];
  const ciclo = acharCiclo(lista, comp.versao);
  const link = `https://endoflife.date/${comp.produto}`;
  if (!ciclo) {
    const possiveis = lista.filter((c) => String(c.cycle).startsWith(String(comp.versao).replace(/^v/i, '') + '.')).map((c) => c.cycle);
    const dica = possiveis.length ? `; informe o ciclo exato (${possiveis.slice(0, 4).join(', ')})` : '';
    return [{ tipo: 'aviso', mensagem: `${comp.nome} ${comp.versao}: ciclo não encontrado no endoflife.date${dica} (${link})` }];
  }
  const saida = [];
  const rotulo = comp.tipo === 'imagem' ? `imagem ${comp.nome}` : `${comp.nome} ${comp.versao}`;
  const eol = ciclo.eol;
  const fimEm = typeof eol === 'string' ? new Date(eol + 'T00:00:00Z') : null;
  const encerrado = eol === true || (fimEm && fimEm < hoje);
  // alvo de migração: o ciclo LTS suportado mais novo, se o produto tiver LTS; senão o mais novo
  const suportados = lista.filter((c) => !(c.eol === true || (typeof c.eol === 'string' && new Date(c.eol + 'T00:00:00Z') < hoje)));
  const atual = suportados.find((c) => c.lts) || suportados[0] || lista[0];
  const alvo = atual && atual.cycle !== ciclo.cycle ? `${atual.cycle} (ou ${ciclo.latest} enquanto planeja)` : ciclo.latest;

  if (encerrado) {
    saida.push({
      tipo: 'achado',
      prioridade: 'P1',
      id: `EOL-${comp.produto}-${ciclo.cycle}`,
      titulo: `${rotulo} está fora de suporte${typeof eol === 'string' ? ' desde ' + eol : ''}`,
      correcao: `migrar para um ciclo suportado: ${atual?.cycle ?? '?'}${atual?.lts ? ' LTS' : ''} (última ${atual?.latest ?? '?'})`,
      origem: comp.origem,
      link,
      fonte: 'endoflife.date',
      item: 'SEC-DEP-02',
      motivo: 'fora de suporte: novas falhas não recebem correção',
    });
  } else if (fimEm && fimEm - hoje < 90 * 864e5) {
    saida.push({
      tipo: 'achado',
      prioridade: 'P2',
      id: `EOL-${comp.produto}-${ciclo.cycle}`,
      titulo: `${rotulo} (ciclo ${ciclo.cycle}) perde suporte em ${eol}`,
      correcao: `planejar migração para ${alvo}`,
      origem: comp.origem,
      link,
      fonte: 'endoflife.date',
      item: 'SEC-DEP-06',
      motivo: 'fim de suporte em menos de 90 dias',
    });
  }

  if (!encerrado && versaoExata(comp.versao) && ciclo.latest && compararVersoes(comp.versao, ciclo.latest) < 0) {
    saida.push({
      tipo: 'achado',
      prioridade: 'P2',
      id: `PATCH-${comp.produto}-${comp.versao}`,
      titulo: `${rotulo} está atrás da última correção do ciclo (${ciclo.latest})`,
      correcao: `atualizar para ${ciclo.latest}`,
      origem: comp.origem,
      link,
      fonte: 'endoflife.date',
      item: 'SEC-DEP-02',
      motivo: 'correções de segurança costumam sair em versões de patch; confira as notas da versão',
    });
  }
  return saida;
}

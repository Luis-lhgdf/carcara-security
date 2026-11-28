// Casamento de versão com o OSV. Duas rotas, ambas determinísticas:
//  1. osv-scanner instalado → é ele quem lê os lockfiles e decide (preferido, cobre mais ecossistemas);
//  2. sem osv-scanner → leitores reserva + API pública do OSV (api.osv.dev/v1/querybatch).
// Em nenhum caso a IA decide se uma versão é vulnerável.

import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { obterJSON, emParalelo } from '../../lib/rede.mjs';
import { compararVersoes } from '../../lib/versao.mjs';
import { acharExecutavel } from '../../lib/sistema.mjs';

export function versaoOsvScanner() {
  const exe = acharExecutavel('osv-scanner');
  if (!exe) return null;
  const r = spawnSync(exe, ['--version'], { encoding: 'utf8' });
  const m = (r.stdout || '').match(/(\d+\.\d+\.\d+)/);
  return { exe, versao: m ? m[1] : 'desconhecida' };
}

/** Roda o osv-scanner (v2: `scan source`; v1: flags na raiz) e devolve [{pacote, vulns, grupos}]. */
export function rodarOsvScanner(exe, raiz) {
  const tentativas = [
    ['scan', 'source', '-r', '--format', 'json', raiz],
    ['--format', 'json', '-r', raiz],
  ];
  let ultimoErro = '';
  for (const args of tentativas) {
    const r = spawnSync(exe, args, { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
    // código 0 = sem vulnerabilidade, 1 = encontrou; outros = erro
    const inicio = (r.stdout || '').indexOf('{');
    if ((r.status === 0 || r.status === 1) && inicio !== -1) {
      try {
        return extrairDoOsvScanner(JSON.parse(r.stdout.slice(inicio)), raiz);
      } catch (e) {
        ultimoErro = 'saída JSON inválida: ' + e.message;
        continue;
      }
    }
    ultimoErro = (r.stderr || '').trim().split('\n').slice(-3).join(' ') || `código ${r.status}`;
  }
  throw new Error('osv-scanner falhou: ' + ultimoErro);
}

export function extrairDoOsvScanner(json, raiz) {
  const saida = [];
  for (const res of json.results || []) {
    const origem = res.source?.path ? path.relative(raiz, res.source.path).split(path.sep).join('/') || res.source.path : '?';
    for (const p of res.packages || []) {
      if (!p.vulnerabilities?.length) continue;
      saida.push({
        pacote: { nome: p.package.name, versao: p.package.version, ecossistema: p.package.ecosystem, origem },
        vulns: p.vulnerabilities,
        grupos: p.groups || [],
      });
    }
  }
  return saida;
}

/** Consulta a API do OSV em lotes. pacotes: [{nome, versao, ecossistema, origem}] */
export async function consultarApiOsv(pacotes, { aoProgresso } = {}) {
  const LOTE = 500;
  const idsPorPacote = new Array(pacotes.length);
  for (let i = 0; i < pacotes.length; i += LOTE) {
    const lote = pacotes.slice(i, i + LOTE);
    const resp = await obterJSON('https://api.osv.dev/v1/querybatch', {
      metodo: 'POST',
      corpo: { queries: lote.map((p) => ({ package: { name: p.nome, ecosystem: p.ecossistema }, version: p.versao })) },
      tempoLimiteMs: 60000,
    });
    (resp?.results || []).forEach((r, j) => {
      idsPorPacote[i + j] = (r.vulns || []).map((v) => v.id);
    });
    aoProgresso?.(`consultados ${Math.min(i + LOTE, pacotes.length)}/${pacotes.length} pacotes no OSV`);
  }

  const idsUnicos = [...new Set(idsPorPacote.flat().filter(Boolean))];
  aoProgresso?.(`baixando detalhes de ${idsUnicos.length} avisos`);
  const detalhes = new Map();
  await emParalelo(idsUnicos, 8, async (id) => {
    // detalhes de aviso mudam pouco; cache de 12 h
    const v = await obterJSON(`https://api.osv.dev/v1/vulns/${encodeURIComponent(id)}`, { cacheMs: 12 * 3600e3 });
    if (v) detalhes.set(id, v);
  });

  const saida = [];
  pacotes.forEach((p, i) => {
    const vulns = (idsPorPacote[i] || []).map((id) => detalhes.get(id)).filter(Boolean);
    if (vulns.length) saida.push({ pacote: p, vulns, grupos: [] });
  });
  return saida;
}

// ---------- normalização ----------

const SEVERIDADES = ['CRITICA', 'ALTA', 'MEDIA', 'BAIXA', 'DESCONHECIDA'];

function severidadeDeNota(nota) {
  const n = Number(nota);
  if (!Number.isFinite(n) || n <= 0) return 'DESCONHECIDA';
  if (n >= 9) return 'CRITICA';
  if (n >= 7) return 'ALTA';
  if (n >= 4) return 'MEDIA';
  return 'BAIXA';
}

function severidadeDoAviso(vuln, grupo) {
  const texto = String(vuln.database_specific?.severity || '').toUpperCase();
  const mapa = { CRITICAL: 'CRITICA', HIGH: 'ALTA', MODERATE: 'MEDIA', MEDIUM: 'MEDIA', LOW: 'BAIXA' };
  if (mapa[texto]) return mapa[texto];
  if (grupo?.max_severity) return severidadeDeNota(grupo.max_severity);
  return 'DESCONHECIDA';
}

/** Menor versão corrigida acima da versão em uso, a partir dos intervalos do próprio aviso. */
export function versaoCorrigida(vuln, pacote) {
  const corrigidas = [];
  for (const af of vuln.affected || []) {
    if (af.package?.name && af.package.name.toLowerCase() !== pacote.nome.toLowerCase()) continue;
    for (const r of af.ranges || []) {
      if (r.type === 'GIT') continue;
      for (const ev of r.events || []) if (ev.fixed) corrigidas.push(ev.fixed);
    }
  }
  const acima = corrigidas.filter((f) => compararVersoes(f, pacote.versao) > 0).sort(compararVersoes);
  return acima[0] || null;
}

/** Junta avisos que são o mesmo problema (GHSA + CVE + PYSEC...) e normaliza em achados. */
export function normalizar(resultados, fonte) {
  const achados = [];
  for (const { pacote, vulns, grupos } of resultados) {
    const vistos = new Set();
    for (const v of vulns) {
      const aliases = [v.id, ...(v.aliases || [])];
      if (aliases.some((a) => vistos.has(a))) continue;
      // junta todos os IDs equivalentes que vieram para este pacote
      const grupo = grupos.find((g) => (g.ids || []).includes(v.id));
      const ids = new Set(aliases);
      for (const g of grupo?.ids || []) ids.add(g);
      for (const outro of vulns) {
        const al = [outro.id, ...(outro.aliases || [])];
        if (al.some((a) => ids.has(a))) al.forEach((a) => ids.add(a));
      }
      ids.forEach((a) => vistos.add(a));

      const todos = [...ids];
      const cve = todos.find((a) => a.startsWith('CVE-'));
      const malicioso = todos.some((a) => a.startsWith('MAL-'));
      const equivalentes = vulns.filter((o) => ids.has(o.id));
      const severidades = equivalentes.map((o) => severidadeDoAviso(o, grupo));
      const severidade = SEVERIDADES.find((s) => severidades.includes(s)) || 'DESCONHECIDA';
      const corrigidas = equivalentes.map((o) => versaoCorrigida(o, pacote)).filter(Boolean).sort(compararVersoes);

      achados.push({
        id: malicioso ? todos.find((a) => a.startsWith('MAL-')) : cve || v.id,
        ids: todos.sort(),
        cves: todos.filter((a) => a.startsWith('CVE-')),
        titulo: v.summary || (v.details || '').split('\n')[0].slice(0, 140) || v.id,
        pacote: pacote.nome,
        versao: pacote.versao,
        ecossistema: pacote.ecossistema,
        origem: pacote.origem,
        severidade: malicioso ? 'CRITICA' : severidade,
        malicioso,
        corrigida: corrigidas.at(-1) || null, // a maior entre as menores corrigidas cobre todos os avisos equivalentes
        publicado: v.published || null,
        link: `https://osv.dev/vulnerability/${encodeURIComponent(v.id)}`,
        fonte,
        item: malicioso ? 'SEC-DEP-13' : 'SEC-DEP-02',
      });
    }
  }
  return achados;
}

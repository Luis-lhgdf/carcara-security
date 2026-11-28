// Priorização determinística P0/P1/P2 (formato da Etapa 6 do AGENTS.md),
// com CISA KEV (exploração ativa confirmada) e EPSS (probabilidade de exploração em 30 dias).

import { obterJSON } from './rede.mjs';

const URL_KEV = 'https://www.cisa.gov/sites/default/files/feeds/known_exploited_vulnerabilities.json';

export const LIMIAR_EPSS = 0.1;

export async function carregarKev() {
  const j = await obterJSON(URL_KEV, { cacheMs: 12 * 3600e3, tempoLimiteMs: 60000 });
  const mapa = new Map();
  for (const v of j?.vulnerabilities || []) mapa.set(v.cveID, { adicionada: v.dateAdded, ransomware: v.knownRansomwareCampaignUse });
  return mapa;
}

export async function carregarEpss(cves) {
  const mapa = new Map();
  const unicos = [...new Set(cves)];
  for (let i = 0; i < unicos.length; i += 80) {
    const lote = unicos.slice(i, i + 80);
    const j = await obterJSON(`https://api.first.org/data/v1/epss?cve=${lote.join(',')}`, { cacheMs: 12 * 3600e3 });
    for (const d of j?.data || []) mapa.set(d.cve, { epss: Number(d.epss), percentil: Number(d.percentile) });
  }
  return mapa;
}

/** Classifica um achado de CVE. Regras explícitas para que qualquer pessoa reproduza a decisão. */
export function classificar(a) {
  if (a.malicioso) return { prioridade: 'P0', motivo: 'pacote malicioso (aviso MAL- no OSV): remover e investigar' };
  if (a.kev) return { prioridade: 'P0', motivo: `explorada ativamente (CISA KEV, desde ${a.kev.adicionada})` };
  const epss = a.epss?.epss ?? 0;
  if (a.severidade === 'CRITICA' && epss >= LIMIAR_EPSS) return { prioridade: 'P0', motivo: `crítica com EPSS ${(epss * 100).toFixed(1)}%` };
  if (a.severidade === 'CRITICA' || a.severidade === 'ALTA') return { prioridade: 'P1', motivo: `severidade ${a.severidade.toLowerCase()}` };
  if (epss >= LIMIAR_EPSS) return { prioridade: 'P1', motivo: `EPSS ${(epss * 100).toFixed(1)}%` };
  return { prioridade: 'P2', motivo: `severidade ${a.severidade.toLowerCase()}` };
}

/** Enriquece achados com KEV e EPSS e aplica a classificação. Falhas de rede viram avisos, não erros. */
export async function priorizar(achados, { aoAviso } = {}) {
  const cves = achados.flatMap((a) => a.cves || []);
  let kev = new Map();
  let epss = new Map();
  if (cves.length) {
    try {
      kev = await carregarKev();
    } catch (e) {
      aoAviso?.(`CISA KEV indisponível (${e.message}); prioridade sem dado de exploração ativa`);
    }
    try {
      epss = await carregarEpss(cves);
    } catch (e) {
      aoAviso?.(`EPSS indisponível (${e.message}); prioridade só por severidade`);
    }
  }
  for (const a of achados) {
    a.kev = (a.cves || []).map((c) => kev.get(c)).find(Boolean) || null;
    const pontuacoes = (a.cves || []).map((c) => epss.get(c)).filter(Boolean);
    a.epss = pontuacoes.sort((x, y) => y.epss - x.epss)[0] || null;
    Object.assign(a, classificar(a));
  }
  return achados;
}

export const ORDEM = { P0: 0, P1: 1, P2: 2 };
export function ordenar(achados) {
  return [...achados].sort((a, b) => ORDEM[a.prioridade] - ORDEM[b.prioridade] || (b.epss?.epss ?? 0) - (a.epss?.epss ?? 0));
}

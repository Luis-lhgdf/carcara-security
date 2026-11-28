// Acesso a rede com tempo limite e cache em disco (~/.cache/carcara).
// Só envia o necessário: nomes/versões de pacotes públicos (OSV), IDs de CVE (EPSS) e nomes de produtos (endoflife.date).

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';

const AGENTE = 'carcara (+https://github.com/Luis-lhgdf/carcara-security)';

export function pastaCache() {
  const base = process.env.CARCARA_CACHE || path.join(os.homedir(), '.cache', 'carcara');
  fs.mkdirSync(base, { recursive: true });
  return base;
}

function lerCache(chave, validadeMs) {
  if (!validadeMs) return undefined;
  const arq = path.join(pastaCache(), crypto.createHash('sha256').update(chave).digest('hex').slice(0, 32) + '.json');
  try {
    const st = fs.statSync(arq);
    if (Date.now() - st.mtimeMs > validadeMs) return undefined;
    return JSON.parse(fs.readFileSync(arq, 'utf8'));
  } catch {
    return undefined;
  }
}

function gravarCache(chave, valor) {
  const arq = path.join(pastaCache(), crypto.createHash('sha256').update(chave).digest('hex').slice(0, 32) + '.json');
  try {
    fs.writeFileSync(arq, JSON.stringify(valor));
  } catch {
    // cache é otimização; falha não interrompe
  }
}

/**
 * Busca JSON. Devolve undefined em 404. Lança erro em outras falhas.
 * @param {string} url
 * @param {{metodo?: string, corpo?: any, tempoLimiteMs?: number, cacheMs?: number}} [op]
 */
export async function obterJSON(url, { metodo = 'GET', corpo, tempoLimiteMs = 20000, cacheMs = 0 } = {}) {
  const chave = metodo + ' ' + url + (corpo ? ' ' + JSON.stringify(corpo) : '');
  const emCache = lerCache(chave, cacheMs);
  if (emCache !== undefined) return emCache;

  let ultimoErro;
  for (let tentativa = 0; tentativa < 3; tentativa++) {
    try {
      const resp = await fetch(url, {
        method: metodo,
        headers: { 'user-agent': AGENTE, accept: 'application/json', ...(corpo ? { 'content-type': 'application/json' } : {}) },
        body: corpo ? JSON.stringify(corpo) : undefined,
        signal: AbortSignal.timeout(tempoLimiteMs),
      });
      if (resp.status === 404) return undefined;
      if (resp.status === 429 || resp.status >= 500) throw new Error(`HTTP ${resp.status} em ${new URL(url).host}`);
      if (!resp.ok) throw Object.assign(new Error(`HTTP ${resp.status} em ${new URL(url).host}`), { definitivo: true });
      const json = await resp.json();
      if (cacheMs) gravarCache(chave, json);
      return json;
    } catch (e) {
      ultimoErro = e;
      if (e.definitivo) break;
      await new Promise((r) => setTimeout(r, 500 * 2 ** tentativa));
    }
  }
  throw ultimoErro;
}

/** Executa tarefas assíncronas com no máximo `limite` em paralelo. */
export async function emParalelo(itens, limite, fn) {
  const resultados = new Array(itens.length);
  let proximo = 0;
  async function trabalhador() {
    while (proximo < itens.length) {
      const i = proximo++;
      resultados[i] = await fn(itens[i], i);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limite, itens.length) }, trabalhador));
  return resultados;
}

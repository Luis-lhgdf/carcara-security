// Aviso de versão nova: compara a versão em uso com a última release publicada no GitHub.
// Uma consulta a api.github.com no máximo a cada 24 h (cache em disco), com tempo limite curto:
// se a rede falhar, não há aviso e nada mais muda. Desliga com CARCARA_SEM_AVISO_DE_VERSAO=1.

import { obterJSON } from './rede.mjs';
import { compararVersoes } from './versao.mjs';
import { lerPreferencias } from './preferencias.mjs';

export const URL_RELEASES = 'https://github.com/Luis-lhgdf/carcara-security/releases/latest';
const URL_API = 'https://api.github.com/repos/Luis-lhgdf/carcara-security/releases/latest';

/** Dada a tag da última release, devolve { versao, link } se ela for mais nova que `atual`. */
export function versaoMaisNova(tag, atual, link = URL_RELEASES) {
  const ultima = String(tag || '').replace(/^v/, '');
  if (!/^\d+\.\d+/.test(ultima)) return null;
  return compararVersoes(ultima, atual) > 0 ? { versao: ultima, link } : null;
}

/** Consulta o GitHub; devolve { versao, link } quando há release mais nova. Nunca lança. */
export async function verificarVersaoNova(atual, { tempoLimiteMs = 2500 } = {}) {
  if (process.env.CARCARA_SEM_AVISO_DE_VERSAO) return null;
  if (lerPreferencias().avisoDeVersao === false) return null; // desligado em Configurações
  try {
    const j = await obterJSON(URL_API, { cacheMs: 24 * 3600e3, tempoLimiteMs });
    return versaoMaisNova(j?.tag_name, atual, j?.html_url || URL_RELEASES);
  } catch {
    return null;
  }
}

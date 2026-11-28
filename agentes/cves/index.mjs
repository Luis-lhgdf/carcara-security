// Agente de CVEs: inventário → casamento de versão (osv-scanner ou API do OSV) → prioridade → eventos.
// Funciona sem IA. A IA, quando existe, só explica o resultado depois.

import { listarArquivos, encontrarLockfiles, lerPacotes } from './lockfiles.mjs';
import { versaoOsvScanner, rodarOsvScanner, consultarApiOsv, normalizar } from './osv.mjs';
import { inventariarRuntime, interpretarStack, verificarSuporte, FRAMEWORKS } from './runtime.mjs';
import { priorizar, ordenar } from '../../lib/prioridade.mjs';
import { versaoExata } from '../../lib/versao.mjs';
import { emParalelo } from '../../lib/rede.mjs';

/**
 * @param {{raiz?: string, stack?: string, registro: {emitir: Function}, usarOsvScanner?: boolean}} op
 */
export async function executarCves({ raiz, stack, registro, usarOsvScanner = true }) {
  const emitir = registro.emitir;
  const avisos = [];
  const avisar = (agente, mensagem) => {
    avisos.push(mensagem);
    emitir(agente, 'aviso', { mensagem });
  };

  // ---------- inventário ----------
  emitir('inventario', 'inicio', { mensagem: raiz ? `lendo ${raiz}` : 'interpretando a descrição da stack' });
  const arquivos = raiz ? listarArquivos(raiz) : [];
  const locks = raiz ? encontrarLockfiles(raiz, arquivos) : [];
  const runtime = raiz ? inventariarRuntime(raiz, arquivos) : [];
  const daStack = stack ? interpretarStack(stack) : [];

  const pacotesReserva = [];
  for (const lock of locks) {
    try {
      const p = lerPacotes(raiz, lock);
      if (p) pacotesReserva.push(...p);
    } catch (e) {
      avisar('inventario', `não consegui ler ${lock.caminho}: ${e.message}`);
    }
  }
  // frameworks com ciclo de suporte (Laravel, Django, React...) a partir do lockfile
  const frameworks = [];
  for (const p of pacotesReserva) {
    const produto = FRAMEWORKS[p.nome];
    if (produto && !p.dev) frameworks.push({ tipo: 'framework', nome: p.nome, produto, versao: p.versao, origem: p.origem });
  }

  emitir('inventario', 'progresso', {
    mensagem: `${locks.length} lockfile(s), ${pacotesReserva.length} pacote(s) lidos, ${runtime.length + daStack.length} componente(s) de runtime/stack`,
  });
  for (const c of daStack) {
    if (!c.produto && !c.osv) avisar('inventario', `"${c.nome}" não reconhecido na descrição da stack; a camada de IA pode inventariar`);
    else if (c.osv && !versaoExata(c.versao)) avisar('inventario', `${c.nome} ${c.versao || '(sem versão)'}: informe a versão exata (ex.: 10.48.2) para checar CVEs; por enquanto só checo o suporte`);
  }
  emitir('inventario', 'fim', { mensagem: 'inventário pronto' });

  // ---------- CVEs ----------
  emitir('cves', 'inicio', { mensagem: 'casando versões com o OSV' });
  let resultados = [];
  let fonte = 'osv-api';
  const osv = usarOsvScanner && raiz ? versaoOsvScanner() : null;
  if (osv) {
    emitir('cves', 'progresso', { mensagem: `osv-scanner ${osv.versao} encontrado` });
    try {
      resultados = rodarOsvScanner(osv.exe, raiz);
      fonte = 'osv-scanner';
    } catch (e) {
      avisar('cves', `${e.message}; usando a API do OSV`);
    }
  } else if (raiz) {
    avisar('cves', 'osv-scanner não instalado: usando leitores próprios + API do OSV (cobertura menor). Instale: https://google.github.io/osv-scanner/installation/');
    for (const l of locks.filter((l) => !l.ler)) avisar('cves', `${l.caminho} (${l.ecossistema}) só é coberto com osv-scanner instalado`);
  }

  const consultaApi = [];
  if (fonte !== 'osv-scanner') consultaApi.push(...pacotesReserva);
  for (const c of daStack) {
    if (c.osv && versaoExata(c.versao)) consultaApi.push({ nome: c.osv.nome, versao: c.versao.replace(/^v/i, ''), ecossistema: c.osv.ecossistema, origem: 'descrição da stack' });
  }
  if (consultaApi.length) {
    try {
      const r = await consultarApiOsv(consultaApi, { aoProgresso: (m) => emitir('cves', 'progresso', { mensagem: m }) });
      resultados = resultados.concat(r.map((x) => ({ ...x, fonteApi: true })));
    } catch (e) {
      avisar('cves', `API do OSV indisponível: ${e.message}`);
    }
  }

  const achadosCve = [
    ...normalizar(resultados.filter((r) => !r.fonteApi), 'osv-scanner'),
    ...normalizar(resultados.filter((r) => r.fonteApi), 'osv-api'),
  ];
  emitir('cves', 'progresso', { mensagem: `${achadosCve.length} vulnerabilidade(s) casada(s); consultando CISA KEV e EPSS` });
  await priorizar(achadosCve, { aoAviso: (m) => avisar('cves', m) });

  // ---------- suporte (endoflife.date) e higiene de runtime ----------
  const componentes = [...runtime, ...frameworks, ...daStack].filter((c) => !c.ignorar);
  const comSuporte = componentes.filter((c) => c.produto && c.versao);
  const vistos = new Set();
  const unicos = comSuporte.filter((c) => {
    const k = `${c.produto}@${c.versao}`;
    if (vistos.has(k)) return false;
    vistos.add(k);
    return true;
  });
  emitir('cves', 'progresso', { mensagem: `verificando fim de suporte de ${unicos.length} componente(s)` });
  const porId = new Map();
  const listas = await emParalelo(unicos, 4, (c) => verificarSuporte(c));
  for (const lista of listas) {
    for (const r of lista) {
      if (r.tipo === 'aviso') avisar('cves', r.mensagem);
      else if (porId.has(r.id)) porId.get(r.id).origem += `, ${r.origem}`; // mesmo ciclo em vários arquivos
      else porId.set(r.id, r);
    }
  }
  const achadosSuporte = [...porId.values()];

  for (const c of runtime) {
    if (c.tipo === 'imagem' && !c.ignorar && c.tag === 'latest' && !c.fixadaPorDigest) {
      avisar('cves', `imagem ${c.nome} sem versão fixa (latest) em ${c.origem}: o build muda sem aviso`);
    }
  }
  const actionsPorTag = runtime.filter((c) => c.tipo === 'action' && !c.fixadaPorSha);
  if (actionsPorTag.length) {
    const nomes = [...new Set(actionsPorTag.map((a) => `${a.nome}@${a.versao || '?'}`))];
    avisar('cves', `${nomes.length} Action(s) fixada(s) por tag em vez de SHA (${nomes.slice(0, 5).join(', ')}${nomes.length > 5 ? '…' : ''}); tag pode ser movida por quem controla o repositório da Action`);
  }

  const achados = ordenar([...achadosCve, ...achadosSuporte]);
  for (const a of achados) {
    emitir('cves', 'achado', {
      prioridade: a.prioridade,
      titulo: a.pacote ? `${a.pacote} ${a.versao}: ${a.titulo}` : a.titulo,
      id: a.id,
      correcao: a.corrigida ? `atualizar para ${a.corrigida}` : a.correcao || 'sem versão corrigida publicada: avaliar mitigação ou troca',
      fonte: a.fonte,
      origem: a.origem,
      motivo: a.motivo,
    });
  }
  const contagem = { P0: 0, P1: 0, P2: 0 };
  for (const a of achados) contagem[a.prioridade]++;
  emitir('cves', 'fim', { mensagem: `${achados.length} achado(s): ${contagem.P0} P0, ${contagem.P1} P1, ${contagem.P2} P2`, contagem });

  return {
    fonte,
    osvScanner: osv?.versao || null,
    inventario: {
      lockfiles: locks.map((l) => ({ caminho: l.caminho, ecossistema: l.ecossistema, leitorProprio: !!l.ler })),
      pacotes: pacotesReserva.length,
      componentes,
    },
    achados,
    avisos,
    contagem,
  };
}

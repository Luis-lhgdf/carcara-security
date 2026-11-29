// Agente de CVEs: inventário → casamento de versão (osv-scanner ou API do OSV) → prioridade → eventos.
// Funciona sem IA. A IA, quando existe, só explica o resultado depois.

import { listarArquivos, encontrarLockfiles, lerPacotes } from './lockfiles.mjs';
import { versaoOsvScanner, rodarOsvScanner, consultarApiOsv, normalizar } from './osv.mjs';
import { inventariarRuntime, interpretarStack, verificarSuporte, FRAMEWORKS } from './runtime.mjs';
import { priorizar, ordenar } from '../../lib/prioridade.mjs';
import { versaoExata } from '../../lib/versao.mjs';
import { emParalelo } from '../../lib/rede.mjs';
import { detectar, cobertura } from '../../lib/ferramentas.mjs';
import { rodarTrivy } from './trivy.mjs';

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
      if (p?.semVersaoExata?.length) {
        const lista = p.semVersaoExata.slice(0, 4).join(', ') + (p.semVersaoExata.length > 4 ? '…' : '');
        avisar('inventario', `${lock.caminho}: ${p.semVersaoExata.length} dependência(s) sem versão exata (${lista}); sem a versão instalada não dá para checar falhas: gere um lockfile ou fixe a versão`);
      }
    } catch (e) {
      avisar('inventario', `não consegui ler ${lock.caminho}: ${e.message}`);
    }
  }
  if (raiz) for (const m of codigoSemManifesto(arquivos, locks)) avisar('inventario', m);
  // frameworks com ciclo de suporte (Laravel, Django, React...) a partir do lockfile
  const frameworks = [];
  for (const p of pacotesReserva) {
    const produto = FRAMEWORKS[p.nome];
    if (produto && !p.dev) frameworks.push({ tipo: 'framework', nome: p.nome, produto, versao: p.versao, origem: p.origem });
  }

  emitir('inventario', 'progresso', {
    mensagem: `${locks.length} lockfile(s), ${pacotesReserva.length} pacote(s) lidos, ${runtime.length + daStack.length} componente(s) de runtime/stack`,
  });
  // bibliotecas que não estão na lista de produtos conhecidos: vão ao OSV pelo nome, nos ecossistemas prováveis
  const adivinhados = [];
  for (const c of daStack) {
    if (c.produto || c.osv) {
      if (c.osv && !versaoExata(c.versao)) avisar('inventario', `${c.nome} ${c.versao || '(sem versão)'}: informe a versão exata (ex.: 10.48.2) para checar CVEs; por enquanto só checo o suporte`);
      continue;
    }
    if (!versaoExata(c.versao)) {
      avisar('inventario', `"${c.nome}" sem versão exata na descrição da stack: escreva, por exemplo, "${c.nome} 1.2.3"`);
      continue;
    }
    for (const eco of ecossistemasProvaveis(c.nome)) adivinhados.push({ ...eco, versao: c.versao.replace(/^v/i, ''), pedido: c.nome });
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
    avisar('cves', 'osv-scanner não instalado: usando os leitores próprios + API do OSV. Com ele, a cobertura de formatos aumenta: https://google.github.io/osv-scanner/installation/');
    for (const l of locks.filter((l) => !l.ler)) avisar('cves', `${l.caminho} (${l.ecossistema}) só é coberto com osv-scanner instalado`);
  }
  const semPacotes = Boolean(raiz) && fonte !== 'osv-scanner' && pacotesReserva.length === 0;
  if (semPacotes) {
    avisar('inventario', 'nenhuma biblioteca foi lida neste projeto: o resultado não cobre dependências. Se o projeto usa bibliotecas, liste-as com versão (requirements.txt, package-lock.json…) ou use --stack "pacote 1.2.3"');
  }

  const consultaApi = [];
  if (fonte !== 'osv-scanner') consultaApi.push(...pacotesReserva);
  for (const c of daStack) {
    if (c.osv && versaoExata(c.versao)) consultaApi.push({ nome: c.osv.nome, versao: c.versao.replace(/^v/i, ''), ecossistema: c.osv.ecossistema, origem: 'descrição da stack' });
  }
  for (const a of adivinhados) consultaApi.push({ nome: a.nome, versao: a.versao, ecossistema: a.ecossistema, origem: `descrição da stack (${a.ecossistema})` });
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
  // nome adivinhado: diz em qual ecossistema achou falhas, ou que não achou em nenhum
  const pedidos = [...new Set(adivinhados.map((a) => a.pedido))];
  for (const pedido of pedidos) {
    const ecos = [...new Set(achadosCve.filter((x) => String(x.origem).startsWith('descrição da stack (') && adivinhados.some((a) => a.pedido === pedido && a.nome === x.pacote && a.ecossistema === x.ecossistema)).map((x) => x.ecossistema))];
    const tentados = [...new Set(adivinhados.filter((a) => a.pedido === pedido).map((a) => a.ecossistema))];
    if (ecos.length > 1) avisar('inventario', `"${pedido}" existe em mais de um ecossistema (${ecos.join(', ')}); para checar só um, escreva por exemplo "${ecos[0].toLowerCase()}:${pedido} versão"`);
    else if (!ecos.length) emitir('inventario', 'progresso', { mensagem: `"${pedido}": nenhuma falha conhecida em ${tentados.join(', ')}` });
  }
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

  // ---------- Trivy (opcional): Dockerfile e docker-compose ----------
  const usadas = {};
  if (osv && fonte === 'osv-scanner') usadas['osv-scanner'] = osv.versao;
  const contexto = { arquivos: arquivos.map((a) => a.split('\\').join('/')), lockfiles: locks.length };
  let achadosTrivy = [];
  const trivy = raiz && cobertura('bibliotecas', contexto).some((c) => c.id === 'trivy') ? detectar('trivy') : null;
  if (trivy) {
    emitir('cves', 'progresso', { mensagem: `Trivy ${trivy.versao}: conferindo Dockerfile e docker-compose` });
    try {
      achadosTrivy = rodarTrivy(trivy.exe, raiz);
      usadas.trivy = trivy.versao;
      emitir('cves', 'progresso', { mensagem: `Trivy: ${achadosTrivy.length} problema(s) de configuração` });
    } catch (e) {
      avisar('cves', `Trivy falhou: ${e.message}`);
    }
  }
  const quadro = raiz ? cobertura('bibliotecas', contexto, usadas) : [];

  const achados = ordenar([...achadosCve, ...achadosSuporte, ...achadosTrivy]);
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
    cobertura: quadro,
    inventario: {
      lockfiles: locks.map((l) => ({ caminho: l.caminho, ecossistema: l.ecossistema, leitorProprio: !!l.ler })),
      pacotes: pacotesReserva.length,
      semPacotes,
      componentes,
    },
    achados,
    avisos,
    contagem,
  };
}

// ---------- ajudantes do inventário ----------

const PREFIXOS = { pypi: 'PyPI', npm: 'npm', packagist: 'Packagist', composer: 'Packagist', rubygems: 'RubyGems', gem: 'RubyGems', cargo: 'crates.io', crates: 'crates.io', go: 'Go', maven: 'Maven', nuget: 'NuGet' };

/**
 * Ecossistemas onde procurar uma biblioteca citada só pelo nome no --stack.
 * "pypi:Pillow" força o ecossistema; "grupo:artefato" é Maven; "vendor/pacote" é Packagist;
 * "dominio.com/caminho" é Go; o resto tenta PyPI, npm, RubyGems e crates.io.
 */
export function ecossistemasProvaveis(nomeBruto) {
  const nome = String(nomeBruto).trim();
  const prefixo = nome.match(/^([a-z]+):(.+)$/i);
  if (prefixo && PREFIXOS[prefixo[1].toLowerCase()]) return [{ nome: prefixo[2].trim(), ecossistema: PREFIXOS[prefixo[1].toLowerCase()] }];
  if (/^[\w.\-]+:[\w.\-]+$/.test(nome)) return [{ nome, ecossistema: 'Maven' }];
  if (/^[a-z0-9][\w.\-]*\.[a-z]{2,}\/\S+$/i.test(nome)) return [{ nome, ecossistema: 'Go' }];
  if (/^@[\w.\-]+\/[\w.\-]+$/.test(nome)) return [{ nome, ecossistema: 'npm' }];
  if (/^[\w.\-]+\/[\w.\-]+$/.test(nome)) return [{ nome: nome.toLowerCase(), ecossistema: 'Packagist' }];
  return ['PyPI', 'npm', 'RubyGems', 'crates.io'].map((ecossistema) => ({ nome: ecossistema === 'PyPI' ? nome.toLowerCase() : nome, ecossistema }));
}

const LINGUAGENS = [
  { ext: /\.py$/i, eco: 'PyPI', exemplo: 'requirements.txt ou pyproject.toml', nome: 'Python' },
  { ext: /\.rb$/i, eco: 'RubyGems', exemplo: 'Gemfile.lock', nome: 'Ruby' },
  { ext: /\.go$/i, eco: 'Go', exemplo: 'go.mod e go.sum', nome: 'Go' },
];

/** Avisos para código cujas bibliotecas não aparecem em nenhum arquivo que o Carcará lê. */
export function codigoSemManifesto(arquivos, locks) {
  const msgs = [];
  const base = (a) => a.split('/').pop();
  const pasta = (a) => a.split('/').slice(0, -1).join('/');
  // um arquivo está coberto quando a pasta dele, ou uma pasta acima, tem arquivo de dependências do ecossistema
  const coberto = (arquivo, eco) => {
    const pastas = locks.filter((l) => l.ecossistema === eco).map((l) => pasta(l.caminho));
    const p = pasta(arquivo);
    return pastas.some((d) => d === '' || p === d || p.startsWith(d + '/'));
  };
  for (const l of LINGUAGENS) {
    const soltos = arquivos.filter((a) => l.ext.test(a) && !coberto(a, l.eco));
    if (!soltos.length) continue;
    const pastas = [...new Set(soltos.map((a) => pasta(a) || '.'))];
    msgs.push(`${soltos.length} arquivo(s) ${l.nome} sem arquivo de dependências (${l.exemplo}) em ${pastas.slice(0, 3).join(', ')}${pastas.length > 3 ? '…' : ''}: as bibliotecas que eles usam não são verificadas`);
  }
  const locksPorPasta = new Set(locks.map((l) => `${pasta(l.caminho)}|${l.ecossistema}`));
  for (const a of arquivos) {
    if (base(a) === 'package.json' && !a.includes('node_modules/') && !locksPorPasta.has(`${pasta(a)}|npm`)) msgs.push(`${a} sem lockfile (package-lock.json, yarn.lock ou pnpm-lock.yaml): rode a instalação para gerar e o Carcará ver as versões`);
    if (base(a) === 'composer.json' && !locksPorPasta.has(`${pasta(a)}|Packagist`)) msgs.push(`${a} sem composer.lock: rode composer install para gerar`);
    if (base(a) === 'Gemfile' && !locksPorPasta.has(`${pasta(a)}|RubyGems`)) msgs.push(`${a} sem Gemfile.lock: rode bundle install para gerar`);
  }
  return msgs;
}


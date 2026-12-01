#!/usr/bin/env node
// Carcará — ferramenta agêntica de segurança.
// Uso: npx carcara-security [comando] [pasta] [opções]

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { criarRegistro } from '../lib/eventos.mjs';
import { detectarIa } from '../lib/ia.mjs';
import { acharExecutavel } from '../lib/sistema.mjs';
import { spawnSync } from 'node:child_process';
import { montarRelatorio, gravarRelatorio } from '../lib/relatorio.mjs';
import { executarCves } from '../agentes/cves/index.mjs';
import { listarArquivos, encontrarLockfiles } from '../agentes/cves/lockfiles.mjs';
import { abrirMonitor } from './monitor.mjs';
import { cor, corPrioridade, mascote, lado, cortar } from './tela.mjs';
import { verificarVersaoNova } from '../lib/atualizacao.mjs';
import { abrirTelaAnalise, abrirTelaAuditoria } from './tela-analise.mjs';
import { validarAlvo, podeRodar, executarPentest } from '../agentes/pentest/index.mjs';
import { montarRelatorioPentest, gravarRelatorioPentest } from '../agentes/pentest/relatorio.mjs';
import { FERRAMENTAS, ferramenta, detectar, receitaDeInstalacao, comoInstalar } from '../lib/ferramentas.mjs';
import { arquivoEventos, pastaCarcara, TIPOS } from '../lib/eventos.mjs';
import { abrirTelaVarreduras } from './tela-varreduras.mjs';
import { abrirTelaConfig } from './tela-config.mjs';
import { rodarVarreduras } from '../lib/varreduras.mjs';
import { motivoSemTela, gravarPreferencia } from '../lib/preferencias.mjs';

const RAIZ_PACOTE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const VERSAO = JSON.parse(fs.readFileSync(path.join(RAIZ_PACOTE, 'package.json'), 'utf8')).version;

const AJUDA = `
${cor.laranja(cor.negrito('carcara-security'))} ${VERSAO} — segurança do seu projeto

${cor.negrito('Uso')}
  npx carcara-security                     menu (cada opção abre uma tela no navegador)
  npx carcara-security auditoria [pasta]   completo: bibliotecas, código, checklist e pentest, com a sua IA
  npx carcara-security cves [pasta]        bibliotecas: falhas conhecidas nas versões (sem IA)
  npx carcara-security pentest <url>       pentest: o site no ar visto de fora, só leitura por padrão
  npx carcara-security agendar             agendar verificações: projetos, o que verificar, frequência e horário
  npx carcara-security configuracoes       configurações: tela, aviso de versão e ferramentas

${cor.negrito('Outros comandos')}
  npx carcara-security cves --stack "Laravel 10.48.2, PHP 8.2, MySQL 8"
  npx carcara-security ferramentas         o que está instalado (osv-scanner, Trivy, Nuclei…) e como instalar
  npx carcara-security tela desligar       não abre mais a tela no navegador (tela ligar volta)
  npx carcara-security agente              instruções completas para o seu agente de IA
  npx carcara-security acompanhar [pasta]  tela da auditoria completa (a IA escreve com o comando evento)
  npx carcara-security evento [pasta] --tipo achado --prioridade P1 --titulo "…" --correcao "…"
  Instalado (npm install -g carcara-security), é só "carcara-security" no lugar de "npx carcara-security".

${cor.negrito('Opções de pentest')}
  --sou-responsavel                 o site é seu (ou há autorização por escrito); obrigatório pelo agente
  --ambiente producao|staging|local produção só aceita o modo passivo
  --ativo --autorizo <host>         teste ativo, só staging/local, com autorização explícita
  --sem-nuclei                      não usa o Nuclei mesmo instalado

${cor.negrito('Opções de cves')}
  --stack "<descrição>"             analisa uma stack descrita, sem pasta
  --sem-tela                        não abre a tela no navegador desta vez (ela abre por padrão)
  --json                            imprime o resultado em JSON (para a skill e CI)
  --falhar-em P0|P1|P2              sai com código 2 se houver achado nessa prioridade ou mais grave
  --sem-osv-scanner                 ignora o osv-scanner instalado e usa a API do OSV

Eventos: <pasta>/.carcara/eventos.jsonl · Relatórios: <pasta>/.carcara/relatorios/ (fora do Git)
`;

function analisarArgs(argv) {
  const op = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--json') op.json = true;
    else if (a === '--tela') op.tela = true;
    else if (a === '--sem-tela') op.semTela = true;
    else if (a === '--ativo') op.ativo = true;
    else if (a === '--sou-responsavel') op.souResponsavel = true;
    else if (a === '--sem-nuclei') op.semNuclei = true;
    else if (a === '--ambiente') op.ambiente = String(argv[++i] || '').toLowerCase().replace('produção', 'producao');
    else if (a === '--autorizo') op.autorizo = argv[++i];
    else if (a === '--pasta') op.pasta = argv[++i];
    else if (a === '--instalar') op.instalar = String(argv[++i] || '').toLowerCase();
    else if (a === '--rodar') op.rodar = true;
    else if (a === '--sem-osv-scanner') op.semOsvScanner = true;
    else if (a === '--stack') op.stack = argv[++i];
    else if (a.startsWith('--stack=')) op.stack = a.slice(8);
    else if (a === '--falhar-em') op.falharEm = String(argv[++i] || '').toUpperCase();
    else if (a.startsWith('--falhar-em=')) op.falharEm = a.slice(12).toUpperCase();
    else if (a === '-h' || a === '--ajuda' || a === '--help') op.ajuda = true;
    else if (a === '-v' || a === '--versao' || a === '--version') op.versao = true;
    else if (a.startsWith('-')) throw new Error(`opção desconhecida: ${a}`);
    else op._.push(a);
  }
  if (op.falharEm && !['P0', 'P1', 'P2'].includes(op.falharEm)) throw new Error('--falhar-em aceita P0, P1 ou P2');
  return op;
}

function resolverPasta(p) {
  const raiz = path.resolve(p || '.');
  if (!fs.existsSync(raiz) || !fs.statSync(raiz).isDirectory()) throw new Error(`pasta não encontrada: ${raiz}`);
  return raiz;
}

/** Linhas do aviso de versão nova (vazio quando não há). */
function avisoDeVersao(nova) {
  if (!nova) return '';
  return (
    [
      `  ${cor.laranja('↑')} ${cor.negrito(`Carcará ${nova.versao} disponível`)} ${cor.cinza(`(você usa ${VERSAO})`)}`,
      cor.cinza(`    O que mudou e como atualizar: ${nova.link}`),
    ].join('\n') + '\n\n'
  );
}

async function comandoCves(op, { silencioso = false } = {}) {
  const pasta = op._[1];
  // só com --stack e sem pasta: eventos e relatório vão para a pasta atual
  const raizSaida = resolverPasta(pasta);
  const raizAnalise = op.stack && !pasta ? null : raizSaida;
  const humano = !op.json && !silencioso;
  // consulta em paralelo com a análise: não atrasa nada
  const versaoNova = silencioso ? Promise.resolve(null) : verificarVersaoNova(VERSAO);

  const nomeProjeto = op.stack && !pasta ? 'stack descrita' : path.basename(raizSaida);
  // a tela abre por padrão; --sem-tela, `tela desligar`, CI e máquina sem interface gráfica não abrem
  const usarTela = !silencioso && !op.semTela && (op.tela || !motivoSemTela());
  const tela = usarTela ? await abrirTelaAnalise({ projeto: nomeProjeto }) : null;
  if (tela) {
    process.stderr.write(cor.cinza(`\n  Tela da análise: ${tela.url}\n  Para não abrir mais: npx carcara-security tela desligar\n`));
    await tela.esperarConexao();
  }

  const registro = criarRegistro(raizSaida, {
    aoEmitir: (ev) => {
      tela?.evento(ev);
      if (!humano) return;
      if (ev.tipo === 'progresso' || ev.tipo === 'inicio') process.stderr.write(cor.cinza(`  · ${ev.agente}: ${ev.mensagem}\n`));
      else if (ev.tipo === 'aviso') process.stderr.write(cor.amarelo(`  ! ${ev.mensagem}\n`));
    },
  });

  if (humano) process.stderr.write(cor.laranja(cor.negrito('\n Carcará · CVEs das libs\n\n')));
  const ia = detectarIa();
  const resultado = await executarCves({ raiz: raizAnalise, stack: op.stack, registro, usarOsvScanner: !op.semOsvScanner });

  registro.emitir('relatorio', 'inicio', { mensagem: 'montando relatório' });
  const projeto = nomeProjeto;
  const md = montarRelatorio({ projeto, resultado, ia, versao: VERSAO });
  const arq = gravarRelatorio(raizSaida, md);
  registro.emitir('relatorio', 'fim', { mensagem: 'relatório pronto', relatorio: arq });

  if (op.json) {
    const atualizacao = await versaoNova;
    process.stdout.write(JSON.stringify({ versao: VERSAO, atualizacao, relatorio: arq, ia: ia?.tipo || null, ...resultado }, null, 2) + '\n');
  } else if (humano) {
    const { contagem, achados } = resultado;
    process.stdout.write('\n');
    process.stdout.write(`  ${cor.vermelho('P0 ' + contagem.P0)}  ${cor.laranja('P1 ' + contagem.P1)}  ${cor.amarelo('P2 ' + contagem.P2)}\n\n`);
    const largura = (process.stdout.columns || 100) - 6;
    for (const a of achados.slice(0, 15)) {
      const titulo = a.pacote ? `${a.pacote} ${a.versao}` : a.titulo;
      const corr = a.corrigida ? `→ ${a.corrigida}` : a.correcao ? `→ ${a.correcao}` : '';
      process.stdout.write(`  ${corPrioridade[a.prioridade](a.prioridade)} ${cortar(`${a.id}  ${titulo}  ${cor.verde(corr)}`, largura + 20)}\n`);
    }
    if (achados.length > 15) process.stdout.write(cor.cinza(`  … e mais ${achados.length - 15}\n`));
    if (resultado.inventario?.semPacotes) {
      process.stdout.write(cor.amarelo('  Atenção: nenhuma biblioteca foi lida neste projeto. Os números acima não cobrem as dependências.\n'));
      process.stdout.write(cor.cinza('  Liste as bibliotecas com versão (requirements.txt, package-lock.json…) ou use --stack "pacote 1.2.3".\n'));
    } else if (!achados.length) process.stdout.write(cor.verde('  Nenhuma vulnerabilidade conhecida nas versões encontradas.\n'));
    process.stdout.write(`\n  Relatório: ${arq}\n\n`);
    escreverCobertura(resultado.cobertura);
    if (!ia) process.stdout.write(cor.cinza('  Sem IA detectada: relatório sem camada explicativa.\n'));
    process.stdout.write('\n' + avisoDeVersao(await versaoNova));
  }

  if (op.falharEm) {
    const ordem = { P0: 0, P1: 1, P2: 2 };
    if (resultado.achados.some((a) => ordem[a.prioridade] <= ordem[op.falharEm])) process.exitCode = 2;
  }
  if (tela) {
    tela.concluir({
      projeto,
      contagem: resultado.contagem,
      semPacotes: !!resultado.inventario?.semPacotes,
      relatorio: arq,
      relatorioTexto: md,
      cobertura: resultado.cobertura,
      atualizacao: await versaoNova,
      achados: resultado.achados.slice(0, 12).map((a) => ({
        prioridade: a.prioridade,
        componente: a.pacote ? `${a.pacote} ${a.versao}` : a.titulo.split(' está ')[0],
        titulo: a.pacote ? a.titulo : a.motivo || a.titulo,
        correcao: a.corrigida || (a.correcao || '').replace(/^migrar para um ciclo suportado: /, 'migrar para '),
      })),
    });
    if (humano) process.stderr.write(cor.cinza('  A tela fica aberta até você ver o resultado.\n'));
    await tela.aguardar();
  }
  return resultado;
}

function resumoProjeto(raiz) {
  const arquivos = listarArquivos(raiz, 3);
  const ecos = [...new Set(encontrarLockfiles(raiz, arquivos).map((l) => l.ecossistema))];
  const extras = [];
  if (arquivos.some((a) => /(^|\/)Dockerfile/i.test(a))) extras.push('Docker');
  if (arquivos.some((a) => a.startsWith('.github/workflows/'))) extras.push('GitHub Actions');
  return [...ecos, ...extras].join(', ') || 'nenhum manifesto reconhecido';
}

/**
 * Espera uma tela do navegador (configurações, agendar) até ela fechar sozinha ou a pessoa apertar
 * q, Esc ou Ctrl+C no terminal. `fechar` fecha a(s) tela(s). Vindo do menu, volta para ele.
 */
async function esperarTelaOuTecla(aguardar, fechar, { doMenu = false } = {}) {
  process.stdout.write(cor.cinza(`  [q] ${doMenu ? 'voltar ao menu' : 'fechar'}  ·  a tela fecha sozinha depois de 15 min parada\n\n`));
  const stdin = process.stdin;
  let ouvir = null;
  if (stdin.isTTY) {
    ouvir = (b) => {
      const k = b.toString().toLowerCase();
      if (k === 'q' || k === '\u001b' || k === '\u0003') fechar();
    };
    stdin.setRawMode(true);
    stdin.resume();
    stdin.on('data', ouvir);
  }
  try {
    await aguardar();
  } finally {
    if (ouvir) {
      stdin.off('data', ouvir);
      stdin.setRawMode(false);
      stdin.pause();
    }
  }
}

function lerTecla() {
  return new Promise((resolve) => {
    const stdin = process.stdin;
    stdin.setRawMode(true);
    stdin.resume();
    stdin.once('data', (b) => {
      stdin.setRawMode(false);
      stdin.pause();
      const k = b.toString();
      resolve(k === '\u0003' ? 'q' : k);
    });
  });
}

async function telaInicial(op) {
  const raiz = resolverPasta(op._[0]);
  const versaoNova = verificarVersaoNova(VERSAO, { tempoLimiteMs: 1500 });
  const ia = detectarIa();
  const info = [
    '',
    cor.laranja(cor.negrito('CARCARÁ')) + cor.cinza(` ${VERSAO}`),
    cor.cinza('bibliotecas · código · pentest · agendamento'),
    '',
    `${cor.cinza('projeto')}  ${cor.negrito(path.basename(raiz))} ${cor.cinza('(' + resumoProjeto(raiz) + ')')}`,
    `${cor.cinza('IA')}       ${ia ? cor.verde(ia.rotulo) : cor.amarelo('nenhuma (bibliotecas e pentest funcionam sem IA)')}`,
  ];
  const desenho = mascote();
  const texto = desenho.length ? [...Array(Math.max(0, Math.floor((desenho.length - info.length) / 2))).fill(''), ...info] : info;
  process.stdout.write('\n' + lado(desenho.map((l) => '  ' + l), texto, desenho.length ? 30 : 2) + '\n\n');
  process.stdout.write(avisoDeVersao(await versaoNova));
  const opcoes = [
    ['1', 'Completo', 'tudo: bibliotecas, código, checklist e pentest do site, com a sua IA (Enter)'],
    ['2', 'Bibliotecas', 'falhas conhecidas nas bibliotecas e versões (sem IA)'],
    ['3', 'Pentest', 'o site no ar visto de fora, só leitura'],
    ['4', 'Agendar', 'verificações automáticas: projetos, o que verificar, frequência e horário'],
    ['5', 'Configurações', 'tela, aviso de versão e ferramentas'],
  ];
  for (let volta = 0; ; volta++) {
  if (volta) process.stdout.write(`\n  ${cor.laranja(cor.negrito('Carcará'))} ${cor.cinza('· menu')}\n\n`);
  for (const [k, t, d] of opcoes) process.stdout.write(`  ${cor.laranja('[' + k + ']')} ${t.padEnd(15)} ${cor.cinza(d)}\n`);
  process.stdout.write(cor.cinza('\n  [q] sair   ·   cada opção abre uma tela no navegador\n\n'));

  // Enter escolhe a opção 1; tecla que não é opção pergunta de novo
  let tecla = await lerTecla();
  const ENTER = ['\r', '\n'];
  while (!['1', '2', '3', '4', '5', 'q', '\u001b', ...ENTER].includes(tecla)) {
    process.stdout.write(cor.cinza('  Escolha de 1 a 5 (Enter = 1, q = sair)\n'));
    tecla = await lerTecla();
  }
  if (ENTER.includes(tecla)) tecla = '1';
  if (!['1', '2', '3', '4', '5'].includes(tecla)) return void process.stdout.write('\n');
  const doMenu = { ...op, doMenu: true };
  if (tecla === '1') await comandoAuditoria({ ...doMenu, _: ['auditoria', raiz] });
  else if (tecla === '2') await comandoCves({ ...doMenu, _: ['cves', raiz] });
  else if (tecla === '3') await comandoPentest({ ...doMenu, _: ['pentest'] });
  else if (tecla === '4') await comandoVarredura({ ...doMenu, _: ['varredura', raiz] });
  else await comandoConfiguracoes(doMenu);
  process.exitCode = undefined; // um aviso de uma opção (ex.: recusa do pentest) não encerra o menu
  }
}

/** Pergunta o site, se é da pessoa e o ambiente. Devolve null se ela pular ou não confirmar. */
async function perguntarSite(textoPergunta) {
  const endereco = await lerLinha(textoPergunta);
  if (!endereco) return null;
  let alvo;
  try {
    alvo = validarAlvo(endereco);
  } catch (e) {
    process.stdout.write(cor.amarelo(`  ${e.message}: sigo sem o pentest.\n`));
    return null;
  }
  process.stdout.write(`\n  ${cor.negrito(alvo.host)} é seu, ou você tem autorização por escrito de quem é dono?\n  ${cor.cinza('Testar site de outra pessoa sem autorização é crime (Lei 12.737/2012).')}\n  ${cor.laranja('[s]')} sim  ${cor.laranja('[n]')} não\n`);
  if (String(await lerTecla()).toLowerCase() !== 's') {
    process.stdout.write(cor.cinza('  Sem confirmação: sigo sem o pentest.\n'));
    return null;
  }
  let ambiente = alvo.local ? 'local' : null;
  if (!ambiente) {
    process.stdout.write(`\n  Que ambiente é este?  ${cor.laranja('[1]')} produção  ${cor.laranja('[2]')} staging/homologação  ${cor.laranja('[3]')} local\n`);
    ambiente = { 1: 'producao', 2: 'staging', 3: 'local' }[await lerTecla()] || 'producao';
  }
  return { alvo, ambiente };
}

/** O pedido que abre a auditoria completa num agente: ele lê as instruções pelo comando `agente`. */
function pedidoCompleto(site) {
  const base =
    'Faça a auditoria completa de segurança deste projeto com o Carcará: rode `npx -y carcara-security agente` nesta pasta e siga as instruções que ele mostrar (a pessoa já escolheu a auditoria completa: pule o menu).';
  if (!site) return base + ' Não há site no ar para o pentest.';
  return `${base} Inclua o pentest passivo do site ${site.alvo.url.href}: a pessoa já confirmou que o site é dela, ambiente ${site.ambiente}. Rode com --sou-responsavel --ambiente ${site.ambiente}.`;
}
const PEDIDO_AUDITORIA = pedidoCompleto(null);

/** Agentes de IA de terminal que dá para abrir com um pedido inicial. */
function agentesDisponiveis() {
  const lista = [];
  for (const [nome, cmd] of [['Claude Code', 'claude'], ['Codex', 'codex']]) {
    const exe = acharExecutavel(cmd);
    if (exe) lista.push({ nome, exe });
  }
  return lista;
}

function perguntar(texto) {
  process.stdout.write(texto);
  return lerTecla();
}

/** Completo: bibliotecas + código + checklist (com a IA) + pentest do site, se houver. */
async function comandoAuditoria(op) {
  const raiz = resolverPasta(op._[1]);
  // dentro de um agente (pedido colado, skill): quem conduz a auditoria é ele
  if (process.env.CLAUDECODE === '1' || !process.stdin.isTTY || !process.stdout.isTTY) {
    await comandoCves(op);
    process.stdout.write(`\n  Para a auditoria completa (código + checklist de 202 itens), o agente segue: npx -y carcara-security agente\n`);
    return;
  }
  process.stdout.write(['', cor.negrito('  Completo: bibliotecas, código, checklist de 202 itens e pentest do site'), cor.cinza('  Duas perguntas antes de começar.'), ''].join('\n') + '\n');
  const site = await perguntarSite(`  Este projeto tem um site no ar para o pentest? Cole o endereço ${cor.cinza('(Enter para pular)')}: `);
  const agentes = agentesDisponiveis();
  if (!agentes.length) {
    // sem IA: o que dá para fazer sem ela, com tela, e o pedido para a parte que precisa dela
    await comandoCves({ ...op, _: ['cves', raiz] });
    if (site) await comandoPentest({ ...op, _: ['pentest', site.alvo.url.href], souResponsavel: true, ambiente: site.ambiente, pasta: raiz });
    process.stdout.write(
      ['', cor.negrito('  Falta a parte que precisa de IA: código e checklist de 202 itens'), '  Abra o seu agente (Claude Code, Codex, Cursor…) na pasta do projeto e cole:', '', `  ${cor.laranja(pedidoCompleto(site))}`, ''].join('\n') + '\n',
    );
    return;
  }
  const a = agentes[0];
  process.stdout.write(
    [
      '',
      `  Vou abrir o ${a.nome} nesta pasta com o pedido pronto. Ele conduz tudo, abre a tela da auditoria`,
      `  no navegador${site ? ', roda o pentest de ' + site.alvo.host : ''} e pergunta antes de mudar qualquer arquivo. Usa a sua assinatura (gasta tokens).`,
      '',
    ].join('\n') + '\n',
  );
  const outras = agentes.slice(1).map((x, i) => `[${i + 2}] ${x.nome}  `).join('');
  let k = String(await perguntar(`  ${cor.laranja('[1]')} abrir o ${a.nome} (Enter)  ${outras}${cor.laranja('[b]')} só o que roda sem IA  ${cor.cinza('[q] sair')}\n`)).toLowerCase();
  if (k === '\r' || k === '\n') k = '1';
  if (k === 'b') {
    await comandoCves({ ...op, _: ['cves', raiz] });
    if (site) await comandoPentest({ ...op, _: ['pentest', site.alvo.url.href], souResponsavel: true, ambiente: site.ambiente, pasta: raiz });
    return;
  }
  const escolhido = k === '1' ? a : agentes[Number(k) - 1];
  if (!escolhido) return void process.stdout.write('\n');
  const pedido = pedidoCompleto(site);
  process.stdout.write(cor.cinza(`\n  Abrindo o ${escolhido.nome}…\n\n`));
  // .cmd/.bat (instalado pelo npm no Windows) só roda pelo cmd: o pedido vai entre aspas, e ele não tem aspas
  const porCmd = /\.(cmd|bat)$/i.test(escolhido.exe);
  const r = porCmd
    ? spawnSync('cmd.exe', ['/d', '/s', '/c', `""${escolhido.exe}" "${pedido}""`], { cwd: raiz, stdio: 'inherit', windowsVerbatimArguments: true })
    : spawnSync(escolhido.exe, [pedido], { cwd: raiz, stdio: 'inherit' });
  if (r.error) process.stdout.write(cor.amarelo(`  Não consegui abrir o ${escolhido.nome}: ${r.error.message}. Abra-o na pasta e cole:\n  ${pedido}\n`));
}

/** Configurações numa tela do navegador. */
async function comandoConfiguracoes(op = {}) {
  let varreduras = null;
  const tela = await abrirTelaConfig({
    versao: VERSAO,
    abrirVarreduras: async () => {
      varreduras ??= await abrirTelaVarreduras({ analisar: analisarEmSilencio, pentestar: pentestEmSilencio, cli: fileURLToPath(import.meta.url), versao: VERSAO, pastaAtual: process.cwd() });
      return varreduras.url;
    },
  });
  process.stdout.write(`\n  ${cor.laranja(cor.negrito('Carcará · configurações'))}\n  Tela aberta no navegador: ${tela.url}\n  ${cor.cinza('Só no seu computador.')}\n`);
  await esperarTelaOuTecla(() => tela.aguardar(), () => tela.fechar(), { doMenu: op.doMenu });
  await varreduras?.fechar();
}

/** Verificação simples de um projeto, sem saída no terminal (varreduras agendadas). */
async function analisarEmSilencio(raiz) {
  const registro = criarRegistro(raiz);
  const resultado = await executarCves({ raiz, registro, usarOsvScanner: true });
  const md = montarRelatorio({ projeto: path.basename(raiz), resultado, ia: null, versao: VERSAO });
  const relatorio = gravarRelatorio(raiz, md);
  registro.emitir('relatorio', 'fim', { mensagem: 'relatório pronto', relatorio });
  return { contagem: resultado.contagem, achados: resultado.achados, relatorio, semPacotes: Boolean(resultado.inventario?.semPacotes) };
}

/** Pentest passivo de um site agendado, sem saída no terminal. A confirmação foi dada ao agendar. */
async function pentestEmSilencio(site, pasta) {
  const registro = criarRegistro(pasta);
  const analisarVersoes = async (stack) => (await executarCves({ stack, registro: { emitir: () => {} }, usarOsvScanner: false })).achados;
  const resultado = await executarPentest({ alvo: validarAlvo(site.url), modo: 'passivo', ambiente: site.ambiente, registro, analisarVersoes });
  const autorizacao = `confirmado pela pessoa ao agendar, em ${site.confirmadoEm}; verificação agendada (sempre passiva)`;
  const relatorio = gravarRelatorioPentest(pasta, montarRelatorioPentest({ resultado, autorizacao, versao: VERSAO }), site.host);
  return { contagem: resultado.contagem, achados: resultado.achados, relatorio };
}

async function comandoVarredura(op) {
  if (op.rodar) {
    // chamado pela tarefa do sistema: roda os projetos que estão no dia e avisa
    const feitas = await rodarVarreduras({ analisar: analisarEmSilencio, pentestar: pentestEmSilencio });
    for (const f of feitas) process.stdout.write(`${f.nome}: ${f.erro ? 'erro: ' + f.erro : `P0 ${f.contagem.P0} · P1 ${f.contagem.P1} · P2 ${f.contagem.P2}`}\n`);
    if (!feitas.length) process.stdout.write('nenhum projeto no dia\n');
    return;
  }
  const tela = await abrirTelaVarreduras({ analisar: analisarEmSilencio, pentestar: pentestEmSilencio, cli: fileURLToPath(import.meta.url), versao: VERSAO, pastaAtual: op._[1] ? resolverPasta(op._[1]) : process.cwd() });
  process.stdout.write(`
  ${cor.laranja(cor.negrito('Carcará · agendar verificações'))}
  Tela aberta no navegador: ${tela.url}
  ${cor.cinza('Só no seu computador.')}
`);
  await esperarTelaOuTecla(() => tela.aguardar(), () => tela.fechar(), { doMenu: op.doMenu });
}

/** Lê uma linha digitada (para o endereço e o "AUTORIZO host"). */
function lerLinha(pergunta) {
  return new Promise((resolve) => {
    process.stdout.write(pergunta);
    let s = '';
    const fim = (d) => {
      s += d.toString();
      if (s.includes('\n') || s.includes('\r')) {
        process.stdin.off('data', fim);
        process.stdin.pause();
        resolve(s.split(/\r?\n|\r/)[0].trim());
      }
    };
    process.stdin.resume();
    process.stdin.on('data', fim);
  });
}

async function comandoPentest(op) {
  const interativo = process.stdin.isTTY && process.stdout.isTTY && !op.json;
  let enderecoTexto = op._[1];
  if (!enderecoTexto && interativo) {
    process.stdout.write(['', cor.negrito('  Pentest: o site visto de fora, como um atacante veria'), cor.cinza('  Passivo por padrão: só lê (GET), poucas requisições, sem formulário, login ou carga.'), ''].join('\n') + '\n');
    enderecoTexto = await lerLinha('  Endereço do site (ex.: https://staging.meusite.com.br): ');
  }
  let alvo;
  try {
    alvo = validarAlvo(enderecoTexto);
  } catch (e) {
    process.stderr.write(cor.vermelho(`  ${e.message}\n`) + cor.cinza('  Uso: npx carcara-security pentest https://staging.meusite.com.br\n'));
    process.exitCode = 64;
    return;
  }
  const modo = op.ativo ? 'ativo' : 'passivo';
  let ambiente = op.ambiente || (alvo.local ? 'local' : null);
  let responsavel = !!op.souResponsavel;
  let autorizo = op.autorizo;

  if (interativo) {
    if (!responsavel) {
      process.stdout.write(`\n  ${cor.negrito(alvo.host)} é seu, ou você tem autorização por escrito de quem é dono?\n  ${cor.cinza('Testar site de outra pessoa sem autorização é crime (Lei 12.737/2012).')}\n`);
      process.stdout.write(`  ${cor.laranja('[s]')} sim  ${cor.laranja('[n]')} não\n`);
      responsavel = String(await lerTecla()).toLowerCase() === 's';
    }
    if (responsavel && !ambiente) {
      process.stdout.write(`\n  Que ambiente é este?  ${cor.laranja('[1]')} produção  ${cor.laranja('[2]')} staging/homologação  ${cor.laranja('[3]')} local\n`);
      ambiente = { 1: 'producao', 2: 'staging', 3: 'local' }[await lerTecla()] || null;
    }
    if (responsavel && modo === 'ativo' && ambiente !== 'producao' && !autorizo) {
      process.stdout.write(`\n  ${cor.negrito('Teste ativo')}: mais caminhos e o Nuclei com templates além dos seguros. Pode gerar erros e registros no servidor.\n`);
      const linha = await lerLinha(`  Para autorizar, digite ${cor.laranja('AUTORIZO ' + alvo.host)}: `);
      autorizo = linha.replace(/^AUTORIZO\s+/i, '');
    }
  }
  ambiente = ambiente || 'producao';
  const decisao = podeRodar({ alvo, modo, ambiente, responsavel, autorizo });
  if (!decisao.ok) {
    process.stderr.write(cor.vermelho(`\n  Não vou testar: ${decisao.motivo}.\n`));
    if (!interativo) process.stderr.write(cor.cinza('  Pelo agente: confirme com a pessoa e rode com --sou-responsavel --ambiente producao|staging|local (teste ativo: --ativo --autorizo <host>, só staging/local).\n'));
    process.exitCode = 3;
    return;
  }
  const autorizacao = `${modo === 'ativo' ? `teste ativo autorizado para ${alvo.host}` : 'pessoa confirmou que o site é dela ou que tem autorização por escrito'} (${interativo ? 'no terminal' : 'pelo agente, com --sou-responsavel'}${modo === 'ativo' ? ', AUTORIZO ' + alvo.host : ''}) em ${new Date().toISOString()}`;

  const raiz = resolverPasta(op.pasta || '.');
  const humano = !op.json;
  const usarTela = !op.semTela && (op.tela || !motivoSemTela());
  const tela = usarTela ? await abrirTelaAnalise({ projeto: `${alvo.host} · ${modo} · ${ambiente}`, modo: 'pentest' }) : null;
  if (tela) {
    process.stderr.write(cor.cinza(`\n  Tela do pentest: ${tela.url}\n  Para não abrir mais: npx carcara-security tela desligar\n`));
    await tela.esperarConexao();
  }
  if (humano) process.stderr.write(cor.laranja(cor.negrito(`\n Carcará · pentest ${modo} · ${alvo.origem}\n\n`)));
  const registro = criarRegistro(raiz, {
    aoEmitir: (ev) => {
      tela?.evento(ev);
      if (!humano) return;
      if (ev.tipo === 'progresso' || ev.tipo === 'inicio') process.stderr.write(cor.cinza(`  · ${ev.etapa}: ${ev.mensagem}\n`));
      else if (ev.tipo === 'aviso') process.stderr.write(cor.amarelo(`  ! ${ev.mensagem}\n`));
    },
  });
  const analisarVersoes = async (stack) => (await executarCves({ stack, registro: { emitir: () => {} }, usarOsvScanner: false })).achados;
  const resultado = await executarPentest({ alvo, modo, ambiente, registro, analisarVersoes, usarNuclei: !op.semNuclei });

  registro.emitir('relatorio', 'inicio', { etapa: 'relatorio', mensagem: 'montando relatório' });
  const md = montarRelatorioPentest({ resultado, autorizacao, versao: VERSAO });
  const arq = gravarRelatorioPentest(raiz, md, alvo.host);
  registro.emitir('relatorio', 'fim', { etapa: 'relatorio', mensagem: 'relatório pronto', relatorio: arq });

  if (op.json) process.stdout.write(JSON.stringify({ versao: VERSAO, relatorio: arq, autorizacao, ...resultado }, null, 2) + '\n');
  else {
    const { contagem, achados } = resultado;
    process.stdout.write(`\n  ${cor.vermelho('P0 ' + contagem.P0)}  ${cor.laranja('P1 ' + contagem.P1)}  ${cor.amarelo('P2 ' + contagem.P2)}  ${cor.cinza(`· ${resultado.requisicoes} requisições`)}\n\n`);
    const largura = (process.stdout.columns || 100) - 6;
    for (const a of achados.slice(0, 20)) process.stdout.write(`  ${corPrioridade[a.prioridade](a.prioridade)} ${cortar(`${a.id}  ${a.pacote ? `${a.pacote} ${a.versao}: ` : ''}${a.titulo}`, largura)}\n`);
    if (!achados.length) process.stdout.write(cor.verde('  Nenhuma falha nas verificações passivas. Isso não prova que o site é seguro: áreas logadas e a lógica do app ficam para a auditoria completa.\n'));
    process.stdout.write(`\n  Relatório: ${arq}\n\n`);
    escreverCobertura(resultado.cobertura);
  }
  if (tela) {
    tela.concluir({ projeto: alvo.host, cobertura: resultado.cobertura, contagem: resultado.contagem, semPacotes: false, relatorio: arq, relatorioTexto: md, achados: resultado.achados.slice(0, 40).map((a) => ({ prioridade: a.prioridade, componente: a.pacote ? `${a.pacote} ${a.versao}` : a.id, titulo: a.pacote ? a.titulo : a.titulo, correcao: a.corrigida ? `atualizar para ${a.corrigida}` : a.correcao })) });
    await tela.aguardar();
  }
  if (op.falharEm) {
    const ordem = { P0: 0, P1: 1, P2: 2 };
    if (resultado.achados.some((a) => ordem[a.prioridade] <= ordem[op.falharEm])) process.exitCode = 2;
  }
}

/** Quadro "Cobertura" no terminal: o que rodou e o que faria diferença instalar. */
function escreverCobertura(linhas) {
  if (!linhas?.length) return;
  process.stdout.write(cor.negrito('  Cobertura\n'));
  for (const l of linhas) {
    if (l.usada) process.stdout.write(`  ${cor.verde('✓')} ${l.nome} ${cor.cinza(l.versao)}\n`);
    else process.stdout.write(`  ${cor.amarelo('–')} ${l.nome} não instalado ${cor.cinza(`(${l.motivo})`)}\n    ${cor.cinza('instalar:')} ${l.instalar}\n`);
  }
  process.stdout.write('\n');
}

/** `ferramentas`: o que está instalado, para que serve e como instalar; `--instalar <id>` com confirmação. */
async function comandoFerramentas(op) {
  const alvo = op.instalar;
  if (alvo) {
    const f = ferramenta(alvo);
    if (!f || f.futura) {
      process.stderr.write(cor.vermelho(`  ${f ? `${f.nome} ainda não é usado pelo Carcará (chega na ${f.desde})` : `ferramenta desconhecida: ${alvo}`}\n`));
      process.exitCode = 64;
      return;
    }
    const ja = detectar(f.id);
    if (ja) return void process.stdout.write(`  ${f.nome} ${ja.versao} já está instalado (${ja.exe}).\n`);
    const r = receitaDeInstalacao(f.id);
    if (!r) {
      process.stdout.write(`  Nenhum gerenciador de pacotes que instale o ${f.nome} foi encontrado aqui.\n  Baixe pela página oficial: ${f.pagina}\n`);
      return;
    }
    process.stdout.write(`\n  Vou rodar: ${cor.laranja(r.cmd)}\n  ${cor.cinza(r.oficial ? 'Método oficial do projeto.' : 'Pacote mantido pela comunidade, não pelo projeto.')} ${cor.cinza('Fonte: ' + f.repo)}\n`);
    if (!process.stdin.isTTY || !process.stdout.isTTY) {
      process.stdout.write('  Sem terminal para confirmar: rode o comando acima você mesmo.\n');
      return;
    }
    process.stdout.write(`  Instalar agora? ${cor.laranja('[s]')} sim  ${cor.laranja('[n]')} não\n`);
    if (String(await lerTecla()).toLowerCase() !== 's') return void process.stdout.write('  Nada foi instalado.\n');
    const res = spawnSync(r.cmd, { stdio: 'inherit', shell: true });
    const depois = detectar(f.id);
    process.stdout.write(depois ? cor.verde(`\n  ${f.nome} ${depois.versao} instalado.\n`) : cor.amarelo(f.skill ? `\n  O comando terminou (código ${res.status}), mas a skill ${f.nome} não apareceu nas pastas de skills (~/.claude, ~/.agents, ~/.codex). Veja a saída acima ou instale pela página: ${f.pagina}\n` : `\n  O comando terminou (código ${res.status}), mas o ${f.nome} ainda não aparece no PATH. Abra um terminal novo e rode de novo.\n`));
    return;
  }

  const linhas = FERRAMENTAS.map((f) => ({ f, d: f.futura ? null : detectar(f.id) }));
  if (op.json) return void process.stdout.write(JSON.stringify(linhas.map(({ f, d }) => ({ id: f.id, nome: f.nome, etapa: f.etapa, para: f.para, instalada: !!d, versao: d?.versao || null, futura: !!f.futura, desde: f.desde, instalar: f.futura ? null : comoInstalar(f.id), repo: f.repo })), null, 2) + '\n');
  process.stdout.write(`\n  ${cor.laranja(cor.negrito('Carcará · ferramentas'))}\n  ${cor.cinza('Tudo funciona sem elas. Instaladas, aumentam a cobertura. O Carcará nunca instala sozinho.')}\n`);
  const etapas = [['bibliotecas', 'Bibliotecas'], ['pentest', 'Pentest'], ['código', 'Código']];
  for (const [etapa, titulo] of etapas) {
    process.stdout.write(`\n  ${cor.negrito(titulo)}\n`);
    for (const { f, d } of linhas.filter((x) => x.f.etapa === etapa)) {
      const estado = f.futura ? cor.cinza(`em breve (${f.desde})`) : d ? cor.verde(`✓ ${d.versao}`) : cor.amarelo('não instalado');
      process.stdout.write(`  ${f.nome.padEnd(15)} ${estado}\n  ${''.padEnd(15)} ${cor.cinza(f.para)}\n`);
      if (!f.futura && !d) process.stdout.write(`  ${''.padEnd(15)} ${cor.cinza('instalar:')} ${comoInstalar(f.id)}  ${cor.cinza(`ou npx carcara-security ferramentas --instalar ${f.id}`)}\n`);
    }
  }
  process.stdout.write('\n');
}

/** `evento [pasta] --chave valor…`: a IA registra o progresso da auditoria completa. */
function comandoEvento(argv) {
  const dados = {};
  const pos = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const [k, v] = a.includes('=') ? [a.slice(2, a.indexOf('=')), a.slice(a.indexOf('=') + 1)] : [a.slice(2), argv[++i]];
      if (!['agente', 'tipo', 'mensagem', 'prioridade', 'titulo', 'correcao', 'id', 'relatorio', 'frente'].includes(k)) throw new Error(`evento: opção desconhecida --${k}`);
      dados[k] = String(v ?? '').slice(0, 500);
    } else pos.push(a);
  }
  const tipo = dados.tipo || 'progresso';
  if (!TIPOS.includes(tipo)) throw new Error(`evento: --tipo aceita ${TIPOS.join(', ')}`);
  if (dados.prioridade && !['P0', 'P1', 'P2'].includes(dados.prioridade.toUpperCase())) throw new Error('evento: --prioridade aceita P0, P1 ou P2');
  if (dados.prioridade) dados.prioridade = dados.prioridade.toUpperCase();
  const raiz = resolverPasta(pos[0]);
  pastaCarcara(raiz);
  // o fim sem --frente encerra a auditoria; com --frente, só aquela frente (um subagente)
  const agente = dados.agente || (tipo === 'fim' && !dados.frente ? 'relatorio' : 'checklist');
  delete dados.agente;
  delete dados.tipo;
  const ev = { ts: new Date().toISOString(), execucao: 'auditoria', agente, tipo, escopo: 'auditoria', fonte: 'ia', ...dados };
  fs.appendFileSync(arquivoEventos(raiz), JSON.stringify(ev) + '\n');
}

/** Instruções completas para um agente de IA (a mesma skill), com a pasta do Carcará resolvida. */
function instrucoesParaAgente(raizPacote = RAIZ_PACOTE) {
  const skill = fs.readFileSync(path.join(raizPacote, 'skills', 'carcara-security', 'SKILL.md'), 'utf8').replace(/^---[\s\S]*?---\s*/, '');
  const pasta = raizPacote.split(path.sep).join('/');
  return [
    `# Instruções do Carcará ${VERSAO} para o agente`,
    '',
    `Pasta do Carcará neste computador: \`${pasta}\``,
    `Protocolo: \`${pasta}/AGENTS.md\` · checklist: \`${pasta}/checklist/INDICE.md\` · base: \`${pasta}/base/\``,
    `CLI sem baixar de novo: \`node "${pasta}/cli/carcara.mjs"\` (equivale a \`npx -y carcara-security\`).`,
    'Siga as instruções abaixo como se fossem uma skill que a pessoa chamou agora.',
    '',
    skill.replaceAll('<diretório deste skill>/../..', pasta),
  ].join('\n');
}

function comandoTela(op) {
  const acao = op._[1] || 'status';
  if (acao === 'desligar' || acao === 'ligar') {
    gravarPreferencia('tela', acao === 'ligar');
    process.stdout.write(acao === 'ligar' ? 'Tela ligada: as análises voltam a abrir no navegador.\n' : 'Tela desligada: as análises não abrem mais o navegador. Para uma vez só, use --tela; para voltar, npx carcara-security tela ligar.\n');
    return;
  }
  if (acao !== 'status') throw new Error('use: tela ligar | tela desligar | tela status');
  const motivo = motivoSemTela();
  process.stdout.write(motivo ? `Tela não abre aqui: ${motivo}.\n` : 'Tela ligada: cada análise abre no navegador (só no seu computador). Para desligar: npx carcara-security tela desligar\n');
}

async function comandoAcompanhar(op) {
  const motivo = motivoSemTela();
  if (!op.tela && motivo) return void process.stdout.write(`Tela não aberta: ${motivo}.\n`);
  const raiz = resolverPasta(op._[1]);
  pastaCarcara(raiz);
  const tela = await abrirTelaAuditoria({ arquivo: arquivoEventos(raiz), projeto: path.basename(raiz) });
  process.stdout.write(`Tela da auditoria: ${tela.url}\n`);
  await tela.aguardar();
}

async function main() {
  if (process.argv[2] === 'evento') {
    try {
      return comandoEvento(process.argv.slice(3));
    } catch (e) {
      process.stderr.write(cor.vermelho(`erro: ${e.message}\n`));
      process.exit(64);
    }
  }
  let op;
  try {
    op = analisarArgs(process.argv.slice(2));
  } catch (e) {
    process.stderr.write(cor.vermelho(`erro: ${e.message}\n`) + AJUDA);
    process.exit(64);
  }
  if (op.versao) return void process.stdout.write(VERSAO + '\n');
  if (op.ajuda) return void process.stdout.write(AJUDA);

  const comando = op._[0];
  switch (comando) {
    case 'cves':
      return comandoCves(op);
    case 'auditoria':
      return comandoAuditoria(op);
    case 'monitor':
      return abrirMonitor(resolverPasta(op._[1]));
    case 'agente':
      return void process.stdout.write(instrucoesParaAgente());
    case 'caminho':
      return void process.stdout.write(RAIZ_PACOTE + '\n');
    case 'tela':
      return comandoTela(op);
    case 'ferramentas':
      return comandoFerramentas(op);
    case 'configuracoes':
    case 'configurações':
    case 'config':
      return comandoConfiguracoes(op);
    case 'acompanhar':
      return comandoAcompanhar(op);
    case 'agendar':
    case 'agenda':
    case 'varredura':
    case 'varreduras':
      return comandoVarredura(op);
    case 'pentest':
      return comandoPentest(op);
    case 'ajuda':
      return void process.stdout.write(AJUDA);
    default:
      if (comando && !fs.existsSync(comando)) {
        process.stderr.write(cor.vermelho(`comando desconhecido: ${comando}\n`) + AJUDA);
        process.exit(64);
      }
      if (!process.stdin.isTTY || !process.stdout.isTTY) return void process.stdout.write(AJUDA);
      return telaInicial(op);
  }
}

main().catch((e) => {
  process.stderr.write(cor.vermelho(`erro: ${e.message}\n`));
  process.exit(1);
});

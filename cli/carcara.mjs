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
import { arquivoEventos, pastaCarcara, TIPOS } from '../lib/eventos.mjs';
import { abrirTelaVarreduras } from './tela-varreduras.mjs';
import { rodarVarreduras } from '../lib/varreduras.mjs';
import { motivoSemTela, gravarPreferencia } from '../lib/preferencias.mjs';

const RAIZ_PACOTE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const VERSAO = JSON.parse(fs.readFileSync(path.join(RAIZ_PACOTE, 'package.json'), 'utf8')).version;

const AJUDA = `
${cor.laranja(cor.negrito('carcara-security'))} ${VERSAO} — segurança do seu projeto

${cor.negrito('Uso')}
  npx carcara-security                     tela inicial (interativa)
  npx carcara-security cves [pasta]        CVEs das libs e runtimes (funciona sem IA)
  npx carcara-security cves --stack "Laravel 10.48.2, PHP 8.2, MySQL 8"
  npx carcara-security monitor [pasta]     acompanha os agentes em tempo real
  npx carcara-security varredura           varreduras agendadas: escolha projetos e horário numa tela
  npx carcara-security agente             instruções completas para o seu agente de IA (Claude Code, Codex, Cursor)
  npx carcara-security tela desligar       não abre mais a tela no navegador (tela ligar volta)
  npx carcara-security acompanhar [pasta]  tela da auditoria completa (a IA escreve com o comando evento)
  npx carcara-security evento [pasta] --tipo achado --prioridade P1 --titulo "…" --correcao "…" --id SEC-X
                                           registra um passo da auditoria feita pela IA (para a tela)
  npx carcara-security auditoria [pasta]   auditoria completa: abre o seu Claude Code ou Codex com o pedido pronto
  npx carcara-security pentest <url>       o site visto de fora: só leitura por padrão, pede confirmação de que é seu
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
    process.stdout.write(`\n  Relatório: ${arq}\n`);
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

async function telaInicial(op) {
  const raiz = resolverPasta(op._[0]);
  const versaoNova = verificarVersaoNova(VERSAO, { tempoLimiteMs: 1500 });
  const ia = detectarIa();
  const info = [
    '',
    cor.laranja(cor.negrito('CARCARÁ')) + cor.cinza(` ${VERSAO}`),
    cor.cinza('CVEs das libs · análise de código · pentest'),
    '',
    `${cor.cinza('projeto')}  ${cor.negrito(path.basename(raiz))} ${cor.cinza('(' + resumoProjeto(raiz) + ')')}`,
    `${cor.cinza('IA')}       ${ia ? cor.verde(ia.rotulo) : cor.amarelo('nenhuma (a parte de CVEs funciona sem IA)')}`,
  ];
  const desenho = mascote();
  const texto = desenho.length ? [...Array(Math.max(0, Math.floor((desenho.length - info.length) / 2))).fill(''), ...info] : info;
  process.stdout.write('\n' + lado(desenho.map((l) => '  ' + l), texto, desenho.length ? 30 : 2) + '\n\n');
  process.stdout.write(avisoDeVersao(await versaoNova));
  const opcoes = [
    ['1', 'Auditoria completa', 'CVEs + código + checklist, com a sua IA (Enter)'],
    ['2', 'Só CVEs das libs', 'rápido, funciona sem IA'],
    ['3', 'Pentest', 'o site visto de fora, só leitura'],
    ['4', 'Abrir monitor', ''],
  ];
  for (const [k, t, d] of opcoes) process.stdout.write(`  ${cor.laranja('[' + k + ']')} ${t.padEnd(20)} ${cor.cinza(d)}\n`);
  process.stdout.write(cor.cinza('\n  [q] sair\n\n'));

  // Enter escolhe a opção 1; tecla que não é opção pergunta de novo (antes, saía sem fazer nada)
  let tecla = await lerTecla();
  const ENTER = ['\r', '\n'];
  while (!['1', '2', '3', '4', 'q', '\u001b', ...ENTER].includes(tecla)) {
    process.stdout.write(cor.cinza('  Escolha 1, 2, 3 ou 4 (Enter = 1, q = sair)\n'));
    tecla = await lerTecla();
  }
  if (ENTER.includes(tecla)) tecla = '1';
  const opAlvo = { ...op, _: ['cves', raiz] };
  switch (tecla) {
    case '1':
      await comandoAuditoria(opAlvo);
      break;
    case '2':
      await comandoCves(opAlvo);
      break;
    case '3':
      await comandoPentest({ ...op, _: ['pentest'] });
      break;
    case '4':
      abrirMonitor(raiz);
      break;
    default:
      process.stdout.write('\n');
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

/** O pedido que abre a auditoria completa num agente: ele lê as instruções pelo comando `agente`. */
const PEDIDO_AUDITORIA =
  'Faça a auditoria completa de segurança deste projeto com o Carcará: rode `npx -y carcara-security agente` nesta pasta e siga as instruções que ele mostrar (a pessoa já escolheu a auditoria completa: pule o menu).';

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

async function comandoAuditoria(op) {
  const raiz = resolverPasta(op._[1]);
  // dentro de um agente (pedido colado, skill): quem conduz a auditoria é ele
  if (process.env.CLAUDECODE === '1' || !process.stdin.isTTY || !process.stdout.isTTY) {
    await comandoCves(op);
    process.stdout.write(`\n  Para a auditoria completa (código + checklist de 202 itens), o agente segue: npx -y carcara-security agente\n`);
    return;
  }
  const agentes = agentesDisponiveis();
  if (!agentes.length) {
    await comandoCves(op);
    process.stdout.write(
      [
        '',
        cor.negrito('  Auditoria completa: código + checklist de 202 itens'),
        '  Essa parte precisa de um agente de IA (Claude Code, Codex, Cursor…). Abra o seu na pasta',
        '  do projeto e cole:',
        '',
        `  ${cor.laranja(PEDIDO_AUDITORIA)}`,
        '',
      ].join('\n') + '\n',
    );
    return;
  }
  const a = agentes[0];
  process.stdout.write(
    [
      '',
      cor.negrito('  Auditoria completa: bibliotecas + código + checklist de 202 itens'),
      `  Vou abrir o ${a.nome} nesta pasta com o pedido pronto. Ele conduz a auditoria, abre a tela no`,
      '  navegador e pergunta antes de mudar qualquer arquivo. Usa a sua assinatura (gasta tokens).',
      '',
    ].join('\n') + '\n',
  );
  const outras = agentes.slice(1).map((x, i) => `[${i + 2}] ${x.nome}  `).join('');
  let k = String(await perguntar(`  ${cor.laranja('[1]')} abrir o ${a.nome} (Enter)  ${outras}${cor.laranja('[b]')} só bibliotecas (sem IA)  ${cor.cinza('[q] sair')}\n`)).toLowerCase();
  if (k === '\r' || k === '\n') k = '1'; // Enter abre o primeiro agente
  const escolhido = k === '1' ? a : agentes[Number(k) - 1];
  if (k === 'b') return void (await comandoCves(op));
  if (!escolhido) return void process.stdout.write('\n');
  process.stdout.write(cor.cinza(`\n  Abrindo o ${escolhido.nome}…\n\n`));
  // .cmd/.bat (instalado pelo npm no Windows) só roda pelo cmd: o pedido vai entre aspas, e ele não tem aspas
  const porCmd = /\.(cmd|bat)$/i.test(escolhido.exe);
  const r = porCmd
    ? spawnSync('cmd.exe', ['/d', '/s', '/c', `""${escolhido.exe}" "${PEDIDO_AUDITORIA}""`], { cwd: raiz, stdio: 'inherit', windowsVerbatimArguments: true })
    : spawnSync(escolhido.exe, [PEDIDO_AUDITORIA], { cwd: raiz, stdio: 'inherit' });
  if (r.error) process.stdout.write(cor.amarelo(`  Não consegui abrir o ${escolhido.nome}: ${r.error.message}. Abra-o na pasta e cole:\n  ${PEDIDO_AUDITORIA}\n`));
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

async function comandoVarredura(op) {
  if (op.rodar) {
    // chamado pela tarefa do sistema: roda os projetos que estão no dia e avisa
    const feitas = await rodarVarreduras({ analisar: analisarEmSilencio });
    for (const f of feitas) process.stdout.write(`${f.nome}: ${f.erro ? 'erro: ' + f.erro : `P0 ${f.contagem.P0} · P1 ${f.contagem.P1} · P2 ${f.contagem.P2}`}\n`);
    if (!feitas.length) process.stdout.write('nenhum projeto no dia\n');
    return;
  }
  const tela = await abrirTelaVarreduras({ analisar: analisarEmSilencio, cli: fileURLToPath(import.meta.url), versao: VERSAO, pastaAtual: op._[1] ? resolverPasta(op._[1]) : process.cwd() });
  process.stdout.write(`
  ${cor.laranja(cor.negrito('Carcará · varreduras agendadas'))}
  Tela aberta no navegador: ${tela.url}
  ${cor.cinza('Só no seu computador. Feche com Ctrl+C (ou ela fecha sozinha depois de 15 min parada).')}

`);
  process.on('SIGINT', () => tela.fechar().then(() => process.exit(0)));
  await tela.aguardar();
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
  }
  if (tela) {
    tela.concluir({ projeto: alvo.host, contagem: resultado.contagem, semPacotes: false, relatorio: arq, relatorioTexto: md, achados: resultado.achados.slice(0, 40).map((a) => ({ prioridade: a.prioridade, componente: a.pacote ? `${a.pacote} ${a.versao}` : a.id, titulo: a.pacote ? a.titulo : a.titulo, correcao: a.corrigida ? `atualizar para ${a.corrigida}` : a.correcao })) });
    await tela.aguardar();
  }
  if (op.falharEm) {
    const ordem = { P0: 0, P1: 1, P2: 2 };
    if (resultado.achados.some((a) => ordem[a.prioridade] <= ordem[op.falharEm])) process.exitCode = 2;
  }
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
    case 'acompanhar':
      return comandoAcompanhar(op);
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

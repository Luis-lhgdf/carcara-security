#!/usr/bin/env node
// Carcará — ferramenta agêntica de segurança.
// Uso: npx carcara-security [comando] [pasta] [opções]

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { criarRegistro } from '../lib/eventos.mjs';
import { detectarIa } from '../lib/ia.mjs';
import { montarRelatorio, gravarRelatorio } from '../lib/relatorio.mjs';
import { executarCves } from '../agentes/cves/index.mjs';
import { listarArquivos, encontrarLockfiles } from '../agentes/cves/lockfiles.mjs';
import { abrirMonitor } from './monitor.mjs';
import { cor, corPrioridade, mascote, lado, cortar } from './tela.mjs';
import { verificarVersaoNova } from '../lib/atualizacao.mjs';
import { abrirTelaAnalise, abrirTelaAuditoria } from './tela-analise.mjs';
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
  npx carcara-security tela desligar       não abre mais a tela no navegador (tela ligar volta)
  npx carcara-security acompanhar [pasta]  tela da auditoria completa (a IA escreve com o comando evento)
  npx carcara-security evento [pasta] --tipo achado --prioridade P1 --titulo "…" --correcao "…" --id SEC-X
                                           registra um passo da auditoria feita pela IA (para a tela)
  npx carcara-security auditoria [pasta]   CVEs + orientação para a auditoria completa
  npx carcara-security pentest             (v0.4) só em staging e com autorização
  Instalado (npm install -g carcara-security), é só "carcara-security" no lugar de "npx carcara-security".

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
    ['1', 'Auditoria completa', 'CVEs + código + checklist'],
    ['2', 'Só CVEs das libs', 'rápido, funciona sem IA'],
    ['3', 'Pentest', 'só em staging, pede autorização'],
    ['4', 'Abrir monitor', ''],
  ];
  for (const [k, t, d] of opcoes) process.stdout.write(`  ${cor.laranja('[' + k + ']')} ${t.padEnd(20)} ${cor.cinza(d)}\n`);
  process.stdout.write(cor.cinza('\n  [q] sair\n\n'));

  const tecla = await lerTecla();
  const opAlvo = { ...op, _: ['cves', raiz] };
  switch (tecla) {
    case '1':
      await comandoAuditoria(opAlvo);
      break;
    case '2':
      await comandoCves(opAlvo);
      break;
    case '3':
      comandoPentest();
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

async function comandoAuditoria(op) {
  await comandoCves(op);
  process.stdout.write(
    [
      cor.negrito('  Próximos passos da auditoria completa'),
      '  A análise de código e o checklist SEC-* (202 itens) rodam pela skill, com a sua IA:',
      `    · no Claude Code: ${cor.laranja('/plugin marketplace add Luis-lhgdf/carcara-security')} e depois ${cor.laranja('/carcara-security')}`,
      `    · em outros agentes: ${cor.laranja('npx skills add Luis-lhgdf/carcara-security')}`,
      cor.cinza('  A CLI ganha análise de código (Semgrep, Gitleaks, zizmor) na v0.3.'),
      '',
    ].join('\n') + '\n',
  );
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

function comandoPentest() {
  process.stdout.write(
    [
      '',
      cor.negrito('  Pentest chega na v0.4.'),
      '  Regras que já valem: Nuclei só com templates passivos por padrão; templates ativos e Strix',
      '  exigem flag explícita, URL de staging e autorização registrada no relatório. Nunca em produção.',
      '',
    ].join('\n') + '\n',
  );
}

/** `evento [pasta] --chave valor…`: a IA registra o progresso da auditoria completa. */
function comandoEvento(argv) {
  const dados = {};
  const pos = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const [k, v] = a.includes('=') ? [a.slice(2, a.indexOf('=')), a.slice(a.indexOf('=') + 1)] : [a.slice(2), argv[++i]];
      if (!['agente', 'tipo', 'mensagem', 'prioridade', 'titulo', 'correcao', 'id', 'relatorio'].includes(k)) throw new Error(`evento: opção desconhecida --${k}`);
      dados[k] = String(v ?? '').slice(0, 500);
    } else pos.push(a);
  }
  const tipo = dados.tipo || 'progresso';
  if (!TIPOS.includes(tipo)) throw new Error(`evento: --tipo aceita ${TIPOS.join(', ')}`);
  if (dados.prioridade && !['P0', 'P1', 'P2'].includes(dados.prioridade.toUpperCase())) throw new Error('evento: --prioridade aceita P0, P1 ou P2');
  if (dados.prioridade) dados.prioridade = dados.prioridade.toUpperCase();
  const raiz = resolverPasta(pos[0]);
  pastaCarcara(raiz);
  const agente = dados.agente || (tipo === 'fim' ? 'relatorio' : 'checklist');
  delete dados.agente;
  delete dados.tipo;
  const ev = { ts: new Date().toISOString(), execucao: 'auditoria', agente, tipo, escopo: 'auditoria', fonte: 'ia', ...dados };
  fs.appendFileSync(arquivoEventos(raiz), JSON.stringify(ev) + '\n');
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
    case 'tela':
      return comandoTela(op);
    case 'acompanhar':
      return comandoAcompanhar(op);
    case 'varredura':
    case 'varreduras':
      return comandoVarredura(op);
    case 'pentest':
      return comandoPentest();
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

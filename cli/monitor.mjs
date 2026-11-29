// Monitor: lê .carcara/eventos.jsonl e desenha o estado dos agentes e os achados.
// Não roda nada: acompanha tanto a CLI quanto a skill rodando em outro terminal.

import path from 'node:path';
import { arquivoEventos, lerEventos } from '../lib/eventos.mjs';
import { ORDEM } from '../lib/prioridade.mjs';
import { cor, corPrioridade, cortar } from './tela.mjs';

const AGENTES = [
  { nome: 'inventario', rotulo: 'inventário' },
  { nome: 'cves', rotulo: 'cves' },
  { nome: 'codigo', rotulo: 'código', futuro: 'v0.3' },
  { nome: 'pentest', rotulo: 'pentest', futuro: 'v0.4' },
  { nome: 'relatorio', rotulo: 'relatório' },
];
const GIRO = ['◐', '◓', '◑', '◒'];

export function estadoInicial() {
  return { execucao: null, agentes: {}, achados: [], avisos: [], pedidos: [], relatorio: null, inicio: null };
}

/** Aplica um evento ao estado. Uma nova execução (id diferente com tipo inicio) zera a tela. */
export function aplicar(estado, ev) {
  if (ev.execucao && ev.execucao !== estado.execucao) {
    if (ev.tipo !== 'inicio' && estado.execucao) return estado; // evento atrasado de execução antiga
    Object.assign(estado, estadoInicial(), { execucao: ev.execucao, inicio: ev.ts });
  }
  const ag = (estado.agentes[ev.agente] ||= { estado: 'aguardando', mensagem: '' });
  switch (ev.tipo) {
    case 'inicio':
      ag.estado = 'trabalhando';
      ag.mensagem = ev.mensagem || '';
      break;
    case 'progresso':
      ag.estado = 'trabalhando';
      ag.mensagem = ev.mensagem || ag.mensagem;
      break;
    case 'achado':
      estado.achados.push(ev);
      estado.achados.sort((a, b) => (ORDEM[a.prioridade] ?? 9) - (ORDEM[b.prioridade] ?? 9));
      break;
    case 'aviso':
      estado.avisos.push(ev);
      break;
    case 'pedido_autorizacao':
      estado.pedidos.push(ev);
      break;
    case 'fim':
      ag.estado = 'concluido';
      ag.mensagem = ev.mensagem || 'concluído';
      if (ev.relatorio) estado.relatorio = ev.relatorio;
      break;
  }
  return estado;
}

export function desenhar(estado, { raiz, largura = 100, altura = 30, quadro = 0, pausado = false, nota = '' }) {
  const L = [];
  const largUtil = Math.max(40, largura - 2);
  L.push(`${cor.laranja(cor.negrito(' CARCARÁ'))} ${cor.cinza('· monitor')}   ${cor.negrito(path.basename(raiz))}${pausado ? cor.amarelo('   [pausado]') : ''}`);
  L.push(cor.cinza(' ' + cortar(arquivoEventos(raiz), largUtil)));
  L.push('');
  L.push(cor.negrito(' Agentes'));
  for (const a of AGENTES) {
    const s = estado.agentes[a.nome];
    let icone, rotEstado;
    if (!s || s.estado === 'aguardando') {
      icone = cor.cinza('○');
      rotEstado = cor.cinza(a.futuro && !s ? `chega na ${a.futuro}` : 'aguardando');
    } else if (s.estado === 'trabalhando') {
      icone = cor.azul(GIRO[quadro % GIRO.length]);
      rotEstado = cor.azul('trabalhando');
    } else {
      icone = cor.verde('●');
      rotEstado = cor.verde('concluído');
    }
    const msg = s?.mensagem ? cor.cinza(cortar(s.mensagem, largUtil - 34)) : '';
    L.push(`  ${icone} ${a.rotulo.padEnd(11)} ${rotEstado.padEnd(22)} ${msg}`);
  }
  L.push('');

  const cont = { P0: 0, P1: 0, P2: 0 };
  for (const a of estado.achados) cont[a.prioridade] = (cont[a.prioridade] || 0) + 1;
  L.push(`${cor.negrito(' Achados')}  ${cor.vermelho('P0 ' + cont.P0)} · ${cor.laranja('P1 ' + cont.P1)} · ${cor.amarelo('P2 ' + cont.P2)}`);

  const reservadas = L.length + 6 + Math.min(estado.avisos.length, 3) + (estado.pedidos.length ? 2 : 0);
  const cabem = Math.max(3, altura - reservadas);
  if (!estado.achados.length) L.push(cor.cinza(estado.execucao ? '  nenhum achado até agora' : '  esperando eventos… rode `npx carcara-security cves` ou a skill /carcara-security em outro terminal'));
  for (const a of estado.achados.slice(0, cabem)) {
    const p = (corPrioridade[a.prioridade] || cor.cinza)(a.prioridade);
    const corr = a.correcao ? cor.verde(' → ' + a.correcao) : '';
    const corpo = cortar(`${a.id}  ${a.titulo}`, Math.max(20, largUtil - 6 - (a.correcao ? Math.min(a.correcao.length + 3, 34) : 0)));
    L.push(`  ${p} ${corpo}${cortar(corr, 40)}`);
  }
  if (estado.achados.length > cabem) L.push(cor.cinza(`  … mais ${estado.achados.length - cabem} no relatório`));

  if (estado.avisos.length) {
    L.push('');
    L.push(cor.negrito(` Avisos (${estado.avisos.length})`));
    for (const a of estado.avisos.slice(-3)) L.push(cor.amarelo('  ! ') + cor.cinza(cortar(a.mensagem, largUtil - 4)));
  }
  if (estado.pedidos.length) {
    L.push('');
    L.push(cor.vermelho(cor.negrito(` Pedido de autorização: ${cortar(estado.pedidos.at(-1).mensagem, largUtil - 26)}`)));
  }
  L.push('');
  if (estado.relatorio) L.push(cor.verde(' Relatório: ') + cortar(estado.relatorio, largUtil - 12));
  if (nota) L.push(cor.azul(' ' + nota));
  L.push(cor.cinza(' [r] relatório  [a] autorizar pentest  [p] pausar  [q] sair'));
  return L.join('\n');
}

export function abrirMonitor(raiz) {
  const arquivo = arquivoEventos(raiz);
  const estado = estadoInicial();
  let posicao = 0;
  let quadro = 0;
  let pausado = false;
  let nota = '';

  const out = process.stdout;
  out.write('\x1b[?1049h\x1b[?25l'); // tela alternativa, cursor oculto
  const sair = (codigo = 0) => {
    clearInterval(timer);
    out.write('\x1b[?25h\x1b[?1049l');
    if (process.stdin.isTTY) process.stdin.setRawMode(false);
    process.exit(codigo);
  };
  process.on('SIGINT', () => sair(0));

  function tick() {
    if (!pausado) {
      const { eventos, posicao: nova } = lerEventos(arquivo, posicao);
      posicao = nova;
      for (const ev of eventos) aplicar(estado, ev);
    }
    quadro++;
    const tela = desenhar(estado, { raiz, largura: out.columns || 100, altura: out.rows || 30, quadro, pausado, nota });
    out.write('\x1b[H\x1b[2J' + tela);
  }
  const timer = setInterval(tick, 250);
  tick();

  if (process.stdin.isTTY) {
    process.stdin.setRawMode(true);
    process.stdin.resume();
    process.stdin.on('data', (b) => {
      const k = b.toString();
      if (k === 'q' || k === '\u0003') sair(0);
      else if (k === 'p') pausado = !pausado;
      else if (k === 'r') nota = estado.relatorio ? `abra: ${estado.relatorio}` : 'o relatório aparece quando a execução terminar';
      else if (k === 'a') nota = 'pentest chega na v0.4; a autorização ficará registrada no relatório';
    });
  }
}

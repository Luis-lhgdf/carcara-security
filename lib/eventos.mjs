// Registro de eventos do Carcará.
// Todo agente grava uma linha JSON por evento em .carcara/eventos.jsonl; o monitor só lê esse arquivo.
// Tipos: inicio, progresso, achado, aviso, pedido_autorizacao, fim.

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

export const TIPOS = ['inicio', 'progresso', 'achado', 'aviso', 'pedido_autorizacao', 'fim'];

/** Cria (se preciso) a pasta .carcara do projeto, com um .gitignore próprio que ignora tudo. */
export function pastaCarcara(raiz) {
  const pasta = path.join(raiz, '.carcara');
  fs.mkdirSync(pasta, { recursive: true });
  const gi = path.join(pasta, '.gitignore');
  if (!fs.existsSync(gi)) {
    fs.writeFileSync(gi, '# Gerado pelo Carcará: eventos e relatórios descrevem o projeto e ficam fora do Git.\n*\n');
  }
  return pasta;
}

export function arquivoEventos(raiz) {
  return path.join(raiz, '.carcara', 'eventos.jsonl');
}

/** Abre um registro para uma execução. Cada evento leva o id da execução para o monitor separar rodadas. */
export function criarRegistro(raiz, { aoEmitir } = {}) {
  const arquivo = path.join(pastaCarcara(raiz), 'eventos.jsonl');
  const execucao = crypto.randomBytes(4).toString('hex');
  return {
    arquivo,
    execucao,
    emitir(agente, tipo, dados = {}) {
      if (!TIPOS.includes(tipo)) throw new Error(`tipo de evento desconhecido: ${tipo}`);
      const ev = { ts: new Date().toISOString(), execucao, agente, tipo, ...dados };
      fs.appendFileSync(arquivo, JSON.stringify(ev) + '\n');
      if (aoEmitir) aoEmitir(ev);
      return ev;
    },
  };
}

/** Lê eventos a partir de um deslocamento em bytes. Devolve os eventos completos e o novo deslocamento. */
export function lerEventos(arquivo, desde = 0) {
  let tamanho;
  try {
    tamanho = fs.statSync(arquivo).size;
  } catch {
    return { eventos: [], posicao: 0 };
  }
  if (tamanho < desde) desde = 0; // arquivo foi truncado ou recriado
  if (tamanho === desde) return { eventos: [], posicao: desde };
  const fd = fs.openSync(arquivo, 'r');
  const buf = Buffer.alloc(tamanho - desde);
  fs.readSync(fd, buf, 0, buf.length, desde);
  fs.closeSync(fd);
  const texto = buf.toString('utf8');
  const ultimaQuebra = texto.lastIndexOf('\n');
  if (ultimaQuebra === -1) return { eventos: [], posicao: desde }; // linha ainda incompleta
  const eventos = [];
  for (const linha of texto.slice(0, ultimaQuebra).split('\n')) {
    if (!linha.trim()) continue;
    try {
      eventos.push(JSON.parse(linha));
    } catch {
      // linha corrompida: ignora em vez de derrubar o monitor
    }
  }
  return { eventos, posicao: desde + Buffer.byteLength(texto.slice(0, ultimaQuebra + 1)) };
}

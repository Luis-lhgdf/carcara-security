// Relatório em Markdown em .carcara/relatorios/ (fora do Git: a pasta .carcara tem .gitignore próprio).

import fs from 'node:fs';
import path from 'node:path';
import { pastaCarcara } from './eventos.mjs';
import { textoCobertura } from './ferramentas.mjs';

function esc(t) {
  return String(t ?? '').replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
}

export function montarRelatorio({ projeto, resultado, ia, versao, data = new Date() }) {
  const { achados, avisos, inventario, contagem, fonte } = resultado;
  const dia = data.toISOString().slice(0, 10);
  const l = [];
  l.push(`# Carcará — CVEs das libs — ${projeto} — ${dia}`);
  l.push('');
  l.push(`> Gerado por carcara ${versao} em ${data.toISOString()}. Casamento de versão: **${fonte}** (determinístico).`);
  l.push('> Este arquivo descreve o projeto: não versione, não cole em issue ou PR público.');
  if (!ia) l.push('> Nenhuma IA detectada: relatório sem a camada explicativa. Rode a skill `/carcara-security` no Claude Code para a análise completa.');
  l.push('');
  l.push('## Resumo');
  l.push('');
  if (resultado.inventario?.semPacotes) {
    l.push('> **Atenção: nenhuma biblioteca foi lida.** Os números abaixo não cobrem as dependências do projeto. Liste as bibliotecas com versão (requirements.txt, package-lock.json…) ou rode com `--stack "pacote 1.2.3"`.');
    l.push('');
  }
  l.push('| Prioridade | Quantos | Significado |');
  l.push('|---|---|---|');
  l.push(`| P0 | ${contagem.P0} | agora: explorada ativamente (KEV), pacote malicioso ou crítica com EPSS alto |`);
  l.push(`| P1 | ${contagem.P1} | próximo ciclo: alta/crítica, EPSS ≥ 10% ou componente fora de suporte |`);
  l.push(`| P2 | ${contagem.P2} | backlog: média/baixa, patch atrasado, suporte acabando |`);
  l.push('');

  for (const p of ['P0', 'P1', 'P2']) {
    const lista = achados.filter((a) => a.prioridade === p);
    if (!lista.length) continue;
    l.push(`## ${p}`);
    l.push('');
    l.push('| ID | Componente | Em uso | Correção | Motivo | Onde | Item |');
    l.push('|---|---|---|---|---|---|---|');
    for (const a of lista) {
      const comp = a.pacote ? `${a.pacote} (${a.ecossistema})` : a.titulo;
      const correcao = a.corrigida ? `atualizar para ${a.corrigida}` : a.correcao || 'sem versão corrigida publicada';
      const epss = a.epss ? ` · EPSS ${(a.epss.epss * 100).toFixed(1)}%` : '';
      l.push(`| [${esc(a.id)}](${a.link}) | ${esc(comp)} | ${esc(a.versao ?? '')} | ${esc(correcao)} | ${esc(a.motivo)}${epss} | \`${esc(a.origem)}\` | ${a.item} |`);
    }
    l.push('');
    const comTitulo = lista.filter((a) => a.pacote);
    if (comTitulo.length) {
      l.push('<details><summary>Descrição dos avisos</summary>');
      l.push('');
      for (const a of comTitulo) l.push(`- **${esc(a.id)}** (${a.ids.join(', ')}): ${esc(a.titulo)}`);
      l.push('');
      l.push('</details>');
      l.push('');
    }
  }

  if (avisos.length) {
    l.push('## Avisos');
    l.push('');
    for (const a of avisos) l.push(`- ${a}`);
    l.push('');
  }

  l.push('## Inventário');
  l.push('');
  if (inventario.lockfiles.length) {
    l.push('| Lockfile | Ecossistema | Leitor próprio |');
    l.push('|---|---|---|');
    for (const lf of inventario.lockfiles) l.push(`| \`${lf.caminho}\` | ${lf.ecossistema} | ${lf.leitorProprio ? 'sim' : 'só osv-scanner'} |`);
    l.push('');
  }
  if (inventario.componentes.length) {
    l.push('| Componente | Tipo | Versão | Onde |');
    l.push('|---|---|---|---|');
    for (const c of inventario.componentes) {
      const v = c.tipo === 'imagem' ? c.tag : c.versao;
      l.push(`| ${esc(c.nome)} | ${c.tipo}${c.piso ? ' (piso do manifesto)' : ''} | ${esc(v)} | \`${esc(c.origem)}\` |`);
    }
    l.push('');
  }

  if (resultado.cobertura?.length) {
    l.push('## Cobertura');
    l.push('');
    for (const t of textoCobertura(resultado.cobertura)) l.push(`- ${t}`);
    l.push('');
  }

  l.push('## Como foi decidido');
  l.push('');
  l.push('- Vulnerável ou não: OSV.dev (via osv-scanner ou API), nunca a IA.');
  l.push('- Exploração ativa: catálogo CISA KEV. Probabilidade de exploração: EPSS (FIRST).');
  l.push('- Fim de suporte e última correção: endoflife.date.');
  l.push('- Regras de prioridade: `lib/prioridade.mjs` no repositório do Carcará.');
  l.push('- Ainda não coberto nesta versão: CVEs do próprio runtime (PHP, Node, Nginx) fora do OSV, análise de código, pentest. Veja o checklist `SEC-*` e a skill.');
  l.push('');
  return l.join('\n');
}

export function gravarRelatorio(raiz, conteudo, data = new Date()) {
  const pasta = path.join(pastaCarcara(raiz), 'relatorios');
  fs.mkdirSync(pasta, { recursive: true });
  const nome = data.toISOString().slice(0, 16).replace('T', '-').replace(':', '') + '-cves.md';
  const arq = path.join(pasta, nome);
  fs.writeFileSync(arq, conteudo);
  return arq;
}

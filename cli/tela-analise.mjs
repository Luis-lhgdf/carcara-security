// Tela ao vivo da análise (`cves --tela`): abre o navegador e mostra os eventos reais da execução
// chegando, com as etapas, a barra de progresso, o log e, no fim, a contagem e o que corrigir.
// Feita para quando quem roda é um agente (Claude Code, Codex): a pessoa acompanha sem ver o terminal.

import { iniciarServidorLocal, abrirNavegador, pagina } from '../lib/servidor-local.mjs';
import { mascoteSvg } from './tela.mjs';
import { lerEventos } from '../lib/eventos.mjs';

const CSS = `
.etapas{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);gap:1px;background:var(--fio);border:1px solid var(--fio);border-radius:12px;overflow:hidden}
.etapa{background:var(--tela);padding:14px 16px}.etapa b{display:flex;align-items:center;gap:8px;font:600 12px var(--mono);letter-spacing:.08em;text-transform:uppercase;color:var(--apagado)}
.etapa b i{width:9px;height:9px;border:1px solid var(--fio);display:inline-block}.etapa small{display:block;color:var(--apagado);font-size:12.5px;margin-top:4px}
.etapa.ativa b{color:var(--tinta)}.etapa.ativa b i{background:var(--laranja);border-color:var(--laranja)}.etapa.feita b{color:var(--tinta2)}.etapa.feita b i{background:var(--tinta2);border-color:var(--tinta2)}
.barra{height:6px;background:var(--sup);border-radius:3px;overflow:hidden}.barra i{display:block;height:100%;width:0;background:var(--laranja);transition:width .4s ease}
.grade{display:grid;grid-template-columns:minmax(0,1.4fr) minmax(0,1fr);gap:16px}
.log{height:340px;overflow:auto;padding:14px 16px;font:12.5px/1.75 var(--mono)}.log p{margin:0;display:grid;grid-template-columns:88px minmax(0,1fr);gap:10px}
.log .t{color:var(--apagado);text-align:right}.log .aviso{color:var(--amarelo)}.log .bases{color:var(--ceu-t)}
.nums{padding:16px}.total{font:600 52px/1 var(--sans);letter-spacing:-.02em;margin:6px 0 14px}
.dist{display:flex;height:10px;gap:2px;margin-bottom:14px}.dist i{display:block;height:100%}
.p{display:grid;grid-template-columns:repeat(3,1fr);gap:10px}.p div{border-top:1px solid var(--fio);padding-top:8px}.p span{font:600 11px var(--mono);padding:2px 6px;border:1px solid}
.p strong{display:block;font-size:26px;margin-top:6px;font-variant-numeric:tabular-nums}
.P0{background:var(--laranja);color:#000;border-color:var(--laranja)!important}.P1{color:var(--laranja-t);border-color:#5A2A12!important}.P2{color:var(--tinta2);border-color:#3a3330!important}
.lista{padding:6px 16px 14px}.lista table{width:100%;border-collapse:collapse;font-size:13.5px}.lista td{padding:9px 10px 9px 0;border-bottom:1px solid var(--fio);vertical-align:top}
.lista td.m{font-family:var(--mono);font-size:12.5px}.lista .corr{color:var(--verde);font-family:var(--mono);white-space:nowrap}
.alerta{border:1px solid #5a4a1a;background:#1d1708;color:var(--amarelo);border-radius:10px;padding:12px 14px;font-size:14px}
.rodape{color:var(--apagado);font-size:13px}.rodape code{color:var(--tinta2);font-family:var(--mono);font-size:12.5px;word-break:break-all}
@media (max-width:760px){.grade{grid-template-columns:1fr}.etapas{grid-auto-flow:row;grid-template-columns:repeat(2,1fr)}}
.lista .ori{color:var(--apagado);font:11.5px var(--mono)}
@media (prefers-reduced-motion:reduce){.barra i{transition:none}}`;

const CORPO = (projeto, completa = false) => `
<div class="wrap" data-modo="${completa ? 'completa' : 'simples'}">
  <div class="topo"><div class="disco">${mascoteSvg()}</div><div><h1>${completa ? 'Auditoria de segurança' : 'Análise de vulnerabilidades'}</h1><p class="sub" id="sub">${projeto} · em andamento</p></div></div>
  <div class="barra" aria-hidden="true"><i id="progresso"></i></div>
  <div class="etapas" id="etapas">
    <div class="etapa" data-e="inventario"><b><i></i>Inventário</b><small>versões exatas do projeto</small></div>
    <div class="etapa" data-e="consulta"><b><i></i>Consulta</b><small>OSV, endoflife.date</small></div>
    <div class="etapa" data-e="prioridade"><b><i></i>Prioridade</b><small>CISA KEV e EPSS</small></div>
    ${completa ? '<div class="etapa" data-e="checklist"><b><i></i>Checklist</b><small>202 itens e o código, pela IA</small></div>' : ''}
    <div class="etapa" data-e="relatorio"><b><i></i>Relatório</b><small>fora do Git</small></div>
  </div>
  <div id="alerta"></div>
  <div class="grade">
    <div class="cartao"><p class="rot" style="padding:14px 16px 0;margin:0">O que está acontecendo</p><div class="log" id="log" aria-live="polite"></div></div>
    <div class="cartao nums"><p class="rot">Achados</p><div class="total" id="total">0</div>
      <div class="dist" aria-hidden="true"><i id="d0" style="background:var(--laranja);width:0"></i><i id="d1" style="background:var(--tinta2);width:0"></i><i id="d2" style="background:#3a3330;width:0"></i></div>
      <div class="p"><div><span class="P0">P0</span><strong id="n0">0</strong></div><div><span class="P1">P1</span><strong id="n1">0</strong></div><div><span class="P2">P2</span><strong id="n2">0</strong></div></div>
      <p class="sub" style="margin-top:12px">P0: corrigir agora · P1: próximo ciclo · P2: quando der</p>
    </div>
  </div>
  <div class="cartao lista" id="lista" hidden><p class="rot" style="margin-top:12px">O que corrigir primeiro</p><table><tbody id="linhas"></tbody></table></div>
  <p class="rodape" id="rodape"></p>
</div>`;

const SCRIPT = `
const COMPLETA=document.querySelector('.wrap').dataset.modo==='completa';
const ORDEM=COMPLETA?['inventario','consulta','prioridade','checklist','relatorio']:['inventario','consulta','prioridade','relatorio'];const vistos=new Map();let atual=-1,n=0,t0=null,tUltimo=null;const fila=[];let tocando=false;
const el=id=>document.getElementById(id);
function etapaDo(ev){if(ev.agente==='inventario')return 'inventario';if(ev.agente==='relatorio')return COMPLETA&&ev.escopo!=='auditoria'?'prioridade':'relatorio';if(ev.escopo==='auditoria'||ev.agente==='checklist'||ev.agente==='codigo')return 'checklist';if(/KEV|EPSS/.test(ev.mensagem||''))return 'prioridade';return 'consulta'}
function marcar(e){const i=ORDEM.indexOf(e);if(i<atual)return;atual=i;document.querySelectorAll('.etapa').forEach(d=>{const k=ORDEM.indexOf(d.dataset.e);d.classList.toggle('ativa',k===i);d.classList.toggle('feita',k<i)});el('progresso').style.width=Math.min(95,(i+1)*(88/ORDEM.length)+Math.min(n,10))+'%'}
function achadoAoVivo(ev){const k=(ev.id||'')+'|'+(ev.titulo||'');if(vistos.has(k))return;vistos.set(k,ev);const todos=[...vistos.values()];const c={P0:0,P1:0,P2:0};todos.forEach(a=>{if(c[a.prioridade]!==undefined)c[a.prioridade]++});
 ['P0','P1','P2'].forEach((p,i)=>el('n'+i).textContent=c[p]);const tot=c.P0+c.P1+c.P2;el('total').textContent=tot;['P0','P1','P2'].forEach((p,i)=>el('d'+i).style.width=(tot?c[p]/tot*100:0)+'%');
 const ord={P0:0,P1:1,P2:2};el('lista').hidden=false;el('linhas').innerHTML='';for(const a of todos.sort((x,y)=>ord[x.prioridade]-ord[y.prioridade]).slice(0,40)){const tr=document.createElement('tr');tr.innerHTML='<td><span class="'+a.prioridade+'" style="font:600 11px var(--mono);padding:2px 6px;border:1px solid">'+a.prioridade+'</span></td><td class="m"></td><td></td><td class="corr"></td>';tr.children[1].textContent=a.id||'';const o=document.createElement('div');o.className='ori';o.textContent=a.escopo==='auditoria'?'checklist / código':'bibliotecas';tr.children[1].appendChild(o);tr.children[2].textContent=a.titulo||'';tr.children[3].textContent=a.correcao?'→ '+a.correcao:'';el('linhas').appendChild(tr)}}
function enfileirar(item){fila.push(item);if(!tocando)tocar()}
function tocar(){const item=fila.shift();if(!item){tocando=false;return}tocando=true;item.ev?linha(item.ev):fim(item.resumo);setTimeout(tocar,item.ev?180:0)}
function linha(ev){if(ev.tipo==='achado'){if(COMPLETA){achadoAoVivo(ev);marcar(etapaDo(ev))}return}n++;const ts=Date.parse(ev.ts);if(t0===null)t0=ts;tUltimo=ts;const p=document.createElement('p');const s=((ts-t0)/1000).toFixed(3).replace('.',',')+' s';const aviso=ev.tipo==='aviso';const bases=/OSV|KEV|EPSS|endoflife/.test(ev.mensagem||'');p.innerHTML='<span class="t">'+s+'</span><span class="'+(aviso?'aviso':bases?'bases':'')+'"></span>';p.lastChild.textContent=(aviso?'aviso: ':'')+(ev.mensagem||ev.tipo);el('log').appendChild(p);el('log').scrollTop=1e9;marcar(etapaDo(ev))}
function contar(alvo){const t=performance.now();const passo=a=>{const k=Math.min(1,(a-t)/900);['P0','P1','P2'].forEach((p,i)=>el('n'+i).textContent=Math.round(alvo[p]*k));const tot=alvo.P0+alvo.P1+alvo.P2;el('total').textContent=Math.round(tot*k);['P0','P1','P2'].forEach((p,i)=>el('d'+i).style.width=(tot?alvo[p]/tot*100*k:0)+'%');if(k<1)requestAnimationFrame(passo)};requestAnimationFrame(passo);setTimeout(()=>passo(t+1e4),1000)}
function fim(r){marcar('relatorio');el('progresso').style.width='100%';document.querySelectorAll('.etapa').forEach(d=>{d.classList.remove('ativa');d.classList.add('feita')});
 const seg=((tUltimo||0)-(t0||0))/1000;el('sub').textContent=r.projeto+' · concluída em '+(seg>90?Math.round(seg/60)+' min':seg.toFixed(1).replace('.',',')+' s');if(!COMPLETA)contar(r.contagem);
 if(r.semPacotes){el('alerta').innerHTML='<div class="alerta">Nenhuma biblioteca foi lida neste projeto: os números não cobrem as dependências. Liste as bibliotecas com versão (requirements.txt, package-lock.json…) ou rode com --stack "pacote 1.2.3".</div>'}
 if(!COMPLETA&&r.achados.length){el('lista').hidden=false;el('linhas').innerHTML='';for(const a of r.achados){const tr=document.createElement('tr');tr.innerHTML='<td><span class="'+a.prioridade+'" style="font:600 11px var(--mono);padding:2px 6px;border:1px solid">'+a.prioridade+'</span></td><td class="m"></td><td></td><td class="corr"></td>';tr.children[1].textContent=a.componente;tr.children[2].textContent=a.titulo;tr.children[3].textContent=a.correcao?'→ '+a.correcao:'';el('linhas').appendChild(tr)}}
 el('rodape').innerHTML='Relatório completo: <code></code>'+(r.atualizacao?' · <a href="'+r.atualizacao.link+'">Carcará '+r.atualizacao.versao+' disponível</a>':'')+'<br>Pode fechar esta aba. Não quer a tela? <code>npx carcara-security tela desligar</code>';el('rodape').querySelector('code').textContent=r.relatorio;
 api('/recebido',{method:'POST'}).catch(()=>{})}
const fonte=new EventSource('/eventos?chave='+CHAVE);
fonte.onmessage=m=>{const d=JSON.parse(m.data);if(d.tipo==='evento')enfileirar({ev:d.ev});else if(d.tipo==='fim'){fonte.close();enfileirar({resumo:d.resumo})}};
`;

/**
 * Abre a tela. Devolve { url, evento(ev), concluir(resumo), aguardar() }.
 * aguardar() resolve quando a página confirmou o resultado, ou quando ninguém abriu a página
 * (20 s) ou depois de 5 min no máximo: assim um agente que rodou o comando não fica preso.
 */
export async function abrirTelaAnalise({ projeto }) {
  const historico = [];
  let resumoFinal = null;
  let conectou = false;
  const abertaEm = Date.now();
  let confirmar;
  const confirmado = new Promise((r) => (confirmar = r));
  const srv = await iniciarServidorLocal({
    'GET /': (req, res) => {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
      res.end(pagina({ titulo: `Carcará · ${projeto}`, corpo: `<style>${CSS}</style>${CORPO(projeto)}`, script: SCRIPT }));
    },
    'GET /eventos': (req, res, ctx) => {
      conectou = true;
      ctx.sse(res);
      for (const d of historico) res.write(`data: ${JSON.stringify(d)}\n\n`);
      if (resumoFinal) res.write(`data: ${JSON.stringify({ tipo: 'fim', resumo: resumoFinal })}\n\n`);
    },
    'POST /recebido': (req, res, ctx) => {
      ctx.json(res, { ok: true });
      confirmar();
    },
  });
  abrirNavegador(srv.url);
  return {
    url: srv.url,
    /** Espera a página conectar (até `ms`), para a pessoa ver a análise desde o começo. */
    async esperarConexao(ms = 5000) {
      const fim = Date.now() + ms;
      while (srv.clientes() === 0 && Date.now() < fim) await new Promise((r) => setTimeout(r, 100));
    },
    evento(ev) {
      const d = { tipo: 'evento', ev: { ts: ev.ts, agente: ev.agente, tipo: ev.tipo, mensagem: ev.mensagem } };
      historico.push(d);
      srv.transmitir(d);
    },
    concluir(resumo) {
      resumoFinal = resumo;
      srv.transmitir({ tipo: 'fim', resumo });
    },
    async aguardar() {
      // ninguém abriu a página (sem navegador): dá ao navegador até 12 s desde que a tela abriu
      while (!conectou && Date.now() - abertaEm < 12e3) await new Promise((r) => setTimeout(r, 100));
      if (!conectou) return srv.fechar();
      const limite = new Promise((r) => setTimeout(r, 5 * 60e3).unref());
      const ninguem = new Promise((r) => {
        const t = setInterval(() => {
          if (srv.clientes() === 0) {
            clearInterval(t);
            r();
          }
        }, 20e3);
        t.unref(); // não segura o processo depois que a tela fecha
      });
      await Promise.race([confirmado, limite, ninguem]);
      await new Promise((r) => setTimeout(r, 300));
      await srv.fechar();
    },
  };
}

/**
 * Tela da auditoria completa (`carcara-security acompanhar`): em vez de receber os eventos da
 * própria execução, acompanha o arquivo .carcara/eventos.jsonl do projeto, onde escrevem a CLI
 * (bibliotecas) e a IA (checklist e código, pelo comando `evento`). Termina quando chega o evento
 * de fim da auditoria ({agente: "relatorio", tipo: "fim", escopo: "auditoria"}).
 *
 * Roda em segundo plano enquanto o agente trabalha. Fecha quando a página confirma o resultado,
 * quando ninguém está com ela aberta por 3 min, ou depois de 3 h no máximo.
 */
export async function abrirTelaAuditoria({ arquivo, projeto, intervaloMs = 400 }) {
  const historico = [];
  let resumoFinal = null;
  let confirmar;
  const confirmado = new Promise((r) => (confirmar = r));
  const achados = new Map();
  let relatorio = null;
  let conectou = false;

  const srv = await iniciarServidorLocal({
    'GET /': (req, res) => {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
      res.end(pagina({ titulo: `Carcará · auditoria · ${projeto}`, corpo: `<style>${CSS}</style>${CORPO(projeto, true)}`, script: SCRIPT }));
    },
    'GET /eventos': (req, res, ctx) => {
      conectou = true;
      ctx.sse(res);
      for (const d of historico) res.write(`data: ${JSON.stringify(d)}\n\n`);
      if (resumoFinal) res.write(`data: ${JSON.stringify({ tipo: 'fim', resumo: resumoFinal })}\n\n`);
    },
    'POST /recebido': (req, res, ctx) => {
      ctx.json(res, { ok: true });
      confirmar();
    },
  });

  // só o que for escrito daqui em diante: rodadas antigas do mesmo projeto não entram
  let { posicao } = lerEventos(arquivo, 0);
  const ler = () => {
    const r = lerEventos(arquivo, posicao);
    posicao = r.posicao;
    for (const ev of r.eventos) {
      const d = { tipo: 'evento', ev: { ts: ev.ts, agente: ev.agente, tipo: ev.tipo, mensagem: ev.mensagem, escopo: ev.escopo, prioridade: ev.prioridade, titulo: ev.titulo, id: ev.id, correcao: ev.correcao } };
      historico.push(d);
      srv.transmitir(d);
      if (ev.tipo === 'achado' && ev.prioridade) achados.set(`${ev.id || ''}|${ev.titulo || ''}`, ev);
      if (ev.relatorio) relatorio = ev.relatorio;
      if (ev.agente === 'relatorio' && ev.tipo === 'fim' && ev.escopo === 'auditoria' && !resumoFinal) {
        const contagem = { P0: 0, P1: 0, P2: 0 };
        for (const a of achados.values()) if (contagem[a.prioridade] !== undefined) contagem[a.prioridade]++;
        resumoFinal = { projeto, contagem, semPacotes: false, relatorio: relatorio || '(veja a conversa com o agente)', achados: [] };
        srv.transmitir({ tipo: 'fim', resumo: resumoFinal });
      }
    }
  };
  const relogio = setInterval(ler, intervaloMs);
  abrirNavegador(srv.url);

  return {
    url: srv.url,
    async aguardar() {
      for (let i = 0; i < 300 && !conectou; i++) await new Promise((r) => setTimeout(r, 100));
      if (!conectou) {
        clearInterval(relogio);
        return srv.fechar();
      }
      const limite = new Promise((r) => setTimeout(r, 3 * 3600e3).unref());
      let semNinguem = 0;
      const abandonada = new Promise((r) => {
        const t = setInterval(() => {
          semNinguem = srv.clientes() === 0 ? semNinguem + 1 : 0;
          if (semNinguem >= 9) {
            clearInterval(t);
            r();
          }
        }, 20e3);
        t.unref(); // não segura o processo depois que a tela fecha
      });
      await Promise.race([confirmado, limite, abandonada]);
      clearInterval(relogio);
      await new Promise((r) => setTimeout(r, 300));
      await srv.fechar();
    },
  };
}

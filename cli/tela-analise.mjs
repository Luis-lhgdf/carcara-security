// Tela ao vivo da análise (`cves --tela`): abre o navegador e mostra os eventos reais da execução
// chegando, com as etapas, a barra de progresso, o log e, no fim, a contagem e o que corrigir.
// Feita para quando quem roda é um agente (Claude Code, Codex): a pessoa acompanha sem ver o terminal.

import { iniciarServidorLocal, abrirNavegador, pagina } from '../lib/servidor-local.mjs';
import { mascoteSvg } from './tela.mjs';

const CSS = `
.etapas{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:1px;background:var(--fio);border:1px solid var(--fio);border-radius:12px;overflow:hidden}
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
@media (max-width:760px){.grade{grid-template-columns:1fr}.etapas{grid-template-columns:repeat(2,1fr)}}
@media (prefers-reduced-motion:reduce){.barra i{transition:none}}`;

const CORPO = (projeto) => `
<div class="wrap">
  <div class="topo"><div class="disco">${mascoteSvg()}</div><div><h1>Análise de vulnerabilidades</h1><p class="sub" id="sub">${projeto} · em andamento</p></div></div>
  <div class="barra" aria-hidden="true"><i id="progresso"></i></div>
  <div class="etapas" id="etapas">
    <div class="etapa" data-e="inventario"><b><i></i>Inventário</b><small>versões exatas do projeto</small></div>
    <div class="etapa" data-e="consulta"><b><i></i>Consulta</b><small>OSV, endoflife.date</small></div>
    <div class="etapa" data-e="prioridade"><b><i></i>Prioridade</b><small>CISA KEV e EPSS</small></div>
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
const ORDEM=['inventario','consulta','prioridade','relatorio'];let atual=-1,n=0,t0=null,tUltimo=null;const fila=[];let tocando=false;
const el=id=>document.getElementById(id);
function etapaDo(ev){if(ev.agente==='inventario')return 'inventario';if(ev.agente==='relatorio')return 'relatorio';if(/KEV|EPSS/.test(ev.mensagem||''))return 'prioridade';return 'consulta'}
function marcar(e){const i=ORDEM.indexOf(e);if(i<atual)return;atual=i;document.querySelectorAll('.etapa').forEach(d=>{const k=ORDEM.indexOf(d.dataset.e);d.classList.toggle('ativa',k===i);d.classList.toggle('feita',k<i)});el('progresso').style.width=Math.min(95,(i+1)*22+Math.min(n,10))+'%'}
function enfileirar(item){fila.push(item);if(!tocando)tocar()}
function tocar(){const item=fila.shift();if(!item){tocando=false;return}tocando=true;item.ev?linha(item.ev):fim(item.resumo);setTimeout(tocar,item.ev?180:0)}
function linha(ev){if(ev.tipo==='achado')return;n++;const ts=Date.parse(ev.ts);if(t0===null)t0=ts;tUltimo=ts;const p=document.createElement('p');const s=((ts-t0)/1000).toFixed(3).replace('.',',')+' s';const aviso=ev.tipo==='aviso';const bases=/OSV|KEV|EPSS|endoflife/.test(ev.mensagem||'');p.innerHTML='<span class="t">'+s+'</span><span class="'+(aviso?'aviso':bases?'bases':'')+'"></span>';p.lastChild.textContent=(aviso?'aviso: ':'')+(ev.mensagem||ev.tipo);el('log').appendChild(p);el('log').scrollTop=1e9;marcar(etapaDo(ev))}
function contar(alvo){const t=performance.now();const passo=a=>{const k=Math.min(1,(a-t)/900);['P0','P1','P2'].forEach((p,i)=>el('n'+i).textContent=Math.round(alvo[p]*k));const tot=alvo.P0+alvo.P1+alvo.P2;el('total').textContent=Math.round(tot*k);['P0','P1','P2'].forEach((p,i)=>el('d'+i).style.width=(tot?alvo[p]/tot*100*k:0)+'%');if(k<1)requestAnimationFrame(passo)};requestAnimationFrame(passo)}
function fim(r){marcar('relatorio');el('progresso').style.width='100%';document.querySelectorAll('.etapa').forEach(d=>{d.classList.remove('ativa');d.classList.add('feita')});
 el('sub').textContent=r.projeto+' · concluída em '+(((tUltimo||0)-(t0||0))/1000).toFixed(1).replace('.',',')+' s';contar(r.contagem);
 if(r.semPacotes){el('alerta').innerHTML='<div class="alerta">Nenhuma biblioteca foi lida neste projeto: os números não cobrem as dependências. Liste as bibliotecas com versão (requirements.txt, package-lock.json…) ou rode com --stack "pacote 1.2.3".</div>'}
 if(r.achados.length){el('lista').hidden=false;el('linhas').innerHTML='';for(const a of r.achados){const tr=document.createElement('tr');tr.innerHTML='<td><span class="'+a.prioridade+'" style="font:600 11px var(--mono);padding:2px 6px;border:1px solid">'+a.prioridade+'</span></td><td class="m"></td><td></td><td class="corr"></td>';tr.children[1].textContent=a.componente;tr.children[2].textContent=a.titulo;tr.children[3].textContent=a.correcao?'→ '+a.correcao:'';el('linhas').appendChild(tr)}}
 el('rodape').innerHTML='Relatório completo: <code></code>'+(r.atualizacao?' · <a href="'+r.atualizacao.link+'">Carcará '+r.atualizacao.versao+' disponível</a>':'')+'<br>Pode fechar esta aba.';el('rodape').querySelector('code').textContent=r.relatorio;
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
  let confirmar;
  const confirmado = new Promise((r) => (confirmar = r));
  const srv = await iniciarServidorLocal({
    'GET /': (req, res) => {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
      res.end(pagina({ titulo: `Carcará · ${projeto}`, corpo: `<style>${CSS}</style>${CORPO(projeto)}`, script: SCRIPT }));
    },
    'GET /eventos': (req, res, ctx) => {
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
      const limite = new Promise((r) => setTimeout(r, 5 * 60e3));
      const ninguem = new Promise((r) => {
        const t = setInterval(() => {
          if (srv.clientes() === 0) {
            clearInterval(t);
            r();
          }
        }, 20e3);
      });
      await Promise.race([confirmado, limite, ninguem]);
      await new Promise((r) => setTimeout(r, 300));
      await srv.fechar();
    },
  };
}

// Tela ao vivo da análise (`cves --tela`): abre o navegador e mostra os eventos reais da execução
// chegando, com as etapas, a barra de progresso, o log e, no fim, a contagem e o que corrigir.
// Feita para quando quem roda é um agente (Claude Code, Codex): a pessoa acompanha sem ver o terminal.

import { iniciarServidorLocal, abrirNavegador, pagina } from '../lib/servidor-local.mjs';
import { mascoteSvg } from './tela.mjs';
import fs from 'node:fs';
import { lerEventos } from '../lib/eventos.mjs';

const campos = (ev) => ({ ts: ev.ts, etapa: ev.etapa, agente: ev.agente, tipo: ev.tipo, mensagem: ev.mensagem, escopo: ev.escopo, frente: ev.frente, prioridade: ev.prioridade, titulo: ev.titulo, id: ev.id, correcao: ev.correcao });

/** Texto do relatório para a página mostrar (até 400 KB). */
function lerRelatorio(arq) {
  try {
    return fs.statSync(arq).size <= 400e3 ? fs.readFileSync(arq, 'utf8') : null;
  } catch {
    return null;
  }
}

const CSS = `
[hidden]{display:none!important}
.topo{justify-content:space-between;flex-wrap:wrap}.marca{display:flex;align-items:center;gap:14px;min-width:0}
.pilula{display:inline-flex;align-items:center;gap:8px;font:600 12px var(--mono);padding:7px 12px;border-radius:999px;border:1px solid var(--fio);color:var(--tinta2);white-space:nowrap}
.pilula.ok{color:var(--verde);border-color:#2F4A2E;background:#0E170D}
.gira{width:11px;height:11px;border:2px solid var(--fio);border-top-color:var(--laranja);border-radius:50%;display:inline-block;flex-shrink:0;animation:gira .8s linear infinite}
@keyframes gira{to{transform:rotate(360deg)}}
.barra{height:6px;background:var(--sup);border-radius:3px;overflow:hidden}.barra i{display:block;height:100%;width:0;background:var(--laranja);transition:width .4s ease}
.barra.indet i{width:28%;animation:indet 1.3s ease-in-out infinite}@keyframes indet{0%{margin-left:-28%}100%{margin-left:100%}}
.barra.ok i{background:var(--verde)}
.etapas{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);gap:1px;background:var(--fio);border:1px solid var(--fio);border-radius:12px;overflow:hidden}
.etapa{background:var(--tela);padding:14px 16px;transition:background .3s}
.etapa b{display:flex;align-items:center;gap:8px;font:600 12px var(--mono);letter-spacing:.08em;text-transform:uppercase;color:var(--apagado)}
.etapa .ic{width:14px;height:14px;display:inline-grid;place-items:center;flex-shrink:0}.etapa .ic::before{content:"";width:9px;height:9px;border:1px solid var(--fio)}
.etapa small{display:block;color:var(--apagado);font-size:12.5px;margin-top:4px}.etapa .tempo{display:block;font:12px var(--mono);margin-top:6px;color:var(--apagado);min-height:18px}
.etapa.ativa{background:var(--laranja-f)}.etapa.ativa b{color:var(--tinta)}.etapa.ativa .ic::before{display:none}.etapa.ativa .tempo{color:var(--laranja-t)}
.etapa.feita b{color:var(--tinta2)}.etapa.feita .ic::before{content:"✓";border:0;width:auto;height:auto;color:var(--verde);font:700 13px var(--sans)}.etapa.feita .tempo{color:var(--verde)}
.concluido{border:1px solid #2F4A2E;background:#0C150B;border-radius:12px;padding:18px 20px;display:grid;gap:12px}
.concluido h2{margin:0;font-size:21px;font-weight:600;display:flex;align-items:center;gap:10px}.concluido h2 .v{color:var(--verde);font-size:22px}
.concluido p{margin:0;color:var(--tinta2);font-size:14.5px}.concluido .nota{color:var(--apagado);font-size:13.5px}.concluido .nota code{color:var(--ceu-t);font-family:var(--mono)}
.cob{border-top:1px solid #2F4A2E;padding-top:12px;display:grid;gap:6px;font-size:13.5px}.cob b{font-size:12px;font-family:var(--mono);letter-spacing:.1em;text-transform:uppercase;color:var(--apagado)}.cob .u{color:var(--verde)}.cob .f{color:var(--amarelo)}.cob code{font-family:var(--mono);font-size:12.5px;color:var(--ceu-t);word-break:break-all}
.botoes{display:flex;gap:8px;flex-wrap:wrap}.botao{font:600 13.5px var(--sans);border-radius:999px;padding:9px 16px;cursor:pointer;border:1px solid var(--fio);background:none;color:var(--tinta)}
.botao.prim{background:var(--tinta);color:#000;border-color:var(--tinta)}.botao:hover{border-color:var(--apagado)}.botao.prim:hover{background:#fff}
.relatorio{border:1px solid var(--fio);border-radius:12px;background:var(--tela);padding:8px 22px 18px;max-height:70vh;overflow:auto;font-size:14.5px;line-height:1.6}
.relatorio h1,.relatorio h2,.relatorio h3,.relatorio h4{margin:18px 0 8px;line-height:1.3}.relatorio h1{font-size:22px}.relatorio h2{font-size:18px;border-bottom:1px solid var(--fio);padding-bottom:6px}.relatorio h3{font-size:16px}
.relatorio table{border-collapse:collapse;width:100%;font-size:13px;margin:8px 0;display:block;overflow-x:auto}.relatorio td,.relatorio th{border:1px solid var(--fio);padding:6px 8px;text-align:left;vertical-align:top}.relatorio th{background:var(--sup)}
.relatorio code{font-family:var(--mono);font-size:12.5px;background:var(--sup);padding:1px 5px;border-radius:4px}.relatorio pre{background:var(--sup);padding:12px;border-radius:8px;overflow:auto}.relatorio pre code{background:none;padding:0}
.relatorio blockquote{margin:8px 0;padding:6px 12px;border-left:3px solid var(--ceu);color:var(--tinta2)}.relatorio a{color:var(--ceu-t)}
.frentes{padding:16px}.frentes .cab{display:flex;justify-content:space-between;align-items:baseline;gap:10px;flex-wrap:wrap;margin-bottom:12px}
.frentes .cab b{font-size:15px}.cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:10px}
.card{border:1px solid var(--fio);border-radius:10px;background:var(--sup);padding:12px 14px;display:grid;gap:6px;min-width:0}
.card .n{display:flex;align-items:center;gap:8px;font:600 13.5px var(--sans)}.card .n .ok{color:var(--verde)}
.card .m{color:var(--tinta2);font-size:13px;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;min-height:2.6em}
.card .r{display:flex;gap:10px;font:12px var(--mono);color:var(--apagado)}
.card.feito{opacity:.75}
.grade{display:grid;grid-template-columns:minmax(0,1.4fr) minmax(0,1fr);gap:16px}
.log{height:340px;overflow:auto;padding:14px 16px;font:12.5px/1.75 var(--mono)}.log p{margin:0;display:grid;grid-template-columns:88px minmax(0,1fr);gap:10px}
.log .t{color:var(--apagado);text-align:right}.log .aviso{color:var(--amarelo)}.log .bases{color:var(--ceu-t)}.log .fr{color:var(--laranja-t)}
.esperando{display:flex;align-items:center;gap:10px;padding:10px 16px;border-top:1px solid var(--fio);color:var(--apagado);font-size:13px}
.nums{padding:16px}.total{font:600 52px/1 var(--sans);letter-spacing:-.02em;margin:6px 0 14px;font-variant-numeric:tabular-nums;display:inline-block}
.pop{animation:pop .35s ease}@keyframes pop{50%{transform:scale(1.18)}}
.dist{display:flex;height:10px;gap:2px;margin-bottom:14px}.dist i{display:block;height:100%;transition:width .3s}
.p{display:grid;grid-template-columns:repeat(3,1fr);gap:10px}.p div{border-top:1px solid var(--fio);padding-top:8px}.p span{font:600 11px var(--mono);padding:2px 6px;border:1px solid}
.p strong{display:block;font-size:26px;margin-top:6px;font-variant-numeric:tabular-nums}
.P0{background:var(--laranja);color:#000;border-color:var(--laranja)!important}.P1{color:var(--laranja-t);border-color:#5A2A12!important}.P2{color:var(--tinta2);border-color:#3a3330!important}
.lista{padding:6px 16px 14px}.lista table{width:100%;border-collapse:collapse;font-size:13.5px}.lista td{padding:9px 10px 9px 0;border-bottom:1px solid var(--fio);vertical-align:top}
.lista td.m{font-family:var(--mono);font-size:12.5px}.lista .corr{color:var(--verde);font-family:var(--mono)}.lista .ori{color:var(--apagado);font:11.5px var(--mono)}
.alerta{border:1px solid #5a4a1a;background:#1d1708;color:var(--amarelo);border-radius:10px;padding:12px 14px;font-size:14px}
.rodape{color:var(--apagado);font-size:13px}.rodape code{color:var(--tinta2);font-family:var(--mono);font-size:12.5px;word-break:break-all}
@media (max-width:760px){.grade{grid-template-columns:1fr}.etapas{grid-auto-flow:row;grid-template-columns:repeat(2,1fr)}}
@media (prefers-reduced-motion:reduce){.barra i,.dist i{transition:none}.gira,.barra.indet i,.pop{animation:none}}`;

const ETAPAS_PENTEST = [
  ['alvo', 'Alvo', 'o site e a página de erro'],
  ['transporte', 'Transporte', 'HTTPS, TLS, certificado'],
  ['cabecalhos', 'Cabeçalhos', 'segurança, cookies, CORS'],
  ['exposicao', 'Exposição', 'arquivos que não deviam estar públicos'],
  ['versoes', 'Versões', 'falhas conhecidas no que está exposto'],
  ['relatorio', 'Relatório', 'fora do Git'],
];
const TITULOS = { simples: 'Verificação das bibliotecas', completa: 'Auditoria de segurança', pentest: 'Pentest' };

const CORPO = (projeto, modoOuCompleta = false) => {
  const modo = modoOuCompleta === true ? 'completa' : modoOuCompleta || 'simples';
  const completa = modo === 'completa';
  const etapas = modo === 'pentest' ? ETAPAS_PENTEST.map(([id, nome, desc]) => `<div class="etapa" data-e="${id}"><b><span class="ic"></span>${nome}</b><small>${desc}</small><span class="tempo"></span></div>`).join('') : null;
  return `
<div class="wrap" data-modo="${modo}">
  <div class="topo"><div class="marca"><div class="disco">${mascoteSvg()}</div><div><h1>${TITULOS[modo]}</h1><p class="sub" id="sub">${projeto}</p></div></div>
    <span class="pilula" id="estado"><i class="gira"></i><span id="estado-t">preparando…</span></span></div>
  <div class="concluido" id="concluido" hidden>
    <h2><span class="v">✓</span><span id="c-titulo"></span></h2>
    <p id="c-resumo"></p>
    <div class="botoes"><button class="botao prim" type="button" id="b-ver">Ver relatório</button><button class="botao" type="button" id="b-copiar">Copiar caminho</button><button class="botao" type="button" id="b-baixar">Baixar .md</button></div>
    <p class="nota" id="c-nota"></p>
    <div class="cob" id="c-cob" hidden></div>
  </div>
  <div class="relatorio" id="relatorio" hidden></div>
  <div class="barra indet" id="barra" aria-hidden="true"><i id="progresso"></i></div>
  <div class="etapas" id="etapas">${etapas ?? `
    <div class="etapa" data-e="inventario"><b><span class="ic"></span>Inventário</b><small>versões exatas do projeto</small><span class="tempo"></span></div>
    <div class="etapa" data-e="consulta"><b><span class="ic"></span>Consulta</b><small>OSV, endoflife.date</small><span class="tempo"></span></div>
    <div class="etapa" data-e="prioridade"><b><span class="ic"></span>Prioridade</b><small>CISA KEV e EPSS</small><span class="tempo"></span></div>
    ${completa ? '<div class="etapa" data-e="checklist"><b><span class="ic"></span>Checklist</b><small>202 itens e o código, pela IA</small><span class="tempo"></span></div>' : ''}
    <div class="etapa" data-e="relatorio"><b><span class="ic"></span>Relatório</b><small>fora do Git</small><span class="tempo"></span></div>`}
  </div>
  <div id="alerta"></div>
  <div class="cartao frentes" id="frentes" hidden><div class="cab"><b id="f-titulo"></b><span class="sub">cada agente percorre uma parte do checklist</span></div><div class="cards" id="cards"></div></div>
  <div class="grade">
    <div class="cartao"><p class="rot" style="padding:14px 16px 0;margin:0">O que está acontecendo</p><div class="log" id="log" aria-live="polite"></div>
      <div class="esperando" id="esperando"><i class="gira"></i><span id="esperando-t">Abrindo o Carcará…</span></div></div>
    <div class="cartao nums"><p class="rot">Achados</p><div class="total" id="total">0</div>
      <div class="dist" aria-hidden="true"><i id="d0" style="background:var(--laranja);width:0"></i><i id="d1" style="background:var(--tinta2);width:0"></i><i id="d2" style="background:#3a3330;width:0"></i></div>
      <div class="p"><div><span class="P0">P0</span><strong id="n0">0</strong></div><div><span class="P1">P1</span><strong id="n1">0</strong></div><div><span class="P2">P2</span><strong id="n2">0</strong></div></div>
      <p class="sub" style="margin-top:12px">P0: corrigir agora · P1: próximo ciclo · P2: quando der</p>
    </div>
  </div>
  <div class="cartao lista" id="lista" hidden><p class="rot" style="margin-top:12px">O que corrigir primeiro</p><table><tbody id="linhas"></tbody></table></div>
  <p class="rodape" id="rodape">Só no seu computador. Não quer a tela? <code>npx carcara-security tela desligar</code></p>
</div>`;
};

// roda no navegador; String.raw evita escapar as barras das expressões regulares
const SCRIPT = String.raw`
const MODO=document.querySelector('.wrap').dataset.modo;const COMPLETA=MODO==='completa';
const ORDEM=MODO==='pentest'?['alvo','transporte','cabecalhos','exposicao','versoes','relatorio']:COMPLETA?['inventario','consulta','prioridade','checklist','relatorio']:['inventario','consulta','prioridade','relatorio'];
const el=id=>document.getElementById(id);
const fmt=s=>{s=Math.max(0,s);return s<60?s.toFixed(s<10?1:0).replace('.',',')+' s':Math.floor(s/60)+' min '+String(Math.floor(s%60)).padStart(2,'0')+' s'};
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const vistos=new Map(),frentes=new Map(),inicioEtapa={},fimEtapa={};
let atual=-1,t0=null,tUlt=null,ultimoLocal=Date.now(),abertoLocal=Date.now(),acabou=false,resumo=null;const fila=[];let tocando=false;
// "agora" no relógio dos eventos: o último evento mais o tempo desde que ele chegou
const agoraEv=()=>tUlt===null?null:tUlt+(Date.now()-ultimoLocal);
function etapaDo(ev){if(ev.etapa&&ORDEM.includes(ev.etapa))return ev.etapa;if(ev.agente==='inventario')return 'inventario';if(ev.agente==='relatorio')return COMPLETA&&ev.escopo!=='auditoria'?'prioridade':'relatorio';if(ev.escopo==='auditoria'||ev.frente||ev.agente==='checklist'||ev.agente==='codigo')return 'checklist';if(/KEV|EPSS/.test(ev.mensagem||''))return 'prioridade';return 'consulta'}
function marcar(e,ts){const i=ORDEM.indexOf(e);if(i<0||i<atual)return;
 if(i>atual){for(let k=Math.max(0,atual);k<i;k++){const n=ORDEM[k];if(inicioEtapa[n]===undefined)inicioEtapa[n]=ts;if(fimEtapa[n]===undefined)fimEtapa[n]=ts}if(inicioEtapa[e]===undefined)inicioEtapa[e]=ts;atual=i}
 desenharEtapas();el('barra').classList.remove('indet');el('progresso').style.width=Math.min(95,(atual+1)*(92/ORDEM.length))+'%'}
function desenharEtapas(){document.querySelectorAll('.etapa').forEach(d=>{const n=d.dataset.e,k=ORDEM.indexOf(n),ativa=k===atual&&!acabou,feita=k<atual||acabou;
 d.classList.toggle('ativa',ativa);d.classList.toggle('feita',feita);d.querySelector('.ic').innerHTML=ativa?'<i class="gira"></i>':'';
 const t=d.querySelector('.tempo');if(feita&&inicioEtapa[n]!==undefined)t.textContent='concluída · '+fmt(((fimEtapa[n]??tUlt)-inicioEtapa[n])/1000);else if(feita)t.textContent='concluída';else if(ativa&&inicioEtapa[n]!==undefined)t.textContent='em andamento · '+fmt((agoraEv()-inicioEtapa[n])/1000);else t.textContent=''})}
function pintar(c){const tot=c.P0+c.P1+c.P2;const a=el('total');if(a.textContent!==String(tot)){a.textContent=tot;a.classList.remove('pop');void a.offsetWidth;a.classList.add('pop')}
 ['P0','P1','P2'].forEach((p,i)=>{el('n'+i).textContent=c[p];el('d'+i).style.width=(tot?c[p]/tot*100:0)+'%'})}
function contar(){const c={P0:0,P1:0,P2:0};vistos.forEach(a=>{if(c[a.prioridade]!==undefined)c[a.prioridade]++});pintar(c)}
function linhaAchado(a){const tr=document.createElement('tr');tr.innerHTML='<td><span class="'+esc(a.prioridade)+'" style="font:600 11px var(--mono);padding:2px 6px;border:1px solid">'+esc(a.prioridade)+'</span></td><td class="m"></td><td></td><td class="corr"></td>';
 tr.children[1].textContent=a.componente||a.id||'';if(COMPLETA){const o=document.createElement('div');o.className='ori';o.textContent=a.frente?a.frente:a.escopo==='auditoria'?'checklist / código':'bibliotecas';tr.children[1].appendChild(o)}
 tr.children[2].textContent=a.titulo||'';tr.children[3].textContent=a.correcao?'→ '+a.correcao:'';return tr}
function listar(arr){const ord={P0:0,P1:1,P2:2};el('lista').hidden=!arr.length;el('linhas').innerHTML='';arr.slice().sort((x,y)=>ord[x.prioridade]-ord[y.prioridade]).slice(0,60).forEach(a=>el('linhas').appendChild(linhaAchado(a)))}
function achado(ev){const k=(ev.id||'')+'|'+(ev.titulo||'');if(vistos.has(k))return;vistos.set(k,ev);contar();listar([...vistos.values()])}
function frente(ev){if(!ev.frente)return;const ts=Date.parse(ev.ts);const f=frentes.get(ev.frente)||{nome:ev.frente,estado:'trabalhando',msg:'',achados:0,inicio:ts,fim:null};
 if(ev.tipo==='fim'){f.estado='concluída';f.fim=ts;if(ev.mensagem)f.msg=ev.mensagem}else{if(f.estado!=='concluída')f.estado='trabalhando';if(ev.tipo==='achado')f.achados++;else if(ev.mensagem)f.msg=ev.mensagem}
 frentes.set(ev.frente,f);cards()}
function cards(){if(!frentes.size)return;el('frentes').hidden=false;const fs=[...frentes.values()],ativos=fs.filter(f=>f.estado==='trabalhando').length;
 el('f-titulo').textContent=acabou||!ativos?(fs.length===1?'1 agente: frente concluída':fs.length+' agentes: todas as frentes concluídas'):ativos+(ativos===1?' agente trabalhando':' agentes trabalhando')+' de '+fs.length;
 el('cards').innerHTML=fs.map(f=>'<div class="card'+(f.estado==='concluída'?' feito':'')+'"><div class="n">'+(f.estado==='concluída'?'<span class="ok">✓</span>':'<i class="gira"></i>')+esc(f.nome)+'</div><div class="m">'+esc(f.msg||'começando…')+'</div><div class="r"><span>'+f.achados+(f.achados===1?' achado':' achados')+'</span><span>'+fmt(((f.fim??agoraEv())-f.inicio)/1000)+'</span></div></div>').join('')}
function enfileirar(item){fila.push(item);if(!tocando)tocar()}
// a primeira rodada (bibliotecas) chega toda de uma vez: toca em ritmo de leitura; depois, na hora
function tocar(){const item=fila.shift();if(!item){tocando=false;return}tocando=true;item.ev?evento(item.ev):fim(item.resumo);setTimeout(tocar,item.ev?(fila.length>40?40:160):0)}
function evento(ev){if(COMPLETA&&ev.agente==='pentest'&&!ev.frente)ev.frente='pentest do site';if(COMPLETA&&ev.agente==='relatorio'&&ev.etapa==='relatorio'&&ev.escopo!=='auditoria')return;const ts=Date.parse(ev.ts);if(t0===null)t0=ts;tUlt=ts;ultimoLocal=Date.now();frente(ev);marcar(etapaDo(ev),ts);if(ev.tipo==='achado')return achado(ev);
 const p=document.createElement('p');const aviso=ev.tipo==='aviso';const bases=/OSV|KEV|EPSS|endoflife/.test(ev.mensagem||'');
 p.innerHTML='<span class="t">'+fmt((ts-t0)/1000)+'</span><span class="'+(aviso?'aviso':ev.frente?'fr':bases?'bases':'')+'"></span>';
 p.lastChild.textContent=(ev.frente?'['+ev.frente+'] ':'')+(aviso?'aviso: ':'')+(ev.mensagem||(ev.tipo==='fim'?'frente concluída':ev.tipo==='inicio'?'começou':ev.tipo));el('log').appendChild(p);el('log').scrollTop=1e9}
function relogio(){if(acabou)return;const parado=(Date.now()-ultimoLocal)/1000;const total=t0===null?(Date.now()-abertoLocal)/1000:(agoraEv()-t0)/1000;
 el('estado-t').textContent=(t0===null?'preparando':'em andamento')+' · '+fmt(total);
 const naIa=COMPLETA&&atual>=ORDEM.indexOf('checklist');const ativos=[...frentes.values()].filter(f=>f.estado==='trabalhando').length;
 el('esperando-t').textContent=t0===null?'Abrindo o Carcará e lendo o projeto… '+fmt(total):naIa?(ativos?ativos+(ativos===1?' agente trabalhando':' agentes trabalhando'):'A IA está trabalhando')+' · '+fmt(parado)+' desde a última novidade':'Trabalhando… '+fmt(total);
 desenharEtapas();cards()}
setInterval(relogio,1000);relogio();
function md(t){const L=String(t).replace(/\r/g,'').split('\n');let h='',i=0;
 const inl=s=>esc(s).replace(/\`([^\`]+)\`/g,'<code>$1</code>').replace(/\*\*([^*]+)\*\*/g,'<b>$1</b>').replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g,'<a href="$2" target="_blank" rel="noopener">$1</a>');
 const item=/^\s*([-*]|\d+\.)\s+/;
 while(i<L.length){const l=L[i];
  if(/^\`\`\`/.test(l)){let c='';i++;while(i<L.length&&!/^\`\`\`/.test(L[i]))c+=esc(L[i++])+'\n';i++;h+='<pre><code>'+c+'</code></pre>';continue}
  const m=l.match(/^(#{1,4})\s+(.*)/);if(m){h+='<h'+m[1].length+'>'+inl(m[2])+'</h'+m[1].length+'>';i++;continue}
  if(/^\|/.test(l)){const rows=[];while(i<L.length&&/^\|/.test(L[i]))rows.push(L[i++]);const cel=r=>r.replace(/^\||\|$/g,'').split('|').map(c=>c.trim());let tb='<table>';
   rows.forEach((r,k)=>{if(/^\|?\s*:?-{2,}/.test(r))return;const tag=k===0?'th':'td';tb+='<tr>'+cel(r).map(c=>'<'+tag+'>'+inl(c)+'</'+tag+'>').join('')+'</tr>'});h+=tb+'</table>';continue}
  if(item.test(l)){h+='<ul>';while(i<L.length&&item.test(L[i]))h+='<li>'+inl(L[i++].replace(item,''))+'</li>';h+='</ul>';continue}
  if(/^>/.test(l)){h+='<blockquote>'+inl(l.replace(/^>\s?/,''))+'</blockquote>';i++;continue}
  if(l.trim()){let p=l;i++;while(i<L.length&&L[i].trim()&&!/^(#|\||\`\`\`|>)/.test(L[i])&&!item.test(L[i]))p+=' '+L[i++];h+='<p>'+inl(p)+'</p>';continue}
  i++}
 return h}
function fim(r){acabou=true;resumo=r;const tFim=tUlt??Date.now();ORDEM.forEach(n=>{if(inicioEtapa[n]===undefined)inicioEtapa[n]=tFim;if(fimEtapa[n]===undefined)fimEtapa[n]=tFim});atual=ORDEM.length-1;desenharEtapas();
 el('barra').classList.remove('indet');el('barra').classList.add('ok');el('progresso').style.width='100%';
 if(!COMPLETA&&r.achados)listar(r.achados);pintar(r.contagem);
 const seg=t0===null?0:(tFim-t0)/1000,tot=r.contagem.P0+r.contagem.P1+r.contagem.P2;
 el('estado').className='pilula ok';el('estado').textContent='✓ concluída · '+fmt(seg);el('esperando').hidden=true;
 el('c-titulo').textContent=MODO==='pentest'?'Pentest concluído':COMPLETA?'Auditoria concluída':'Bibliotecas verificadas';
 el('c-resumo').textContent=(tot?tot+(tot===1?' achado':' achados')+': '+r.contagem.P0+' P0, '+r.contagem.P1+' P1, '+r.contagem.P2+' P2.':'Nenhuma falha encontrada.')+' Levou '+fmt(seg)+'.'+(COMPLETA&&frentes.size?' '+frentes.size+(frentes.size===1?' agente trabalhou':' agentes trabalharam')+' no checklist.':'');
 el('c-nota').innerHTML=MODO==='pentest'?'Teste de fora para dentro, como um atacante veria o site. O relatório traz a correção e como validar cada item. Áreas logadas e a lógica do app ficam para a auditoria completa: <code>npx carcara-security auditoria</code>':COMPLETA?'O relatório tem o que corrigir e como validar. Pode fechar esta aba quando quiser.':'Isto cobre as bibliotecas e versões. A auditoria completa (código e checklist de 202 itens) é com a sua IA: <code>npx carcara-security auditoria</code>';
 el('concluido').hidden=false;el('b-ver').hidden=!r.relatorioTexto;el('b-baixar').hidden=!r.relatorioTexto;el('b-copiar').hidden=!r.relatorio;
 if(r.cobertura&&r.cobertura.length){el('c-cob').hidden=false;el('c-cob').innerHTML='<b>Cobertura</b>'+r.cobertura.map(c=>c.usada?'<div><span class="u">✓</span> '+esc(c.nome)+' '+esc(c.versao)+' <span class="sub">· '+esc(c.para)+'</span></div>':'<div><span class="f">–</span> '+esc(c.nome)+' não instalado <span class="sub">('+esc(c.motivo)+')</span><br><span class="sub">instalar:</span> <code>'+esc(c.instalar)+'</code></div>').join('')}
 if(r.semPacotes)el('alerta').innerHTML='<div class="alerta">Nenhuma biblioteca foi lida neste projeto: os números não cobrem as dependências. Liste as bibliotecas com versão (requirements.txt, package-lock.json…) ou rode com --stack "pacote 1.2.3".</div>';
 el('rodape').innerHTML='Relatório: <code></code>'+(r.atualizacao?' · <a href="'+esc(r.atualizacao.link)+'">Carcará '+esc(r.atualizacao.versao)+' disponível</a>':'')+'<br>Só no seu computador. Não quer a tela? <code>npx carcara-security tela desligar</code>';el('rodape').querySelector('code').textContent=r.relatorio||'';
 cards();window.scrollTo({top:0,behavior:'smooth'});api('/recebido',{method:'POST'}).catch(()=>{})}
el('b-ver').onclick=()=>{const d=el('relatorio');if(!d.innerHTML)d.innerHTML=md(resumo.relatorioTexto);d.hidden=!d.hidden;el('b-ver').textContent=d.hidden?'Ver relatório':'Esconder relatório';if(!d.hidden)d.scrollIntoView({behavior:'smooth',block:'start'})};
el('b-copiar').onclick=()=>navigator.clipboard.writeText(resumo.relatorio).then(()=>{el('b-copiar').textContent='Copiado';setTimeout(()=>el('b-copiar').textContent='Copiar caminho',1600)},()=>{});
el('b-baixar').onclick=()=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([resumo.relatorioTexto],{type:'text/markdown'}));a.download=(resumo.relatorio||'relatorio.md').split(/[\\/]/).pop();a.click()};
const fonte=new EventSource('/eventos?chave='+CHAVE);
fonte.onmessage=m=>{const d=JSON.parse(m.data);if(d.tipo==='evento')enfileirar({ev:d.ev});else if(d.tipo==='fim'){fonte.close();enfileirar({resumo:d.resumo})}};
`;

/**
 * Abre a tela. Devolve { url, evento(ev), concluir(resumo), aguardar() }.
 * aguardar() resolve quando a página confirmou o resultado, ou quando ninguém abriu a página
 * (20 s) ou depois de 5 min no máximo: assim um agente que rodou o comando não fica preso.
 */
export async function abrirTelaAnalise({ projeto, modo = 'simples' }) {
  const historico = [];
  let resumoFinal = null;
  let conectou = false;
  const abertaEm = Date.now();
  let confirmar;
  const confirmado = new Promise((r) => (confirmar = r));
  const srv = await iniciarServidorLocal({
    'GET /': (req, res) => {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
      res.end(pagina({ titulo: `Carcará · ${projeto}`, corpo: `<style>${CSS}</style>${CORPO(projeto, modo)}`, script: SCRIPT }));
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
      const d = { tipo: 'evento', ev: campos(ev) };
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
      const d = { tipo: 'evento', ev: campos(ev) };
      historico.push(d);
      srv.transmitir(d);
      if (ev.tipo === 'achado' && ev.prioridade) achados.set(`${ev.id || ''}|${ev.titulo || ''}`, ev);
      if (ev.relatorio) relatorio = ev.relatorio;
      // fim da auditoria: o do agente principal (sem frente); o fim de uma frente só fecha o cartão dela
      if (ev.agente === 'relatorio' && ev.tipo === 'fim' && ev.escopo === 'auditoria' && !ev.frente && !resumoFinal) {
        const contagem = { P0: 0, P1: 0, P2: 0 };
        for (const a of achados.values()) if (contagem[a.prioridade] !== undefined) contagem[a.prioridade]++;
        resumoFinal = { projeto, contagem, semPacotes: false, relatorio, relatorioTexto: relatorio ? lerRelatorio(relatorio) : null, achados: [] };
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

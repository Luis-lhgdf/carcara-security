// Tela das varreduras agendadas (`carcara-security varredura`): escolher projetos, frequência,
// horário e avisos; ativar a tarefa do sistema; verificar agora; ver o histórico.
// Roda só em 127.0.0.1 (lib/servidor-local.mjs) e fecha sozinha depois de 15 min parada.

import fs from 'node:fs';
import path from 'node:path';
import { iniciarServidorLocal, abrirNavegador, pagina } from '../lib/servidor-local.mjs';
import { mascoteSvg } from './tela.mjs';
import {
  lerConfig, gravarConfig, projetosCandidatos, stackDaPasta, historicoGeral, lerHistorico,
  rodarVarreduras, comandoDaTarefa, registrarTarefa, removerTarefa, tarefaRegistrada, FREQUENCIAS,
} from '../lib/varreduras.mjs';

const CSS = `
.topo{justify-content:space-between;flex-wrap:wrap}.marca{display:flex;align-items:center;gap:14px}
.estado-geral{font:600 12px var(--mono);padding:6px 10px;border-radius:999px;border:1px solid var(--fio);color:var(--apagado)}
.estado-geral.on{color:var(--verde);border-color:#2F4A2E}
.corpo{display:grid;grid-template-columns:minmax(0,1.6fr) minmax(0,1fr)}.col{padding:20px 22px;min-width:0}.col+.col{border-left:1px solid var(--fio)}
.rot small{letter-spacing:0;text-transform:none;font-size:12px;font-family:var(--sans);margin-left:6px}
.proj{display:grid;grid-template-columns:22px minmax(0,1fr) auto;gap:12px;align-items:center;padding:11px 12px;border:1px solid var(--fio);border-radius:10px;background:var(--sup)}
.proj+.proj{margin-top:8px}.proj.off{opacity:.55}.proj input{width:18px;height:18px;accent-color:var(--laranja);margin:0}
.nome{font:500 14px var(--mono);overflow-wrap:anywhere}.meta{font-size:12.5px;color:var(--apagado);margin-top:2px;display:flex;gap:8px;flex-wrap:wrap;align-items:center}
.tag{font:600 11px var(--mono);padding:2px 6px;border-radius:4px;border:1px solid var(--fio);color:var(--apagado)}
.tag.p0{color:#000;background:var(--laranja);border-color:var(--laranja)}.tag.p1{color:var(--laranja-t);border-color:#5A2A12}.tag.ok{color:var(--verde);border-color:#2F4A2E}.tag.erro{color:var(--vermelho);border-color:#5a2a26}
select,input[type=time],input[type=text]{color:var(--tinta);background:var(--tela);border:1px solid var(--fio);border-radius:7px;padding:6px 8px;font-size:13px}
input[type=time]{font-family:var(--mono)}
.add{display:flex;gap:8px;margin-top:10px}.add input{flex:1;min-width:0;font-family:var(--mono)}
.btn{font:500 13.5px var(--sans);color:var(--tinta);background:none;border:1px solid var(--fio);border-radius:8px;padding:8px 12px;cursor:pointer}.btn:hover{border-color:var(--apagado)}
.btn:disabled{opacity:.5;cursor:default}
.primario{width:100%;margin-top:18px;font:600 15px var(--sans);color:#000;background:var(--tinta);border:0;border-radius:999px;padding:12px;cursor:pointer}.primario:hover{background:#fff}
.acoes{display:flex;gap:8px;margin-top:8px}.acoes .btn{flex:1}
.resumo{border:1px solid var(--ceu);background:var(--ceu-f);border-radius:12px;padding:14px 16px}.resumo h2{margin:0;font-size:19px;font-weight:600}.resumo p{margin:6px 0 0;color:var(--ceu-t);font-size:13.5px}
.campo{margin-top:16px}.campo>.l{display:block;font-size:13px;color:var(--tinta2);margin-bottom:6px}
.opc{display:flex;gap:10px;align-items:flex-start;padding:9px 12px;border:1px solid var(--fio);border-radius:9px;background:var(--sup);cursor:pointer}.opc+.opc{margin-top:6px}
.opc input{accent-color:var(--laranja);margin-top:3px}.opc b{display:block;font-weight:500;font-size:14px}.opc small{color:var(--apagado);font-size:12.5px}
.nota{font-size:12.5px;color:var(--apagado);margin:8px 0 0}
.msg{margin-top:10px;font-size:13px;min-height:20px}.msg.ok{color:var(--verde)}.msg.erro{color:var(--vermelho)}
.hist{border-top:1px solid var(--fio);padding:18px 22px 22px}.tabela{overflow-x:auto}
table{width:100%;border-collapse:collapse;font-size:13.5px;min-width:600px}th{text-align:left;font:600 11px var(--mono);letter-spacing:.1em;text-transform:uppercase;color:var(--apagado);padding:8px 10px 8px 0;border-bottom:1px solid var(--fio)}
td{padding:9px 10px 9px 0;border-bottom:1px solid var(--fio);vertical-align:middle;font-variant-numeric:tabular-nums}td.m{font-family:var(--mono);font-size:13px}
tr.novo td{background:var(--laranja-f)}tr.novo td:first-child{box-shadow:inset 3px 0 0 var(--laranja)}
.d{font:12px var(--mono);padding:1px 6px;border-radius:4px;background:var(--sup);color:var(--tinta2)}.d.n{background:var(--laranja);color:#000}
.vazio{color:var(--apagado);font-size:13.5px;padding:10px 0}
@media (max-width:820px){.corpo{grid-template-columns:1fr}.col+.col{border-left:0;border-top:1px solid var(--fio)}.proj{grid-template-columns:22px minmax(0,1fr)}.proj select{grid-column:2;justify-self:start}}`;

const CORPO = `
<div class="wrap">
  <div class="topo"><div class="marca"><div class="disco">${mascoteSvg()}</div><div><h1>Varreduras agendadas</h1><p class="sub">Verificação contínua de vulnerabilidades nos seus projetos. Só no seu computador.</p></div></div>
    <span class="estado-geral" id="estado">…</span></div>
  <div class="cartao">
    <div class="corpo">
      <section class="col" aria-labelledby="t-proj">
        <p class="rot" id="t-proj">Projetos<small id="base"></small></p>
        <div id="lista"></div>
        <form class="add" id="form-add"><input type="text" id="nova" placeholder="Outra pasta, ex.: C:\\projetos\\api" aria-label="Caminho de outra pasta"><button class="btn" type="submit">Adicionar</button></form>
        <p class="nota">Verificação simples: bibliotecas e versões contra OSV, CISA KEV, EPSS e endoflife.date. Sem IA e sem gastar tokens.</p>
      </section>
      <aside class="col" aria-labelledby="t-res">
        <p class="rot" id="t-res">Resumo</p>
        <div class="resumo" aria-live="polite"><h2 id="res-titulo"></h2><p id="res-sub"></p></div>
        <div class="campo"><label class="l" for="hora">Horário</label><input type="time" id="hora" value="09:00" style="width:100%"><p class="nota" id="nota-hora"></p></div>
        <div class="campo"><span class="l">Quando avisar</span>
          <label class="opc"><input type="radio" name="avisar" value="novo" checked><span><b>Só quando aparecer algo novo</b><small>Um P0 ou P1 que não existia na verificação anterior.</small></span></label>
          <label class="opc"><input type="radio" name="avisar" value="sempre"><span><b>Toda verificação</b><small>Mesmo sem nada novo, com o resumo.</small></span></label>
        </div>
        <div class="campo"><label class="opc"><input type="checkbox" id="notificar" checked><span><b>Notificação do sistema</b><small>O relatório completo fica em .carcara/relatorios de cada projeto, fora do Git.</small></span></label></div>
        <button class="primario" type="button" id="salvar">Ativar varreduras</button>
        <div class="acoes"><button class="btn" type="button" id="agora">Verificar agora</button><button class="btn" type="button" id="desativar">Desativar</button></div>
        <div class="msg" id="msg" role="status"></div>
      </aside>
    </div>
    <section class="hist" aria-labelledby="t-hist"><p class="rot" id="t-hist">Últimas verificações</p><div class="tabela" id="hist"></div></section>
  </div>
  <p class="rodape sub" id="rodape"></p>
</div>`;

const SCRIPT = `
const FREQ=${JSON.stringify(Object.keys(FREQUENCIAS))};let E=null;const el=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
function tagDe(h){if(!h)return '<span class="tag">ainda não verificado</span>';if(h.erro)return '<span class="tag erro">erro</span>';const c=h.contagem;if(c.P0)return '<span class="tag p0">P0 '+c.P0+'</span>';if(c.P1)return '<span class="tag p1">P1 '+c.P1+'</span>';if(c.P2)return '<span class="tag">P2 '+c.P2+'</span>';return h.semPacotes?'<span class="tag">sem bibliotecas lidas</span>':'<span class="tag ok">limpo</span>'}
function desenhar(){el('base').textContent=E.base?'perto de '+E.base:'';
 el('lista').innerHTML=E.projetos.length?E.projetos.map((p,i)=>'<div class="proj'+(p.ativo?'':' off')+'"><input type="checkbox" id="p'+i+'" '+(p.ativo?'checked':'')+' aria-label="Verificar '+esc(p.nome)+'"><label for="p'+i+'" style="min-width:0;cursor:pointer"><div class="nome">'+esc(p.nome)+'</div><div class="meta"><span>'+esc(p.stack||'')+'</span>'+tagDe(p.ultima)+'</div></label><select id="f'+i+'" aria-label="Frequência de '+esc(p.nome)+'" '+(p.ativo?'':'disabled')+'>'+FREQ.map(f=>'<option'+(p.frequencia===f?' selected':'')+'>'+f+'</option>').join('')+'</select></div>').join(''):'<p class="vazio">Nenhum projeto encontrado aqui. Adicione uma pasta abaixo.</p>';
 E.projetos.forEach((p,i)=>{el('p'+i).onchange=e=>{p.ativo=e.target.checked;desenhar()};el('f'+i).onchange=e=>{p.frequencia=e.target.value;resumo()}});resumo()}
function resumo(){const on=E.projetos.filter(p=>p.ativo);const hora=el('hora').value||'09:00';
 el('res-titulo').textContent=on.length?on.length+(on.length===1?' projeto':' projetos')+' às '+hora:'Nenhum projeto marcado';
 const n=f=>on.filter(p=>p.frequencia===f).length;const partes=FREQ.map(f=>n(f)&&n(f)+' '+f).filter(Boolean);
 el('res-sub').textContent=on.length?partes.join(', ')+'.':'Marque ao menos um projeto.';
 el('estado').textContent=E.tarefa?'Ativas · todo dia às '+E.hora:'Desativadas';el('estado').classList.toggle('on',!!E.tarefa);
 el('salvar').textContent=E.tarefa?'Salvar alterações':'Ativar varreduras';el('desativar').disabled=!E.tarefa}
function hist(){const h=E.historico;el('hist').innerHTML=h.length?'<table><thead><tr><th>Quando</th><th>Projeto</th><th>Resultado</th><th>Desde a anterior</th></tr></thead><tbody>'+h.map(x=>{const novo=x.novos>0&&!x.primeira;const quando=new Date(x.ts).toLocaleString('pt-BR',{dateStyle:'short',timeStyle:'short'});const res=x.erro?'<span class="tag erro">erro</span> '+esc(x.erro):tagDe(x)+(x.contagem&&(x.contagem.P0+x.contagem.P1+x.contagem.P2)?' <span class="sub">P0 '+x.contagem.P0+' · P1 '+x.contagem.P1+' · P2 '+x.contagem.P2+'</span>':'');const dif=x.erro?'':x.primeira?'<span class="d">primeira verificação</span>':(x.novos?'<span class="d n">+'+x.novos+' novos</span> ':'')+(x.resolvidos?'<span class="d">−'+x.resolvidos+' resolvidos</span>':'')||'<span class="d">nada novo</span>';return '<tr'+(novo?' class="novo"':'')+'><td>'+quando+'</td><td class="m">'+esc(x.nome)+'</td><td>'+res+'</td><td>'+dif+'</td></tr>'}).join('')+'</tbody></table>':'<p class="vazio">Nenhuma verificação ainda. Use "Verificar agora" para a primeira.</p>'}
function msg(t,tipo){el('msg').textContent=t;el('msg').className='msg '+(tipo||'')}
function dados(){return{hora:el('hora').value,avisar:document.querySelector('input[name=avisar]:checked').value,notificar:el('notificar').checked,projetos:E.projetos.map(p=>({pasta:p.pasta,nome:p.nome,ativo:p.ativo,frequencia:p.frequencia}))}}
const post=(c,b)=>api(c,{method:'POST',headers:{'content-type':'application/json','x-carcara-chave':CHAVE},body:JSON.stringify(b||{})});
async function carregar(){E=await api('/api/estado');el('hora').value=E.hora;document.querySelector('input[name=avisar][value='+E.avisar+']').checked=true;el('notificar').checked=E.notificar;
 el('nota-hora').textContent=E.notaAgenda;el('rodape').textContent='Configuração: '+E.arquivo+' · Carcará '+E.versao;desenhar();hist()}
el('hora').oninput=resumo;
el('form-add').onsubmit=async e=>{e.preventDefault();const v=el('nova').value.trim();if(!v)return;const r=await post('/api/pasta',{pasta:v});if(r.erro)return msg(r.erro,'erro');if(E.projetos.some(p=>p.pasta.toLowerCase()===r.pasta.toLowerCase()))return msg('Essa pasta já está na lista.','erro');E.projetos.unshift({...r,ativo:true,frequencia:'todo dia'});el('nova').value='';msg('');desenhar()};
el('salvar').onclick=async()=>{if(!E.projetos.some(p=>p.ativo))return msg('Marque ao menos um projeto.','erro');el('salvar').disabled=true;msg('Registrando a tarefa no sistema…');const r=await post('/api/salvar',dados());el('salvar').disabled=false;if(r.erro)return msg(r.erro,'erro');msg(r.mensagem,'ok');await carregar();msg(r.mensagem,'ok')};
el('desativar').onclick=async()=>{const r=await post('/api/desativar');msg(r.mensagem||r.erro,r.erro?'erro':'ok');await carregar();msg(r.mensagem||r.erro,r.erro?'erro':'ok')};
el('agora').onclick=async()=>{if(!E.projetos.some(p=>p.ativo))return msg('Marque ao menos um projeto.','erro');el('agora').disabled=true;msg('Verificando… pode levar alguns segundos por projeto.');const r=await post('/api/agora',dados());el('agora').disabled=false;if(r.erro)return msg(r.erro,'erro');await carregar();msg(r.mensagem,'ok')};
carregar();`;

/**
 * Abre a tela. `analisar(pasta)` faz a verificação simples de um projeto; `cli` é o caminho desta
 * CLI (para o comando da tarefa) e `pastaAtual` é de onde partir para achar projetos.
 */
export async function abrirTelaVarreduras({ analisar, cli, versao, pastaAtual = process.cwd() }) {
  let fechar;
  const fim = new Promise((r) => (fechar = r));

  const estado = () => {
    const cfg = lerConfig();
    const { base, projetos: candidatos } = projetosCandidatos(pastaAtual);
    const porPasta = new Map();
    for (const p of cfg.projetos) porPasta.set(p.pasta.toLowerCase(), { ...p, stack: stackDaPasta(p.pasta) || 'pasta' });
    for (const c of candidatos) if (!porPasta.has(c.pasta.toLowerCase())) porPasta.set(c.pasta.toLowerCase(), { ...c, ativo: false, frequencia: 'todo dia' });
    const projetos = [...porPasta.values()].map((p) => ({ ...p, ultima: lerHistorico(p.pasta).at(-1) || null }));
    const registrada = tarefaRegistrada();
    return {
      versao, base, projetos,
      hora: cfg.hora, avisar: cfg.avisar, notificar: cfg.notificar,
      tarefa: cfg.ativo && registrada !== false,
      historico: historicoGeral(30),
      arquivo: path.join(process.env.CARCARA_HOME || '~/.carcara', 'varreduras.json'),
      notaAgenda: process.platform === 'win32'
        ? 'Uma tarefa no Agendador de Tarefas do Windows. Se o computador estiver desligado no horário, roda quando ligar.'
        : 'Uma linha no crontab. Se o computador estiver desligado no horário, roda no dia seguinte.',
    };
  };

  const servidor = await iniciarServidorLocal(
    {
      'GET /': (req, res) => {
        res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
        res.end(pagina({ titulo: 'Varreduras agendadas · Carcará', corpo: `<style>${CSS}</style>${CORPO}`, script: SCRIPT }));
      },
      'GET /api/estado': (req, res, ctx) => ctx.json(res, estado()),
      'POST /api/pasta': async (req, res, ctx) => {
        const { pasta } = await ctx.corpo(req);
        const p = path.resolve(String(pasta || '').replace(/^["']|["']$/g, ''));
        if (!fs.existsSync(p) || !fs.statSync(p).isDirectory()) return ctx.json(res, { erro: `Pasta não encontrada: ${p}` });
        ctx.json(res, { pasta: p, nome: path.basename(p), stack: stackDaPasta(p) || 'pasta' });
      },
      'POST /api/salvar': async (req, res, ctx) => {
        const cfg = gravarConfig({ ...(await ctx.corpo(req)), ativo: true });
        const r = registrarTarefa(comandoDaTarefa({ cli, versao }), cfg.hora);
        if (!r.ok) {
          gravarConfig({ ...cfg, ativo: false });
          return ctx.json(res, { erro: `Não consegui registrar a tarefa: ${r.erro}` });
        }
        const n = cfg.projetos.filter((p) => p.ativo).length;
        ctx.json(res, { mensagem: `Varreduras ativas: ${n} ${n === 1 ? 'projeto' : 'projetos'}, todo dia às ${cfg.hora}.${r.simulado ? ' (simulação: a agenda do sistema não foi alterada)' : ''}` });
      },
      'POST /api/desativar': (req, res, ctx) => {
        gravarConfig({ ...lerConfig(), ativo: false });
        const r = removerTarefa();
        ctx.json(res, r.ok ? { mensagem: 'Varreduras desativadas. A configuração ficou salva para quando quiser ativar de novo.' } : { erro: r.erro });
      },
      'POST /api/agora': async (req, res, ctx) => {
        // grava as escolhas sem mexer na agenda, e verifica todos os marcados
        const atual = lerConfig();
        gravarConfig({ ...(await ctx.corpo(req)), ativo: atual.ativo });
        const feitas = await rodarVarreduras({ analisar, todos: true });
        const erros = feitas.filter((f) => f.erro).length;
        const p0 = feitas.reduce((s, f) => s + (f.contagem?.P0 || 0), 0);
        ctx.json(res, { mensagem: `${feitas.length} ${feitas.length === 1 ? 'projeto verificado' : 'projetos verificados'}${p0 ? `, ${p0} P0` : ''}${erros ? `, ${erros} com erro` : ''}.` });
      },
    },
    { aoInativo: () => fechar(), inativoMs: 15 * 60e3 },
  );

  abrirNavegador(servidor.url);
  return {
    url: servidor.url,
    aguardar: () => fim.then(() => servidor.fechar()),
    fechar: () => {
      fechar();
      return servidor.fechar();
    },
  };
}

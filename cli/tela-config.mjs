// Configurações (`carcara-security configuracoes`, opção 5 do menu): tela, aviso de versão e
// ferramentas (instalar com um clique, depois de confirmar). Só em 127.0.0.1, com chave na URL.

import { spawn } from 'node:child_process';
import { iniciarServidorLocal, abrirNavegador, pagina } from '../lib/servidor-local.mjs';
import { mascoteSvg } from './tela.mjs';
import { lerPreferencias, gravarPreferencia, motivoSemTela } from '../lib/preferencias.mjs';
import { FERRAMENTAS, ferramenta, detectar, receitaDeInstalacao } from '../lib/ferramentas.mjs';
import { pastaBase } from '../lib/varreduras.mjs';

const CSS = `
[hidden]{display:none!important}
.secao{padding:18px 20px}.secao+.secao{border-top:1px solid var(--fio)}
.secao h2{margin:0 0 4px;font-size:16px;font-weight:600}.secao>p{margin:0 0 12px;color:var(--apagado);font-size:13.5px}
.linha{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:10px 0}.linha+.linha{border-top:1px solid var(--fio)}
.linha b{display:block;font-weight:500}.linha small{color:var(--apagado);font-size:13px}
.chave{position:relative;width:44px;height:24px;flex-shrink:0}.chave input{opacity:0;width:0;height:0}
.chave span{position:absolute;inset:0;border-radius:999px;background:var(--sup);border:1px solid var(--fio);cursor:pointer;transition:background .2s}
.chave span::after{content:"";position:absolute;width:18px;height:18px;left:2px;top:2px;border-radius:50%;background:var(--tinta2);transition:transform .2s}
.chave input:checked+span{background:var(--laranja);border-color:var(--laranja)}.chave input:checked+span::after{transform:translateX(20px);background:#000}
.chave input:focus-visible+span{outline:2px solid var(--ceu);outline-offset:2px}
.ferr{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:6px 16px;padding:12px 0;align-items:center}.ferr+.ferr{border-top:1px solid var(--fio)}
.ferr .n{font-weight:600}.ferr .e{font:12px var(--mono);padding:2px 7px;border-radius:4px;border:1px solid var(--fio);margin-left:8px;font-weight:500}
.ferr .e.ok{color:var(--verde);border-color:#2F4A2E}.ferr .e.f{color:var(--amarelo);border-color:#5a4a1a}.ferr .e.b{color:var(--apagado)}
.ferr small{color:var(--apagado);font-size:13px;display:block;margin-top:2px}.ferr code{font:12.5px var(--mono);color:var(--ceu-t);word-break:break-all}
.grupo{font:600 11.5px var(--mono);letter-spacing:.12em;text-transform:uppercase;color:var(--apagado);margin:14px 0 2px}
.btn{font:600 13.5px var(--sans);border-radius:999px;padding:8px 14px;cursor:pointer;border:1px solid var(--fio);background:none;color:var(--tinta);white-space:nowrap}.btn:hover{border-color:var(--apagado)}
.btn.prim{background:var(--tinta);color:#000;border-color:var(--tinta)}.btn:disabled{opacity:.5;cursor:default}
.saida{grid-column:1/-1;font:12px/1.6 var(--mono);background:var(--sup);border-radius:8px;padding:10px 12px;max-height:180px;overflow:auto;white-space:pre-wrap;color:var(--tinta2)}
.msg{font-size:13px;min-height:18px;margin-top:6px}.msg.ok{color:var(--verde)}.msg.erro{color:var(--vermelho)}
.rodape{color:var(--apagado);font-size:13px}.rodape code{font-family:var(--mono);color:var(--tinta2)}`;

const CORPO = `
<div class="wrap">
  <div class="topo"><div class="disco">${mascoteSvg()}</div><div><h1>Configurações</h1><p class="sub">Carcará · só no seu computador</p></div></div>
  <div class="cartao">
    <section class="secao"><h2>Telas</h2><p>Como o Carcará se mostra enquanto trabalha.</p>
      <div class="linha"><div><b>Abrir a tela no navegador em cada análise</b><small id="tela-motivo">Bibliotecas, pentest e auditoria completa, ao vivo.</small></div><label class="chave"><input type="checkbox" id="tela"><span></span></label></div>
      <div class="linha"><div><b>Avisar quando sair versão nova</b><small>Consulta o GitHub no máximo uma vez por dia.</small></div><label class="chave"><input type="checkbox" id="aviso"><span></span></label></div>
      <div class="msg" id="msg-pref" role="status"></div>
    </section>
    <section class="secao"><h2>Ferramentas</h2><p>Tudo funciona sem elas. Instaladas, aumentam a cobertura. Instalar pede a sua confirmação e usa o gerenciador de pacotes do sistema.</p>
      <div id="ferramentas"></div>
    </section>
    <section class="secao"><h2>Agendar verificações</h2><p>Verificações automáticas: escolha os projetos, o que verificar em cada um, a frequência e o horário. O sistema roda sozinho e avisa quando aparece falha nova.</p>
      <button class="btn prim" type="button" id="varreduras">Abrir agendamento</button>
    </section>
  </div>
  <p class="rodape" id="rodape"></p>
</div>`;

const SCRIPT = String.raw`
const el=id=>document.getElementById(id);const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const post=(c,b)=>api(c,{method:'POST',headers:{'content-type':'application/json','x-carcara-chave':CHAVE},body:JSON.stringify(b||{})});
let E=null;
function ferramentas(){const grupos=[['bibliotecas','Bibliotecas'],['pentest','Pentest'],['código','Código']];
 el('ferramentas').innerHTML=grupos.map(([g,t])=>'<div class="grupo">'+t+'</div>'+E.ferramentas.filter(f=>f.etapa===g).map(f=>{
  const estado=f.futura?'<span class="e b">em breve ('+esc(f.desde)+')</span>':f.versao?'<span class="e ok">✓ '+esc(f.versao)+'</span>':'<span class="e f">não instalado</span>';
  const acao=f.futura||f.versao?'':f.receita?'<button class="btn" type="button" data-i="'+esc(f.id)+'">Instalar</button>':'<a class="btn" href="'+esc(f.pagina)+'" target="_blank" rel="noopener">Baixar</a>';
  const como=!f.futura&&!f.versao?(f.receita?'<small>'+(f.receita.oficial?'método oficial':'pacote da comunidade')+': <code>'+esc(f.receita.cmd)+'</code></small>':'<small>sem gerenciador de pacotes aqui: baixe pela página oficial</small>'):'';
  return '<div class="ferr" id="f-'+esc(f.id)+'"><div><span class="n">'+esc(f.nome)+'</span>'+estado+'<small>'+esc(f.para)+'</small>'+como+'</div><div>'+acao+'</div></div>'}).join('')).join('');
 document.querySelectorAll('[data-i]').forEach(b=>b.onclick=()=>instalar(b.dataset.i,b))}
async function instalar(id,botao){const f=E.ferramentas.find(x=>x.id===id);
 if(!confirm('Instalar '+f.nome+'?\n\nVou rodar: '+f.receita.cmd+'\n('+(f.receita.oficial?'método oficial do projeto':'pacote mantido pela comunidade')+')\n\nFonte: '+f.repo))return;
 botao.disabled=true;botao.textContent='Instalando…';const r=await post('/api/instalar',{id});
 const caixa=document.createElement('div');caixa.className='saida';caixa.textContent=(r.instalada?'✓ instalado: '+r.versao+'\n\n':r.erro?'✗ '+r.erro+'\n\n':'O comando terminou, mas a ferramenta ainda não aparece. Abra um terminal novo e confira.\n\n')+(r.saida||'');
 el('f-'+id).appendChild(caixa);if(r.instalada){await carregar();el('f-'+id).appendChild(caixa)}else{botao.disabled=false;botao.textContent='Instalar'}}
async function pref(chave,valor){const r=await post('/api/preferencia',{chave,valor});el('msg-pref').textContent=r.erro||'Salvo.';el('msg-pref').className='msg '+(r.erro?'erro':'ok');setTimeout(()=>el('msg-pref').textContent='',1800)}
async function carregar(){E=await api('/api/estado');el('tela').checked=E.tela;el('aviso').checked=E.aviso;
 el('tela-motivo').textContent=E.motivoSemTela&&E.tela?'Ligada, mas aqui não abre: '+E.motivoSemTela+'.':'Bibliotecas, pentest e auditoria completa, ao vivo.';
 el('rodape').innerHTML='Carcará '+esc(E.versao)+' · dados em <code>'+esc(E.pasta)+'</code>';ferramentas()}
el('tela').onchange=e=>pref('tela',e.target.checked);el('aviso').onchange=e=>pref('avisoDeVersao',e.target.checked);
el('varreduras').onclick=async()=>{const r=await post('/api/varreduras');if(r.url)window.open(r.url,'_blank');};
carregar();`;

/** Abre a página. `abrirVarreduras()` devolve a URL da tela de varreduras (aberta pelo mesmo processo). */
export async function abrirTelaConfig({ versao, abrirVarreduras }) {
  let fechar;
  const fim = new Promise((r) => (fechar = r));
  const estado = () => {
    const prefs = lerPreferencias();
    return {
      versao,
      pasta: pastaBase(),
      tela: prefs.tela !== false,
      aviso: prefs.avisoDeVersao !== false,
      motivoSemTela: prefs.tela === false ? null : motivoSemTela(),
      ferramentas: FERRAMENTAS.map((f) => {
        const d = f.futura ? null : detectar(f.id);
        return { id: f.id, nome: f.nome, etapa: f.etapa, para: f.para, futura: !!f.futura, desde: f.desde, repo: f.repo, pagina: f.pagina, versao: d?.versao || null, receita: f.futura || d ? null : receitaDeInstalacao(f.id) };
      }),
    };
  };
  const srv = await iniciarServidorLocal(
    {
      'GET /': (req, res) => {
        res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
        res.end(pagina({ titulo: 'Configurações · Carcará', corpo: `<style>${CSS}</style>${CORPO}`, script: SCRIPT }));
      },
      'GET /api/estado': (req, res, ctx) => ctx.json(res, estado()),
      'POST /api/preferencia': async (req, res, ctx) => {
        const { chave, valor } = await ctx.corpo(req);
        if (!['tela', 'avisoDeVersao'].includes(chave) || typeof valor !== 'boolean') return ctx.json(res, { erro: 'preferência inválida' });
        gravarPreferencia(chave, valor);
        ctx.json(res, { ok: true });
      },
      'POST /api/instalar': async (req, res, ctx) => {
        const { id } = await ctx.corpo(req);
        const f = ferramenta(id);
        // só o que está no registro, com a receita do registro: a página nunca manda comando
        const receita = f && !f.futura ? receitaDeInstalacao(f.id) : null;
        if (!receita) return ctx.json(res, { erro: 'não há como instalar essa ferramenta por aqui' });
        const saida = await new Promise((resolve) => {
          let texto = '';
          const p = spawn(receita.cmd, { shell: true, windowsHide: true });
          const guardar = (d) => (texto = (texto + d).slice(-6000));
          p.stdout.on('data', guardar);
          p.stderr.on('data', guardar);
          p.on('error', (e) => resolve(`${texto}\n${e.message}`));
          p.on('close', () => resolve(texto));
        });
        const d = detectar(f.id);
        ctx.json(res, { instalada: !!d, versao: d?.versao, saida: saida.replace(/[\r\b]/g, '').trim().slice(-3000) });
      },
      'POST /api/varreduras': async (req, res, ctx) => ctx.json(res, { url: await abrirVarreduras() }),
    },
    { aoInativo: () => fechar(), inativoMs: 15 * 60e3 },
  );
  abrirNavegador(srv.url);
  return { url: srv.url, aguardar: () => fim.then(() => srv.fechar()), fechar: () => (fechar(), srv.fechar()) };
}

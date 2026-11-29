// Servidor HTTP só no próprio computador, base das telas do Carcará no navegador
// (análise ao vivo e varreduras agendadas). Sem dependências.
//
// Segurança: escuta só em 127.0.0.1, porta aleatória; toda requisição precisa da chave
// aleatória (na URL ou no cabeçalho x-carcara-chave) e do Host "127.0.0.1:<porta>".
// A chave impede que outro site aberto no navegador use a API; o Host barra DNS rebinding.

import http from 'node:http';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';

/** Regras de acesso, separadas para teste. */
export function acessoPermitido({ host, chaveRecebida }, { porta, chave }) {
  if (host !== `127.0.0.1:${porta}`) return false;
  if (typeof chaveRecebida !== 'string' || chaveRecebida.length !== chave.length) return false;
  return crypto.timingSafeEqual(Buffer.from(chaveRecebida), Buffer.from(chave));
}

/** Abre a URL no navegador padrão. Falha em silêncio (a URL também é impressa no terminal). */
export function abrirNavegador(url) {
  if (process.env.CARCARA_SEM_NAVEGADOR) return false;
  try {
    const [cmd, args] =
      process.platform === 'win32' ? ['cmd', ['/c', 'start', '""', url.replace(/&/g, '^&')]] : process.platform === 'darwin' ? ['open', [url]] : ['xdg-open', [url]];
    const p = spawn(cmd, args, { detached: true, stdio: 'ignore', windowsVerbatimArguments: process.platform === 'win32' });
    p.on('error', () => {}); // sem xdg-open/open: a URL já foi impressa no terminal
    p.unref();
    return true;
  } catch {
    return false;
  }
}

/**
 * Sobe o servidor. `rotas` é { "GET /": (req, res, ctx) => …, "POST /api/x": … }.
 * ctx.json(res, dados), ctx.corpo(req) e ctx.sse(res) ajudam nas respostas.
 * Devolve { url, porta, chave, fechar, transmitir }.
 */
export function iniciarServidorLocal(rotas, { aoInativo, inativoMs = 10 * 60e3 } = {}) {
  const chave = crypto.randomBytes(16).toString('hex');
  const ouvintes = new Set();
  let porta = 0;
  let relogio;
  const tocar = () => {
    clearTimeout(relogio);
    if (aoInativo) relogio = setTimeout(aoInativo, inativoMs);
  };

  const ctx = {
    json(res, dados, status = 200) {
      res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
      res.end(JSON.stringify(dados));
    },
    corpo(req, limite = 256 * 1024) {
      return new Promise((resolve, reject) => {
        let s = '';
        req.on('data', (d) => {
          s += d;
          if (s.length > limite) reject(new Error('corpo grande demais'));
        });
        req.on('end', () => {
          try {
            resolve(s ? JSON.parse(s) : {});
          } catch (e) {
            reject(e);
          }
        });
      });
    },
    sse(res) {
      res.writeHead(200, { 'content-type': 'text/event-stream; charset=utf-8', 'cache-control': 'no-store', connection: 'keep-alive' });
      res.write(': ok\n\n');
      ouvintes.add(res);
      res.on('close', () => ouvintes.delete(res));
    },
  };

  const servidor = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1');
    const ok = acessoPermitido({ host: req.headers.host, chaveRecebida: url.searchParams.get('chave') || req.headers['x-carcara-chave'] }, { porta, chave });
    if (!ok) {
      res.writeHead(403, { 'content-type': 'text/plain; charset=utf-8' });
      return res.end('acesso negado');
    }
    tocar();
    const rota = rotas[`${req.method} ${url.pathname}`];
    if (!rota) {
      res.writeHead(404);
      return res.end();
    }
    try {
      await rota(req, res, ctx, url);
    } catch (e) {
      if (!res.headersSent) ctx.json(res, { erro: e.message }, 500);
    }
  });

  return new Promise((resolve, reject) => {
    servidor.on('error', reject);
    servidor.listen(0, '127.0.0.1', () => {
      porta = servidor.address().port;
      tocar();
      resolve({
        porta,
        chave,
        url: `http://127.0.0.1:${porta}/?chave=${chave}`,
        clientes: () => ouvintes.size,
        transmitir(dados) {
          const linha = `data: ${JSON.stringify(dados)}\n\n`;
          for (const res of ouvintes) res.write(linha);
        },
        fechar() {
          clearTimeout(relogio);
          for (const res of ouvintes) res.end();
          // sem isto o close() espera as conexões keep-alive do navegador caírem sozinhas
          const fechado = new Promise((r) => servidor.close(() => r()));
          servidor.closeAllConnections();
          return fechado;
        },
      });
    });
  });
}

/** HTML com as cores da marca e o mascote, compartilhado pelas telas. */
export function pagina({ titulo, corpo, script = '' }) {
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${titulo}</title>
<style>
:root{--bg:#050504;--tela:#0B0908;--sup:#141110;--fio:#2A2420;--tinta:#EEE1CF;--tinta2:#C8BFB2;--apagado:#8C847A;--laranja:#FD4C00;--laranja-t:#FF7A3D;--laranja-f:#2A1408;--ceu:#4F86B8;--ceu-t:#8DB8DF;--ceu-f:#0F1C27;--vermelho:#FF6B5E;--amarelo:#E3B94A;--verde:#8CCB8A;--mono:"Cascadia Code",Consolas,"SF Mono",Menlo,monospace;--sans:"Segoe UI",system-ui,-apple-system,sans-serif;color-scheme:dark}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--tinta);font:15px/1.55 var(--sans)}
.wrap{max-width:1080px;margin:0 auto;padding:28px 20px 48px;display:flex;flex-direction:column;gap:18px}
.topo{display:flex;align-items:center;gap:14px}.disco{width:48px;height:48px;border-radius:50%;background:var(--ceu);display:grid;place-items:center;overflow:hidden;flex-shrink:0}.disco svg{width:36px;height:36px}
h1{margin:0;font-size:22px;font-weight:600;letter-spacing:-.01em}.sub{margin:0;color:var(--apagado);font-size:13.5px}
.cartao{border:1px solid var(--fio);border-radius:12px;background:var(--tela)}
.rot{font:600 11.5px var(--mono);letter-spacing:.12em;text-transform:uppercase;color:var(--apagado);margin:0 0 10px}
button,select,input{font:inherit}button:focus-visible,select:focus-visible,input:focus-visible,a:focus-visible{outline:2px solid var(--ceu);outline-offset:2px}
a{color:var(--ceu-t)}
</style></head><body>${corpo}<script>const CHAVE=new URLSearchParams(location.search).get('chave');const api=(c,o={})=>fetch(c+(c.includes('?')?'&':'?')+'chave='+CHAVE,o).then(r=>r.json());${script}</script></body></html>`;
}

// Site local para testar o pentest sem tocar em site de ninguém.
// vulneravel: falhas de propósito (.git e .env expostos, CORS aberto, cookie sem flags, versões,
//             erro com traceback, source map, phpinfo, TRACE).
// seguro:     cabeçalhos certos e responde 200 com a mesma página para qualquer caminho
//             (o "soft 404" que gera falso positivo em scanner que só olha o status).
// Rodar à mão: node testes/site-de-teste.mjs [vulneravel|seguro] [porta]

import http from 'node:http';
import { fileURLToPath } from 'node:url';

const HTML = '<!doctype html><html><head><title>Loja</title><script src="/app.js"></script></head><body><h1>Minha loja</h1></body></html>';

function vulneravel(req, res) {
  const base = { server: 'nginx/1.18.0', 'x-powered-by': 'PHP/7.4.3' };
  if (req.headers.origin) Object.assign(base, { 'access-control-allow-origin': req.headers.origin, 'access-control-allow-credentials': 'true' });
  const enviar = (status, tipo, corpo, extra = {}) => {
    res.writeHead(status, { ...base, 'content-type': tipo, ...extra });
    res.end(req.method === 'HEAD' ? undefined : corpo);
  };
  if (req.method === 'OPTIONS') return enviar(204, 'text/plain', '', { allow: 'GET, POST, OPTIONS, TRACE' });
  switch (req.url.split('?')[0]) {
    case '/':
      return enviar(200, 'text/html; charset=utf-8', HTML, { 'set-cookie': ['PHPSESSID=abc123; path=/', 'tema=escuro; path=/; SameSite=Lax'] });
    case '/app.js':
      return enviar(200, 'application/javascript', 'console.log("oi");\n//# sourceMappingURL=app.js.map\n');
    case '/app.js.map':
      return enviar(200, 'application/json', '{"version":3,"sources":["src/segredo.ts"],"mappings":"AAAA"}');
    case '/.git/HEAD':
      return enviar(200, 'text/plain', 'ref: refs/heads/main\n');
    case '/.env':
      return enviar(200, 'text/plain', 'APP_KEY=base64:NAO-DEVIA-ESTAR-AQUI\nDB_PASSWORD=segredo-de-teste\nMAIL_HOST=smtp.exemplo\n');
    case '/phpinfo.php':
      return enviar(200, 'text/html', '<html><head><title>PHP 7.4.3 - phpinfo()</title></head><body>PHP Version 7.4.3</body></html>');
    case '/docs':
      return enviar(200, 'text/html', '<div id="swagger-ui"></div><script src="swagger-ui-bundle.js"></script>');
    default:
      return enviar(404, 'text/html', '<pre>Traceback (most recent call last):\n  File "/srv/app/main.py", line 42, in handler\nKeyError: \'x\'</pre>');
  }
}

function seguro(req, res) {
  res.writeHead(200, {
    'content-type': 'text/html; charset=utf-8',
    'content-security-policy': "default-src 'self'; frame-ancestors 'none'",
    'x-content-type-options': 'nosniff',
    'referrer-policy': 'strict-origin-when-cross-origin',
    'set-cookie': 'sessao=xyz; Path=/; HttpOnly; SameSite=Lax',
  });
  res.end(req.method === 'HEAD' ? undefined : HTML.replace('<script src="/app.js"></script>', ''));
}

export function iniciarSiteDeTeste(tipo = 'vulneravel', porta = 0) {
  const srv = http.createServer(tipo === 'seguro' ? seguro : vulneravel);
  return new Promise((resolve) =>
    srv.listen(porta, '127.0.0.1', () =>
      resolve({
        url: `http://127.0.0.1:${srv.address().port}`,
        fechar: () => {
          srv.closeAllConnections();
          return new Promise((r) => srv.close(r));
        },
      }),
    ),
  );
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const s = await iniciarSiteDeTeste(process.argv[2] || 'vulneravel', Number(process.argv[3]) || 0);
  console.log(`site de teste (${process.argv[2] || 'vulneravel'}) em ${s.url}`);
}

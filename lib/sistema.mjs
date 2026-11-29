// Utilidades de sistema: achar executáveis no PATH (Windows, macOS e Linux).

import fs from 'node:fs';
import path from 'node:path';

export function acharExecutavel(nome) {
  const dirs = (process.env.PATH || '').split(path.delimiter).filter(Boolean);
  const exts = process.platform === 'win32' ? (process.env.PATHEXT || '.EXE;.CMD;.BAT;.COM').split(';').map((e) => e.toLowerCase()) : [''];
  for (const d of dirs) {
    for (const ext of exts) {
      const cand = path.join(d, nome + ext);
      try {
        if (fs.statSync(cand).isFile()) return cand;
      } catch {
        // No Windows, winget e outros apps da Store ficam em WindowsApps como "alias de execução":
        // arquivo de 0 byte com reparse point que o stat não consegue seguir, mas que executa.
        try {
          if (process.platform === 'win32' && fs.lstatSync(cand)) return cand;
        } catch {
          // segue procurando
        }
      }
    }
  }
  return null;
}

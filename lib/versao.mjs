// Comparação simples de versões (numérica por partes). Serve para escolher a menor versão corrigida
// acima da versão em uso. Quem decide se uma versão é VULNERÁVEL é o OSV/osv-scanner, nunca este código.

function partes(v) {
  return String(v)
    .replace(/^v/i, '')
    .split(/[.\-+_]/)
    .map((p) => (/^\d+$/.test(p) ? Number(p) : p));
}

export function compararVersoes(a, b) {
  const pa = partes(a);
  const pb = partes(b);
  const n = Math.max(pa.length, pb.length);
  for (let i = 0; i < n; i++) {
    const x = pa[i] ?? 0;
    const y = pb[i] ?? 0;
    if (x === y) continue;
    if (typeof x === 'number' && typeof y === 'number') return x < y ? -1 : 1;
    // número vem depois de texto (1.0.0-rc < 1.0.0)
    if (typeof x === 'number') return 1;
    if (typeof y === 'number') return -1;
    return String(x) < String(y) ? -1 : 1;
  }
  return 0;
}

/** Versão "exata" = tem pelo menos maior.menor.correção (ex.: 8.2.10). */
export function versaoExata(v) {
  return /^\d+\.\d+\.\d+/.test(String(v).replace(/^v/i, ''));
}

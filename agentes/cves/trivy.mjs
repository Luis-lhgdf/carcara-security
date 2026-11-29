// Trivy (opcional): configuração de Dockerfile e docker-compose (`trivy config`).
// Só roda quando está instalado e o projeto tem esses arquivos. Lê o JSON e devolve achados no
// formato do Carcará. Configuração errada raramente é explorável sozinha: P1 no máximo.

import { spawnSync } from 'node:child_process';

const PRIO = { CRITICAL: 'P1', HIGH: 'P1', MEDIUM: 'P2', LOW: 'P2' };

export function argumentosTrivy(raiz) {
  return ['config', '--format', 'json', '--quiet', '--exit-code', '0', '--skip-dirs', 'node_modules,.git,vendor,.venv,venv,dist,build', raiz];
}

/** Achados a partir do JSON do `trivy config`. */
export function lerSaidaTrivy(json) {
  const achados = [];
  for (const r of json?.Results || []) {
    for (const m of r.Misconfigurations || []) {
      if (m.Status && m.Status !== 'FAIL') continue;
      const linha = m.CauseMetadata?.StartLine ? `:${m.CauseMetadata.StartLine}` : '';
      achados.push({
        id: m.AVDID || m.ID,
        link: m.PrimaryURL || 'https://avd.aquasec.com/misconfig/',
        titulo: `${r.Target}: ${m.Title}`,
        versao: '',
        correcao: m.Resolution || 'veja a referência',
        motivo: `${m.Severity} · ${m.Message || m.Description || ''}`.trim(),
        origem: `${r.Target}${linha}`,
        item: 'SEC-DEP-05',
        prioridade: PRIO[m.Severity] || 'P2',
        fonte: 'trivy',
      });
    }
  }
  return achados;
}

export function rodarTrivy(exe, raiz) {
  const r = spawnSync(exe, argumentosTrivy(raiz), { encoding: 'utf8', windowsHide: true, timeout: 180000, maxBuffer: 64 * 1024 * 1024 });
  if (r.error) throw r.error;
  const inicio = (r.stdout || '').indexOf('{');
  if (inicio < 0) throw new Error((r.stderr || 'sem saída').trim().split('\n').pop());
  return lerSaidaTrivy(JSON.parse(r.stdout.slice(inicio)));
}

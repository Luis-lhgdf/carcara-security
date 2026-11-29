// Varreduras agendadas: configuração, histórico, agenda do sistema e avisos. Sem dependências.
//
// Uma tarefa só no sistema (Agendador de Tarefas no Windows, crontab no macOS/Linux) roda
// `carcara-security varredura --rodar` uma vez por dia no horário escolhido. Esse comando lê a
// configuração e analisa os projetos que estão no dia (diário, semanal ou mensal), grava o
// histórico e avisa quando aparece algo novo.
//
// Arquivos (fora de qualquer projeto): ~/.carcara/varreduras.json e ~/.carcara/historico/*.jsonl.
// CARCARA_HOME troca a pasta (testes); CARCARA_SIMULAR_AGENDA=1 não mexe na agenda do sistema.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { validarAlvo, podeRodar, AMBIENTES } from '../agentes/pentest/index.mjs';

export const NOME_TAREFA = 'Carcara Security';
const MARCA_CRON = '# carcara-security varredura';
export const FREQUENCIAS = { 'todo dia': 1, 'toda semana': 7, 'todo mês': 30 };

export function pastaBase(env = process.env) {
  return env.CARCARA_HOME || path.join(os.homedir(), '.carcara');
}
const arquivoConfig = (env) => path.join(pastaBase(env), 'varreduras.json');
const pastaHistorico = (env) => path.join(pastaBase(env), 'historico');

export function configPadrao() {
  return { versao: 1, ativo: false, hora: '09:00', avisar: 'novo', notificar: true, projetos: [] };
}

export function lerConfig(env = process.env) {
  try {
    return { ...configPadrao(), ...JSON.parse(fs.readFileSync(arquivoConfig(env), 'utf8')) };
  } catch {
    return configPadrao();
  }
}

/** O que cada projeto verifica no agendamento. 'completo' (com IA) ainda não é agendável. */
export const TIPOS_AGENDAMENTO = { bibliotecas: 'Bibliotecas', pentest: 'Bibliotecas + pentest do site' };

/**
 * Site do pentest agendado: endereço válido, confirmação de que é da pessoa e o ambiente.
 * Agendado é sempre passivo (só leitura), mesmo em staging: teste ativo precisa de alguém olhando.
 */
export function validarSiteAgendado(site, nome = 'projeto') {
  let alvo;
  try {
    alvo = validarAlvo(site?.url);
  } catch (e) {
    throw new Error(`${nome}: ${e.message}`);
  }
  const ambiente = AMBIENTES.includes(site?.ambiente) ? site.ambiente : alvo.local ? 'local' : 'producao';
  const decisao = podeRodar({ alvo, modo: 'passivo', ambiente, responsavel: Boolean(site?.confirmado) });
  if (!decisao.ok) throw new Error(`${nome}: ${decisao.motivo}`);
  return { url: alvo.url.href, host: alvo.host, ambiente, confirmado: true, confirmadoEm: site.confirmadoEm || new Date().toISOString() };
}

/** Valida e normaliza o que veio da tela antes de gravar. Lança se um site de pentest estiver errado. */
export function normalizarConfig(c) {
  const hora = /^([01]\d|2[0-3]):[0-5]\d$/.test(c?.hora) ? c.hora : '09:00';
  const projetos = (Array.isArray(c?.projetos) ? c.projetos : [])
    .filter((p) => p && typeof p.pasta === 'string' && path.isAbsolute(p.pasta))
    .map((p) => ({
      pasta: path.resolve(p.pasta),
      nome: String(p.nome || path.basename(p.pasta)).slice(0, 80),
      ativo: Boolean(p.ativo),
      frequencia: FREQUENCIAS[p.frequencia] ? p.frequencia : 'todo dia',
      tipo: TIPOS_AGENDAMENTO[p.tipo] ? p.tipo : 'bibliotecas',
      site: p.tipo === 'pentest' ? validarSiteAgendado(p.site, path.basename(p.pasta)) : null,
    }));
  const vistos = new Set();
  return {
    versao: 1,
    ativo: Boolean(c?.ativo),
    hora,
    avisar: c?.avisar === 'sempre' ? 'sempre' : 'novo',
    notificar: c?.notificar !== false,
    projetos: projetos.filter((p) => !vistos.has(p.pasta.toLowerCase()) && vistos.add(p.pasta.toLowerCase())),
  };
}

export function gravarConfig(c, env = process.env) {
  fs.mkdirSync(pastaBase(env), { recursive: true });
  const cfg = normalizarConfig(c);
  fs.writeFileSync(arquivoConfig(env), JSON.stringify(cfg, null, 2) + '\n');
  return cfg;
}

// ---------- projetos ----------

const SINAIS = [
  ['package.json', 'Node.js'], ['requirements.txt', 'Python'], ['pyproject.toml', 'Python'], ['Pipfile', 'Python'],
  ['go.mod', 'Go'], ['pom.xml', 'Java'], ['build.gradle', 'Java'], ['build.gradle.kts', 'Kotlin'], ['composer.json', 'PHP'],
  ['Gemfile', 'Ruby'], ['Cargo.toml', 'Rust'], ['pubspec.yaml', 'Dart'], ['Dockerfile', 'Docker'], ['docker-compose.yml', 'Docker'],
];

/** Rótulo curto da stack pelos arquivos da raiz (e de um nível abaixo, para monorepos). Vazio se não parece projeto. */
export function stackDaPasta(pasta, { subpastas = true } = {}) {
  const achados = new Set();
  const olhar = (dir) => {
    let nomes;
    try {
      nomes = fs.readdirSync(dir);
    } catch {
      return [];
    }
    for (const [arq, rot] of SINAIS) if (nomes.includes(arq)) achados.add(rot);
    if (nomes.some((n) => /\.(csproj|sln)$/i.test(n))) achados.add('.NET');
    return nomes;
  };
  const nomes = olhar(pasta);
  for (const n of subpastas ? nomes : []) {
    if (n.startsWith('.') || n === 'node_modules' || n === 'vendor') continue;
    const sub = path.join(pasta, n);
    try {
      if (fs.statSync(sub).isDirectory()) olhar(sub);
    } catch {}
  }
  return [...achados].slice(0, 4).join(' · ');
}

const IGNORAR_PASTAS = /^(\.|node_modules$|\$|System Volume Information$|Windows$|ProgramData$|AppData$|Program Files)/i;

/** Atalhos do seletor de pastas: início, Documentos, Área de trabalho, pasta atual e unidades (Windows). */
export function atalhosDePastas(pastaAtual = process.cwd(), { home = os.homedir(), plataforma = process.platform, existe = fs.existsSync } = {}) {
  const lista = [{ nome: 'Início', caminho: home }];
  const primeira = (nomes) => nomes.map((n) => path.join(home, n)).find((p) => existe(p));
  const docs = primeira(['OneDrive/Documentos', 'OneDrive/Documents', 'Documentos', 'Documents']);
  if (docs) lista.push({ nome: 'Documentos', caminho: docs });
  const mesa = primeira(['OneDrive/Área de Trabalho', 'OneDrive/Desktop', 'Área de Trabalho', 'Desktop']);
  if (mesa) lista.push({ nome: 'Área de trabalho', caminho: mesa });
  if (pastaAtual && path.resolve(pastaAtual) !== path.resolve(home)) lista.push({ nome: 'Pasta atual', caminho: path.resolve(pastaAtual) });
  if (plataforma === 'win32') for (const l of 'CDEFGH') if (existe(`${l}:\\`)) lista.push({ nome: `${l}:`, caminho: `${l}:\\` });
  return lista;
}

/** Subpastas de uma pasta, para o seletor: as que parecem projeto vêm marcadas com a stack. */
export function listarPastas(caminho, limite = 300) {
  const atual = path.resolve(caminho);
  const nomes = fs
    .readdirSync(atual, { withFileTypes: true })
    .filter((d) => d.isDirectory() && !IGNORAR_PASTAS.test(d.name))
    .map((d) => d.name)
    .sort((a, b) => a.localeCompare(b, 'pt-BR', { sensitivity: 'base' }))
    .slice(0, limite);
  const pai = path.dirname(atual);
  return {
    caminho: atual,
    pai: pai !== atual ? pai : null,
    stack: stackDaPasta(atual, { subpastas: false }), // a pasta em si: GitHub/ não vira "Node.js" por causa dos projetos dentro
    pastas: nomes.map((nome, i) => {
      const p = path.join(atual, nome);
      return { nome, caminho: p, stack: i < 150 ? stackDaPasta(p) : '' };
    }),
  };
}

/** Pastas vizinhas (e a própria) que parecem projetos: o ponto de partida da lista na tela. */
export function projetosCandidatos(pastaAtual, limite = 40) {
  const atual = path.resolve(pastaAtual);
  const pai = path.dirname(atual);
  const pastas = new Set([atual]);
  try {
    for (const n of fs.readdirSync(pai)) {
      if (n.startsWith('.')) continue;
      const p = path.join(pai, n);
      try {
        if (fs.statSync(p).isDirectory()) pastas.add(p);
      } catch {}
    }
  } catch {}
  const lista = [];
  for (const p of pastas) {
    const stack = stackDaPasta(p);
    if (stack) lista.push({ pasta: p, nome: path.basename(p), stack });
    if (lista.length >= limite) break;
  }
  return { base: pai, projetos: lista };
}

// ---------- histórico ----------

const idHist = (pasta) => `${path.basename(pasta).replace(/[^\w.-]/g, '_').slice(0, 40)}-${crypto.createHash('sha1').update(path.resolve(pasta).toLowerCase()).digest('hex').slice(0, 8)}`;

export function lerHistorico(pasta, env = process.env) {
  try {
    return fs
      .readFileSync(path.join(pastaHistorico(env), idHist(pasta) + '.jsonl'), 'utf8')
      .split('\n')
      .filter(Boolean)
      .map((l) => JSON.parse(l));
  } catch {
    return [];
  }
}

export function registrarHistorico(entrada, env = process.env) {
  fs.mkdirSync(pastaHistorico(env), { recursive: true });
  fs.appendFileSync(path.join(pastaHistorico(env), idHist(entrada.pasta) + '.jsonl'), JSON.stringify(entrada) + '\n');
}

/** Últimas verificações de todos os projetos, mais recentes primeiro. */
export function historicoGeral(limite = 30, env = process.env) {
  let todas = [];
  try {
    for (const a of fs.readdirSync(pastaHistorico(env))) {
      if (!a.endsWith('.jsonl')) continue;
      for (const l of fs.readFileSync(path.join(pastaHistorico(env), a), 'utf8').split('\n')) if (l) todas.push(JSON.parse(l));
    }
  } catch {}
  return todas.sort((a, b) => b.ts.localeCompare(a.ts)).slice(0, limite);
}

/** Chaves estáveis dos achados, para comparar uma verificação com a anterior. */
export function chavesDosAchados(achados) {
  return achados.map((a) => ({ chave: `${a.id}|${a.pacote || ''}|${a.versao || ''}`, prioridade: a.prioridade, titulo: a.pacote ? `${a.pacote} ${a.versao}` : a.titulo, corrigida: a.corrigida || null }));
}

/** O que apareceu e o que sumiu desde a verificação anterior. */
export function diferenca(anterior, atual) {
  if (!anterior) return { primeira: true, novos: [], resolvidos: [] };
  const antes = new Set(anterior.achados.map((a) => a.chave));
  const agora = new Set(atual.achados.map((a) => a.chave));
  return {
    primeira: false,
    novos: atual.achados.filter((a) => !antes.has(a.chave)),
    resolvidos: anterior.achados.filter((a) => !agora.has(a.chave)),
  };
}

/** O projeto está no dia? Folga de 2 h para a tarefa diária que atrasa um pouco. */
export function estaNoDia(projeto, ultima, agora = new Date()) {
  if (!ultima) return true;
  const dias = FREQUENCIAS[projeto.frequencia] || 1;
  return agora - new Date(ultima.ts) >= dias * 864e5 - 2 * 36e5;
}

// ---------- rodar ----------

/**
 * Roda as varreduras. `analisar(pasta)` devolve { contagem, achados, relatorio }; `pentestar(site, pasta)`
 * faz o pentest passivo do site do projeto (tipo 'pentest') e devolve o mesmo formato.
 * todos=true ignora a frequência (botão "Verificar agora").
 */
export async function rodarVarreduras({ analisar, pentestar, todos = false, avisar = notificar, env = process.env, agora = () => new Date() }) {
  const cfg = lerConfig(env);
  const feitas = [];
  for (const p of cfg.projetos.filter((x) => x.ativo)) {
    const hist = lerHistorico(p.pasta, env);
    const ultima = hist.at(-1);
    if (!todos && !estaNoDia(p, ultima, agora())) continue;
    let entrada;
    try {
      if (!fs.existsSync(p.pasta)) throw new Error('pasta não existe mais');
      const r = await analisar(p.pasta);
      entrada = { ts: agora().toISOString(), pasta: p.pasta, nome: p.nome, tipo: p.tipo || 'bibliotecas', contagem: { ...r.contagem }, achados: chavesDosAchados(r.achados), relatorio: r.relatorio, semPacotes: Boolean(r.semPacotes) };
      if (p.tipo === 'pentest' && p.site && pentestar) {
        const s = await pentestar(p.site, p.pasta);
        for (const k of ['P0', 'P1', 'P2']) entrada.contagem[k] += s.contagem[k];
        entrada.achados.push(...chavesDosAchados(s.achados).map((a) => ({ ...a, chave: `site|${a.chave}`, titulo: `${p.site.host}: ${a.titulo}` })));
        entrada.site = p.site.host;
        entrada.relatorioSite = s.relatorio;
      }
    } catch (e) {
      entrada = { ts: agora().toISOString(), pasta: p.pasta, nome: p.nome, erro: String(e.message || e).slice(0, 300), contagem: null, achados: [] };
    }
    const anteriorValida = [...hist].reverse().find((h) => !h.erro);
    const dif = entrada.erro ? { primeira: false, novos: [], resolvidos: [] } : diferenca(anteriorValida, entrada);
    entrada.novos = dif.novos.length;
    entrada.resolvidos = dif.resolvidos.length;
    entrada.primeira = dif.primeira;
    registrarHistorico(entrada, env);
    feitas.push(entrada);

    const urgentesNovos = dif.novos.filter((a) => a.prioridade === 'P0' || a.prioridade === 'P1');
    if (cfg.notificar && !entrada.erro && (cfg.avisar === 'sempre' || urgentesNovos.length || (dif.primeira && (entrada.contagem.P0 || entrada.contagem.P1)))) {
      avisar(textoDoAviso(entrada, urgentesNovos), entrada.relatorio);
    }
  }
  return feitas;
}

export function textoDoAviso(entrada, urgentesNovos) {
  const titulo = `Carcará · ${entrada.nome}`;
  const { P0, P1, P2 } = entrada.contagem;
  if (urgentesNovos.length) {
    const a = urgentesNovos[0];
    const resto = urgentesNovos.length > 1 ? ` (+${urgentesNovos.length - 1})` : '';
    return { titulo, texto: `Falha nova ${a.prioridade}: ${a.titulo}${a.corrigida ? `. Atualize para ${a.corrigida}` : ''}${resto}.` };
  }
  if (!P0 && !P1 && !P2) return { titulo, texto: 'Nenhuma falha conhecida nas versões encontradas.' };
  return { titulo, texto: `P0 ${P0} · P1 ${P1} · P2 ${P2}${entrada.resolvidos ? ` · ${entrada.resolvidos} resolvidos` : ''}.` };
}

// ---------- aviso do sistema ----------

const xml = (s) => String(s).replace(/[<>&"']/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' })[c]);
const ps = (s) => "'" + String(s).replace(/'/g, "''") + "'";

/** Script PowerShell da notificação do Windows (separado para teste). Clicar abre o relatório. */
export function scriptNotificacaoWindows({ titulo, texto }, relatorio) {
  const abrir = relatorio ? ` activationType="protocol" launch="${xml('file:///' + relatorio.replace(/\\/g, '/'))}"` : '';
  const conteudo = `<toast${abrir}><visual><binding template="ToastGeneric"><text>${xml(titulo)}</text><text>${xml(texto)}</text></binding></visual></toast>`;
  return [
    '[Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime] | Out-Null',
    '[Windows.Data.Xml.Dom.XmlDocument, Windows.Data.Xml.Dom.XmlDocument, ContentType = WindowsRuntime] | Out-Null',
    '$x = New-Object Windows.Data.Xml.Dom.XmlDocument',
    `$x.LoadXml(${ps(conteudo)})`,
    "$app = '{1AC14E77-02E7-4E5D-B744-2EB1AE5198B7}\\WindowsPowerShell\\v1.0\\powershell.exe'",
    '[Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier($app).Show([Windows.UI.Notifications.ToastNotification]::new($x))',
  ].join('; ');
}

export function notificar(msg, relatorio) {
  if (process.env.CARCARA_SEM_NOTIFICACAO) return false;
  try {
    if (process.platform === 'win32') {
      spawnSync('powershell', ['-NoProfile', '-NonInteractive', '-Command', scriptNotificacaoWindows(msg, relatorio)], { windowsHide: true, timeout: 15000 });
    } else if (process.platform === 'darwin') {
      const q = (s) => '"' + String(s).replace(/["\\]/g, '\\$&') + '"';
      spawnSync('osascript', ['-e', `display notification ${q(msg.texto)} with title ${q(msg.titulo)}`], { timeout: 15000 });
    } else {
      spawnSync('notify-send', [msg.titulo, msg.texto], { timeout: 15000 });
    }
    return true;
  } catch {
    return false;
  }
}

// ---------- agenda do sistema ----------

/**
 * O comando que a tarefa diária roda. Instalado ou clonado: o node e a CLI que estão rodando agora.
 * Pelo npx (pasta temporária, some quando o cache é limpo): o npx com a versão fixada.
 */
export function comandoDaTarefa({ cli, node = process.execPath, versao, plataforma = process.platform }) {
  const temporario = /[\\/]_npx[\\/]/.test(cli);
  if (!temporario) return { exe: node, args: [cli, 'varredura', '--rodar'] };
  const p = plataforma === 'win32' ? path.win32 : path.posix;
  const npx = p.join(p.dirname(node), plataforma === 'win32' ? 'npx.cmd' : 'npx');
  return { exe: npx, args: ['-y', `carcara-security@${versao}`, 'varredura', '--rodar'] };
}

/** Script PowerShell que registra a tarefa (roda ao ligar, se o horário passou com o PC desligado). */
export function scriptTarefaWindows({ exe, args }, hora) {
  // powershell oculto chamando: & 'node.exe' 'carcara.mjs' 'varredura' '--rodar' (caminho no Windows não tem aspas duplas)
  const chamada = `& ${[exe, ...args].map(ps).join(' ')}`;
  return [
    `$a = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument ${ps(`-NoProfile -WindowStyle Hidden -Command "${chamada}"`)}`,
    `$t = New-ScheduledTaskTrigger -Daily -At ${ps(hora)}`,
    '$s = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit (New-TimeSpan -Hours 1)',
    `Register-ScheduledTask -TaskName ${ps(NOME_TAREFA)} -Description 'Varreduras agendadas do Carcará (npx carcara-security varredura)' -Action $a -Trigger $t -Settings $s -Force | Out-Null`,
  ].join('; ');
}

/** Linhas do crontab com a tarefa trocada (ou removida, com hora null). */
export function crontabCom(atual, comando, hora) {
  const linhas = atual.split('\n').filter((l) => l && !l.includes(MARCA_CRON));
  if (hora) {
    const [h, m] = hora.split(':').map(Number);
    const cmd = [comando.exe, ...comando.args].map((a) => `'${a.replace(/'/g, "'\\''")}'`).join(' ');
    linhas.push(`${m} ${h} * * * ${cmd} >/dev/null 2>&1 ${MARCA_CRON}`);
  }
  return linhas.join('\n') + '\n';
}

const simulando = (env) => Boolean(env.CARCARA_SIMULAR_AGENDA);

export function registrarTarefa(comando, hora, env = process.env) {
  if (simulando(env)) return { ok: true, simulado: true };
  if (process.platform === 'win32') {
    const r = spawnSync('powershell', ['-NoProfile', '-NonInteractive', '-Command', scriptTarefaWindows(comando, hora)], { encoding: 'utf8', windowsHide: true, timeout: 30000 });
    return r.status === 0 ? { ok: true } : { ok: false, erro: (r.stderr || r.error?.message || 'falhou').trim().slice(0, 400) };
  }
  const atual = spawnSync('crontab', ['-l'], { encoding: 'utf8' });
  const r = spawnSync('crontab', ['-'], { input: crontabCom(atual.status === 0 ? atual.stdout : '', comando, hora), encoding: 'utf8' });
  return r.status === 0 ? { ok: true } : { ok: false, erro: (r.stderr || 'crontab falhou').trim() };
}

export function removerTarefa(env = process.env) {
  if (simulando(env)) return { ok: true, simulado: true };
  if (process.platform === 'win32') {
    spawnSync('powershell', ['-NoProfile', '-NonInteractive', '-Command', `Unregister-ScheduledTask -TaskName ${ps(NOME_TAREFA)} -Confirm:$false -ErrorAction SilentlyContinue`], { windowsHide: true, timeout: 30000 });
    return { ok: true };
  }
  const atual = spawnSync('crontab', ['-l'], { encoding: 'utf8' });
  if (atual.status !== 0) return { ok: true };
  spawnSync('crontab', ['-'], { input: crontabCom(atual.stdout, null, null), encoding: 'utf8' });
  return { ok: true };
}

/** A tarefa existe no sistema? (null quando não dá para saber) */
export function tarefaRegistrada(env = process.env) {
  if (simulando(env)) return lerConfig(env).ativo;
  if (process.platform === 'win32') {
    const r = spawnSync('powershell', ['-NoProfile', '-NonInteractive', '-Command', `[bool](Get-ScheduledTask -TaskName ${ps(NOME_TAREFA)} -ErrorAction SilentlyContinue)`], { encoding: 'utf8', windowsHide: true, timeout: 20000 });
    return r.status === 0 ? r.stdout.trim() === 'True' : null;
  }
  const r = spawnSync('crontab', ['-l'], { encoding: 'utf8' });
  return r.status === 0 ? r.stdout.includes(MARCA_CRON) : false;
}

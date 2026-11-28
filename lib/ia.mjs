// Detecta qual IA a pessoa já tem, na ordem do PLANO.md. Só verifica presença: nunca lê o valor de chaves.

import { acharExecutavel } from './sistema.mjs';

export function detectarIa(env = process.env) {
  if (env.CLAUDECODE === '1') return { tipo: 'claude-code', rotulo: 'Claude Code (sessão atual)' };
  if (acharExecutavel('claude')) return { tipo: 'claude-cli', rotulo: 'Claude Code CLI (claude -p)' };
  if (acharExecutavel('codex')) return { tipo: 'codex', rotulo: 'Codex CLI (codex exec)' };
  if (env.ANTHROPIC_API_KEY) return { tipo: 'anthropic-api', rotulo: 'API da Anthropic (ANTHROPIC_API_KEY)' };
  if (env.OPENAI_API_KEY) return { tipo: 'openai-api', rotulo: 'API da OpenAI (OPENAI_API_KEY)' };
  if (acharExecutavel('ollama')) return { tipo: 'ollama', rotulo: 'Ollama local' };
  return null;
}

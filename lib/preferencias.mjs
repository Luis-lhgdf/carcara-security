// Preferências de quem usa o Carcará, em ~/.carcara/preferencias.json (CARCARA_HOME troca a pasta).
// Hoje só uma: abrir ou não a tela no navegador. O padrão é abrir.

import fs from 'node:fs';
import path from 'node:path';
import { pastaBase } from './varreduras.mjs';

const arquivo = (env) => path.join(pastaBase(env), 'preferencias.json');

export function lerPreferencias(env = process.env) {
  try {
    return JSON.parse(fs.readFileSync(arquivo(env), 'utf8'));
  } catch {
    return {};
  }
}

export function gravarPreferencia(chave, valor, env = process.env) {
  const prefs = { ...lerPreferencias(env), [chave]: valor };
  fs.mkdirSync(pastaBase(env), { recursive: true });
  fs.writeFileSync(arquivo(env), JSON.stringify(prefs, null, 2) + '\n');
  return prefs;
}

/**
 * Por que a tela não abre aqui, ou null quando abre. A tela é o padrão; fica fechada quando a
 * pessoa desligou, no CI ou numa máquina sem tela (servidor por SSH, Linux sem interface gráfica).
 */
export function motivoSemTela(env = process.env, plataforma = process.platform) {
  if (env.CARCARA_SEM_TELA) return 'CARCARA_SEM_TELA definida';
  if (lerPreferencias(env).tela === false) return 'desligada por você (npx carcara-security tela ligar)';
  if (env.CI || env.GITHUB_ACTIONS || env.BUILD_NUMBER) return 'rodando no CI';
  if (plataforma === 'linux' && !env.DISPLAY && !env.WAYLAND_DISPLAY) return 'sem interface gráfica';
  if (env.SSH_CONNECTION && plataforma !== 'win32' && !env.DISPLAY) return 'sessão SSH';
  return null;
}

export const telaPadrao = (env, plataforma) => motivoSemTela(env, plataforma) === null;

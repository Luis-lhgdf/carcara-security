# Changelog

Todas as mudanças que importam para quem usa o Carcará. O formato segue o
[Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/) e as versões seguem o
[Versionamento Semântico](https://semver.org/lang/pt-BR/).

Cada versão vira uma tag `vX.Y.Z` e uma [release no GitHub](https://github.com/Luis-lhgdf/carcara-security/releases).
A CLI avisa quando sai uma versão nova (veja [docs/usar.md](docs/usar.md#atualizar)).

## [Não lançado]

### Adicionado

- A skill `/carcara-security`, chamada sem um pedido, abre com o mascote, uma apresentação curta e
  as opções (checar bibliotecas, auditoria completa, analisar uma stack, entender como funciona)
  antes de rodar qualquer coisa. No Claude Code as opções aparecem como menu.

## [0.1.2] - 2026-11-29

### Mudado

- O nome completo, `carcara-security`, em tudo o que se usa:
  - skill: `skills/carcara-security`, comando `/carcara-security`;
  - plugin e marketplace do Claude Code: `/plugin install carcara-security@carcara-security`
    (quem instalou `carcara@carcara` remove e instala de novo);
  - comando instalado pelo npm: só `carcara-security` (o atalho `carcara` saiu);
  - pacote anexado às releases: `carcara-security.tgz`.
- Docs e site mostram a skill também no Claude Code:
  `npx skills add Luis-lhgdf/carcara-security -g -a claude-code`.

### Corrigido

- A skill indicava `npx carcara@0.1.0` para quem a instalou sem o repositório; agora é
  `npx carcara-security`.

## [0.1.1] - 2026-11-29

### Adicionado

- Publicado no npm como `carcara-security`: `npx carcara-security`. Instalado com
  `npm install -g carcara-security`, os comandos são `carcara-security` e `carcara`.

- Cada release publicada ganha o pacote `carcara.tgz` (`.github/workflows/release.yml`), que roda sem npm
  e sem Git: `npx -y https://github.com/Luis-lhgdf/carcara-security/releases/latest/download/carcara.tgz`.

### Mudado

- O comando recomendado deixou de ser `npx github:Luis-lhgdf/carcara-security`: ele chama o Git para
  baixar e executar código, e alguns antivírus (Kaspersky, por comportamento) barram essa sequência.
- README, docs, banner, demonstração animada e ajuda da CLI usam `npx carcara-security`.
- Página do projeto: https://luisfonseca.com.br/carcara-security.

## [0.1.0] - 2026-11-28

Primeira versão pública.

### Adicionado

- Agente de CVEs: lê lockfiles de npm, Composer, PyPI, Cargo e RubyGems, além de Dockerfile,
  compose, `.nvmrc`, `.tool-versions` e workflows do GitHub Actions.
- Casamento de versão pelo OSV (osv-scanner, se instalado, ou API do OSV), com prioridade P0/P1/P2
  por CISA KEV e EPSS e fim de suporte pelo endoflife.date.
- Avisos de pacote malicioso (`MAL-`), imagem `latest` e Action fixada por tag em vez de SHA.
- Modo `--stack` para analisar só a descrição da stack, sem pasta.
- CLI sem dependências: tela inicial com o mascote em pixel art, `cves` (com `--json` e
  `--falhar-em`) e `monitor`, que acompanha os eventos em `.carcara/eventos.jsonl`.
- Relatório em Markdown em `.carcara/relatorios/`, fora do Git.
- Plugin do Claude Code (`/carcara`), skill para Codex, Cursor e outros agentes, e o checklist
  `SEC-*` com 202 itens.
- Aviso de versão nova na tela inicial, no fim da análise e no `--json` (campo `atualizacao`).
- Uso sem npm: `npx github:Luis-lhgdf/carcara-security`.

[Não lançado]: https://github.com/Luis-lhgdf/carcara-security/compare/v0.1.2...HEAD
[0.1.2]: https://github.com/Luis-lhgdf/carcara-security/compare/v0.1.1...v0.1.2
[0.1.1]: https://github.com/Luis-lhgdf/carcara-security/releases/tag/v0.1.1
[0.1.0]: https://github.com/Luis-lhgdf/carcara-security/releases/tag/v0.1.0

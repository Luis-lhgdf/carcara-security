# Como o Carcará funciona

O que ele lê, como decide a prioridade, como se mantém atualizado e o que vai para a rede.

[← voltar ao README](../README.md)

## Como funciona

```
seu projeto ──► inventário ──► pergunta na hora ──► relatório P0/P1/P2
(lockfiles,     (nome + versão   OSV.dev · CISA KEV     com a versão que
 Dockerfile,     exata)          EPSS · endoflife.date   corrige cada falha
 workflows)
```

1. **Lê** as versões exatas que você usa: lockfiles, Dockerfile, `.nvmrc`, workflows.
2. **Pergunta** às bases públicas se alguma dessas versões é vulnerável, maliciosa ou fora de suporte.
3. **Prioriza** com dados de exploração real e diz para qual versão subir.
4. Com IA disponível, **explica** cada achado em português e roda o checklist `SEC-*`. Na auditoria
   completa, se você aceitar, ela também usa a skill
   [security-audit](https://github.com/cloudflare/security-audit-skill) da Cloudflare para caçar falhas no código.

## Sempre atualizado?

**Sim, sem precisar atualizar o Carcará.** Ele não guarda uma lista de vulnerabilidades: a cada
execução, consulta as bases públicas na hora.

| Aconteceu | Quando o Carcará avisa |
|---|---|
| Saiu uma CVE nova para uma lib que você usa | na próxima execução, assim que ela entra no OSV.dev (em geral, horas) |
| Uma CVE antiga passou a ser explorada por atacantes | sobe para **P0** em até 12 h (cache local do CISA KEV) |
| Publicaram uma versão maliciosa de um pacote | na próxima execução (avisos `MAL-` do OSV) |
| Sua versão do PHP, Node ou Python saiu de suporte | em até 24 h (cache do endoflife.date) |

O que **muda só com uma versão nova do Carcará**: o checklist `SEC-*`, as regras de prioridade e os
formatos de arquivo que ele sabe ler. Para não depender de lembrar de rodar, use as
[verificações agendadas](usar.md#agendar-verificações) (no seu computador) ou o
[workflow do GitHub](usar.md#github-ci) (no CI).

## Como decide

- **Vulnerável ou não:** quem decide é o [OSV.dev](https://osv.dev), pelo
  [osv-scanner](https://google.github.io/osv-scanner/) se estiver instalado ou pela API do OSV.
  **A IA nunca decide se uma versão é vulnerável**: ela só explica, verifica se o caminho afetado é
  usado no seu código e cobre o que a ferramenta não vê.
- **Funciona sem IA.** Sem IA, você recebe o relatório determinístico sem a camada explicativa.
- **Prioridade** (regras em [`lib/prioridade.mjs`](../lib/prioridade.mjs)):

| | Quando |
|---|---|
| **P0** agora | explorada ativamente ([CISA KEV](https://www.cisa.gov/known-exploited-vulnerabilities-catalog)), pacote malicioso (`MAL-` no OSV) ou crítica com [EPSS](https://www.first.org/epss/) ≥ 10% |
| **P1** próximo ciclo | alta ou crítica, EPSS ≥ 10% ou componente fora de suporte |
| **P2** backlog | média ou baixa, patch atrasado, fim de suporte em menos de 90 dias |

- **Fim de suporte** de runtimes, imagens Docker e frameworks: [endoflife.date](https://endoflife.date).
- **Além de CVE:** pacotes maliciosos, imagens `latest` e Actions fixadas por tag em vez de SHA.
  Muitos ataques de cadeia de suprimentos nunca recebem CVE.

### O que é lido

Lockfiles: `package-lock.json`, `yarn.lock`, `composer.lock`, `requirements*.txt`, `poetry.lock`,
`uv.lock`, `Cargo.lock`, `Gemfile.lock`. Com o osv-scanner instalado também entram `pnpm-lock.yaml`,
`go.sum`, `pom.xml`, `Pipfile.lock` e outros. Runtime: `Dockerfile`, `compose.yaml`, `.nvmrc`,
`.tool-versions`, `.python-version`, `composer.json` (`require.php`), `package.json` (`engines`) e
workflows do GitHub Actions.

### Privacidade

A CLI não lê segredos nem envia código. Para a rede vão só nomes e versões de pacotes públicos
(api.osv.dev), IDs de CVE (api.first.org), o catálogo KEV (cisa.gov) e nomes de produtos
(endoflife.date). Uma vez por dia, a CLI também lê a última release no GitHub (api.github.com) para
avisar de versão nova; `CARCARA_SEM_AVISO_DE_VERSAO=1` desliga. Eventos e relatórios ficam em `<projeto>/.carcara/`, que já vem com `.gitignore`
próprio.

## Monitor

Todo agente grava eventos em `.carcara/eventos.jsonl`; o monitor só lê esse arquivo e desenha a tela.
Por isso ele acompanha tanto a CLI quanto a skill rodando no Claude Code em outro terminal.

```json
{"ts":"2026-12-01T14:02:11Z","execucao":"a1b2c3d4","agente":"cves","tipo":"achado","prioridade":"P0","titulo":"lodash 4.17.15: Command Injection","id":"CVE-2021-23337","correcao":"atualizar para 4.17.21","fonte":"osv-api"}
```

Tipos: `inicio`, `progresso`, `achado`, `aviso`, `pedido_autorizacao`, `fim`.

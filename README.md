# Carcará

**Segurança em português para o seu projeto.** O Carcará é uma ferramenta agêntica que você instala
com um comando e roda no próprio projeto. Ele:

1. **Avisa sobre CVEs nas libs e versões que você usa**, incluindo as antigas: quem adota hoje uma
   versão afetada anos atrás também é avisado.
2. **Analisa o código e percorre um checklist de 202 itens** (`SEC-*`): segredos, autenticação, API,
   upload, banco, pagamentos, LGPD, VPS, Nginx/TLS…
3. **Faz pentest** com Nuclei passivo por padrão (v0.3). O modo ativo só roda em staging e com
   autorização.

A entrada pode ser uma pasta, um repositório ou só a descrição da stack (`"Laravel 10.48.2, PHP 8.2"`).

```
      ▄▄▄████▄▄
    ▄██████████▄      CARCARÁ
   ██▓▓▓▓◉▓▓▄▄▄▖      vigia a segurança do alto
   ██▓▓▓▓▓▓▓▀▀█▘
    ▀█▄▓▓▓▓▄█▀        [1] Auditoria completa     CVEs + código + checklist
      ▀▀████▀         [2] Só CVEs das libs       rápido, funciona sem IA
                      [3] Pentest                só em staging, pede autorização
                      [4] Abrir monitor
```

> **Estado:** v0.1. O agente de CVEs, os eventos, a CLI e o monitor já funcionam. A análise de código
> na CLI chega na v0.2 e o pentest na v0.3. O checklist completo já roda pela skill.

## Como instalar

| Modo | Comando | Para quem |
|---|---|---|
| CLI | `npx carcara` | qualquer pessoa com Node 22+ |
| Plugin do Claude Code | `/plugin marketplace add Luis-lhgdf/carcara-security` e depois `/plugin install carcara@carcara` | quem usa Claude Code |
| Skill portátil | `npx skills add Luis-lhgdf/carcara-security` | Codex, Cursor e outros agentes |
| GitHub Action | (v0.4) cron diário, só a parte determinística | CI |

## Uso rápido

```bash
npx carcara                                # tela inicial
npx carcara cves                           # CVEs da pasta atual
npx carcara cves ../meu-projeto --json     # saída para CI ou para a skill
npx carcara cves --stack "Django 4.2.1, PostgreSQL 15"
npx carcara cves --falhar-em P1            # código 2 se houver P0 ou P1 (use no CI)
npx carcara monitor                        # acompanha os agentes em outro terminal
```

No Claude Code, com o plugin instalado: `/carcara audite este projeto`.

## Como decide

- **Vulnerável ou não:** quem decide é o [OSV.dev](https://osv.dev), pelo
  [osv-scanner](https://google.github.io/osv-scanner/) se estiver instalado ou pela API do OSV.
  **A IA nunca decide se uma versão é vulnerável**: ela só explica, verifica se o caminho afetado é
  usado no seu código e cobre o que a ferramenta não vê.
- **Funciona sem IA.** Sem IA, você recebe o relatório determinístico sem a camada explicativa.
- **Prioridade** (regras em [`lib/prioridade.mjs`](lib/prioridade.mjs)):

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
(endoflife.date). Eventos e relatórios ficam em `<projeto>/.carcara/`, que já vem com `.gitignore`
próprio.

## Monitor

Todo agente grava eventos em `.carcara/eventos.jsonl`; o monitor só lê esse arquivo e desenha a tela.
Por isso ele acompanha tanto a CLI quanto a skill rodando no Claude Code em outro terminal.

```json
{"ts":"2026-12-01T14:02:11Z","execucao":"a1b2c3d4","agente":"cves","tipo":"achado","prioridade":"P0","titulo":"lodash 4.17.15: Command Injection","id":"CVE-2021-23337","correcao":"atualizar para 4.17.21","fonte":"osv-api"}
```

Tipos: `inicio`, `progresso`, `achado`, `aviso`, `pedido_autorizacao`, `fim`.

## Estrutura

```
.claude-plugin/      manifesto do plugin e do marketplace
skills/carcara/      a skill (protocolo do AGENTS.md adaptado)
cli/                 tela inicial, comandos e monitor (Node, sem dependências)
agentes/cves/        inventário, lockfiles, OSV, fim de suporte
lib/                 eventos, rede, prioridade (KEV/EPSS), relatório
AGENTS.md            protocolo do agente auditor (CLAUDE.md só importa este arquivo)
checklist/           índice dos 202 itens SEC-* e mapeamentos (Top 10:2025, ASVS 5.0, WSTG)
base/<tema>/         base de conhecimento: um tema por pasta, com checklist e referências
relatorios/MODELO.md modelo do relatório de auditoria completa
testes/              testes (node --test), sem rede
PLANO.md             decisões de arquitetura e roteiro
```

## Base de conhecimento

O Carcará nasceu de uma base de conhecimento de segurança **genérica e reutilizável**, compilada de
fontes públicas: OWASP (Top 10, API Security Top 10, ASVS, Cheat Sheets, WSTG), NIST, CWE,
documentação oficial e avisos de CVE. Cada tema tem regra, parâmetros, trade-offs e o
`referencias.md` com as fontes.

Temas: `fundamentos` (contexto, sem checklist) · `dependencias` · `segredos` · `autenticacao` ·
`sessao` · `api` · `upload` · `headers` · `banco` · `pagamentos` · `mensageria` · `rate-limit` ·
`captcha` · `infra-vps` · `nginx-tls` · `copias-de-seguranca` · `logs` · `privacidade` · `operacao`.

**Consulta humana:** comece pelo `README.md` do tema. Para partir de uma categoria do OWASP Top 10,
de um requisito do ASVS ou de um teste do WSTG, use [`checklist/mapeamentos.md`](checklist/mapeamentos.md).

**Relatórios ficam locais.** Um relatório de auditoria descreve infraestrutura real (rotas, versões,
falhas abertas): não vai para o Git nem para issue ou PR público.

## Roteiro

- **v0.1** plugin + skill, agente de CVEs, eventos, CLI com tela inicial e monitor, relatório.
- **v0.2** análise de código (Semgrep, Gitleaks, zizmor) e novos itens de supply chain
  (SEC-DEP-12 Actions por SHA, SEC-DEP-13 pacotes maliciosos).
- **v0.3** pentest: Nuclei passivo; ativo e Strix só com flag, staging e autorização.
- **v0.4** mascote animado, hook que checa pacote antes de instalar, GitHub Action com cron.

## Como contribuir

1. Código: `npm test` precisa passar. Sem dependências de runtime novas sem discussão em issue.
2. Conhecimento: siga o formato dos `checklist.md` (ver [`checklist/INDICE.md`](checklist/INDICE.md)),
   um assunto por arquivo, `> **Revisado em:** AAAA-MM-DD` no topo, fontes oficiais no
   `referencias.md`. Nunca inclua nome de projeto ou cliente, caminho local, segredo, IP, domínio
   privado ou dado pessoal. Rode `python scripts/verificar-links.py` (0 problemas).
3. Commits em português.

Vulnerabilidade no próprio Carcará: veja [SECURITY.md](SECURITY.md). Nada de issue pública.

## Licença

[MIT](LICENSE)

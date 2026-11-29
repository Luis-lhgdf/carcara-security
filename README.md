<p align="center">
  <img src="assets/banner.svg" alt="Carcará: segurança do seu projeto" width="100%">
</p>

<p align="center">
  <a href="https://github.com/Luis-lhgdf/carcara-security/actions/workflows/ci.yml"><img src="https://github.com/Luis-lhgdf/carcara-security/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/licen%C3%A7a-MIT-EEE1CF" alt="Licença MIT"></a>
  <img src="https://img.shields.io/badge/node-22%2B-EEE1CF" alt="Node 22+">
  <img src="https://img.shields.io/badge/depend%C3%AAncias-0-FD4C00" alt="Zero dependências">
</p>

<p align="center">
  <a href="https://luisfonseca.com.br/carcara"><b>Veja funcionando →</b></a>
</p>

# Carcará

**Segurança para o seu projeto.** O Carcará é uma ferramenta agêntica que você instala
com um comando e roda no próprio projeto. Ele:

1. **Avisa sobre CVEs nas libs e versões que você usa**, incluindo as antigas: quem adota hoje uma
   versão afetada anos atrás também é avisado.
2. **Analisa o código e percorre um checklist de 202 itens** (`SEC-*`): segredos, autenticação, API,
   upload, banco, pagamentos, LGPD, VPS, Nginx/TLS…
3. **Faz pentest** com Nuclei passivo por padrão (v0.3). O modo ativo só roda em staging e com
   autorização.

A entrada pode ser uma pasta, um repositório ou só a descrição da stack (`"Laravel 10.48.2, PHP 8.2"`).

> **Estado:** v0.1. O agente de CVEs, os eventos, a CLI e o monitor já funcionam. A análise de código
> na CLI chega na v0.2 e o pentest na v0.3. O checklist completo já roda pela skill.

## Comece em 1 minuto

1. Tenha o [Node.js 22 ou mais novo](https://nodejs.org).
2. Na pasta do **seu** projeto, rode:

   ```bash
   npx carcara
   ```

   > O pacote ainda não está publicado no npm. Até lá, use direto do repositório:
   > `git clone https://github.com/Luis-lhgdf/carcara-security` e
   > `node carcara-security/cli/carcara.mjs` dentro da pasta do seu projeto.

3. Escolha **[2] Só CVEs das libs**. Funciona sem IA, sem cadastro e sem chave de API.
4. Leia o relatório em `.carcara/relatorios/`. Essa pasta já vem fora do Git.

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
4. Com IA disponível, **explica** cada achado em português e roda o checklist `SEC-*`.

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
formatos de arquivo que ele sabe ler. Para não depender de lembrar de rodar, a v0.4 traz uma
GitHub Action com execução diária.

## Usar agora

### Claude Code

```text
/plugin marketplace add Luis-lhgdf/carcara-security
/plugin install carcara@carcara
/carcara
```

O último comando roda na pasta do projeto: a IA lista as falhas, explica cada uma e propõe a correção.

### Codex, Cursor e outros agentes

```bash
npx skills add Luis-lhgdf/carcara-security
```

Ou cole este pedido no agente, com o projeto aberto:

```text
Rode o Carcará neste projeto: clone https://github.com/Luis-lhgdf/carcara-security numa pasta
temporária, execute `node <pasta>/cli/carcara.mjs cves .` aqui e me explique os achados P0 e P1
em palavras simples, com a versão para a qual atualizar.
```

### GitHub (CI)

Salve em `.github/workflows/carcara.yml`. Roda a cada push e toda segunda, e falha se aparecer um P0:

```yaml
name: carcara
on:
  push:
  schedule:
    - cron: "0 9 * * 1"
permissions:
  contents: read
jobs:
  cves:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
      - uses: actions/setup-node@949feb2413d6458794dcd2491c4babbbce0c15c1 # v7.1.0
        with:
          node-version: 22
      - run: git clone --depth 1 https://github.com/Luis-lhgdf/carcara-security /tmp/carcara
      - run: node /tmp/carcara/cli/carcara.mjs cves . --falhar-em P0
```

> Em repositório público, o log do Actions é público e mostra os achados. A Action oficial, com
> alerta por canal privado, chega na v0.4.

### Terminal

```bash
git clone https://github.com/Luis-lhgdf/carcara-security
cd meu-projeto
node ../carcara-security/cli/carcara.mjs
```

Node 22 ou mais novo. Quando o pacote estiver no npm, vira só `npx carcara`.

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

## Créditos

O Carcará é um orquestrador: o trabalho pesado é feito por projetos e bases públicas de outras
pessoas, chamados como programas externos ou consultados pela API. Nenhum código deles foi copiado
para cá.

**Dados consultados a cada execução**

| Fonte | Mantido por | O que fornece |
|---|---|---|
| [OSV.dev](https://osv.dev) ([código](https://github.com/google/osv.dev), Apache-2.0) | Google e comunidade | vulnerabilidades e pacotes maliciosos por versão; os dados seguem a licença de cada fonte agregada |
| [CISA KEV](https://www.cisa.gov/known-exploited-vulnerabilities-catalog) | CISA (governo dos EUA) | CVEs com exploração ativa confirmada |
| [EPSS](https://www.first.org/epss/) | FIRST.org | probabilidade de exploração nos próximos 30 dias |
| [endoflife.date](https://endoflife.date) ([código](https://github.com/endoflife-date/endoflife.date), MIT) | comunidade | datas de fim de suporte |

**Ferramentas chamadas quando estão instaladas**

| Ferramenta | Licença | Uso no Carcará |
|---|---|---|
| [osv-scanner](https://github.com/google/osv-scanner) | Apache-2.0 | leitura de lockfiles com cobertura maior (v0.1) |
| [Trivy](https://github.com/aquasecurity/trivy) | Apache-2.0 | imagens e sistema operacional (planejado) |
| [Semgrep](https://github.com/semgrep/semgrep) | LGPL-2.1 | padrões inseguros no código (v0.2) |
| [Gitleaks](https://github.com/gitleaks/gitleaks) | MIT | segredos no repositório (v0.2) |
| [zizmor](https://github.com/zizmorcore/zizmor) | MIT | workflows do GitHub Actions (v0.2) |
| [Nuclei](https://github.com/projectdiscovery/nuclei) | MIT | pentest passivo (v0.3) |
| [Strix](https://github.com/usestrix/strix) | Apache-2.0 | pentest com IA, só em staging (v0.3) |

A base de conhecimento se apoia em material público do [OWASP](https://owasp.org) (Top 10, ASVS,
WSTG, Cheat Sheets), [NIST](https://www.nist.gov) e [CWE](https://cwe.mitre.org); as fontes de cada
tema estão no `referencias.md` da pasta. O mascote em pixel art foi feito para o projeto
(`scripts/gerar-arte.mjs`) e segue a licença MIT.

## Licença

[MIT](LICENSE)

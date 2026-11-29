# Carcará — plano do projeto

> Documento de passagem: resume as decisões tomadas antes de começar o código.
> Claude Code: leia este arquivo inteiro, depois `AGENTS.md` e `checklist/INDICE.md`, antes de criar qualquer coisa.

## O que é

Ferramenta agêntica de segurança, em português, que qualquer pessoa instala com um comando e roda no próprio projeto. Ela:

1. **Alerta sobre CVEs pelas libs e versões usadas**, incluindo vulnerabilidades antigas (quem adota hoje uma versão afetada anos atrás também é avisado).
2. **Analisa o código** (padrões inseguros, segredos, workflows do GitHub Actions e o checklist `SEC-*`).
3. **Faz pentest** (Nuclei passivo por padrão; Strix opcional, só em staging e com autorização).

Entrada: uma pasta ou repositório, ou apenas a descrição da stack ("Laravel 10, PHP 8.2, MySQL 8").

## Nomes

- Marca: **Carcará** (falcão brasileiro que vigia do alto; é também o mascote)
- Repositório: `Luis-lhgdf/carcara-security` (projeto novo; a base de conhecimento e o checklist vieram de um projeto anterior, sem o histórico dele)
- Pacote npm e comando: `carcara-security` → `npx carcara-security` (instalado: `carcara`)
- Reservar também no npm: `carcara-security` e `carcara-sec` (evita pacote impostor)

## Decisões de arquitetura

- **Um repositório só**, com módulos. Não separar em três repositórios: o checklist, o relatório e a priorização são compartilhados.
- **Orquestrador, não fork.** Chamar ferramentas existentes como programas externos: osv-scanner, Trivy, Semgrep, Gitleaks, zizmor, Nuclei, Strix. Verificar se estão instaladas e oferecer instalar o que faltar.
- **Casamento de versão é determinístico.** Quem decide se uma versão é vulnerável é o osv-scanner/Trivy/OSV, nunca o LLM. A IA só inventaria casos ambíguos, interpreta e explica.
- **O alerta de CVE funciona sem IA.** Se nenhuma IA estiver disponível, roda a parte determinística e gera o relatório sem a camada explicativa.
- **Usa a IA que a pessoa já tem**, nesta ordem: dentro do Claude Code (skill/plugin); fora dele, `claude -p`, `codex exec`, `ANTHROPIC_API_KEY`/`OPENAI_API_KEY`, ou Ollama local.
- **Além de CVEs**, verificar pacotes maliciosos (IDs `MAL-` no OSV), versões que ficaram comprometidas por poucas horas e Actions fixadas por tag em vez de SHA. Muitos ataques atuais nunca recebem CVE.
- **Priorização** com CISA KEV e EPSS, no formato P0/P1/P2 que já existe no `AGENTS.md`.

## Distribuição

| Modo | Como instala | Observação |
|---|---|---|
| Plugin do Claude Code | `/plugin marketplace add Luis-lhgdf/carcara-security` | Skills, hooks, output style do mascote |
| Skill portátil | `npx skills add Luis-lhgdf/carcara-security` | Funciona em Codex, Cursor etc. |
| CLI standalone | `npx carcara` | Tela inicial com mascote e monitor |
| GitHub Action | workflow com `schedule` (cron diário) | Só a parte determinística; alertas por canal privado, nunca issue pública |

Limitações conhecidas do plugin: não consegue configurar a status line principal (só `agent` e `subagentStatusLine`); evitar a pasta `bin/` se quiser compatibilidade com claude.ai/Cowork.

## Experiência no terminal

**Tela inicial (`npx carcara`)**: mascote, projeto detectado, IA detectada e opções:

```
[1] Auditoria completa     CVEs + código + checklist
[2] Só CVEs das libs       rápido, funciona sem IA
[3] Pentest                só em staging, pede autorização
[4] Abrir monitor
```

**Monitor (`npx carcara monitor`)**: mostra cada agente trabalhando (inventário, cves, código, pentest), os achados aparecendo por prioridade e o relatório sendo montado. Atalhos: ver relatório, autorizar pentest, pausar, sair.

**Como o monitor funciona**: todo agente grava eventos em `.carcara/eventos.jsonl` (no `.gitignore`), e o monitor só lê esse arquivo e desenha a tela. Assim ele acompanha tanto a CLI quanto o Claude Code rodando a skill em outro terminal. Exemplo de evento:

```json
{"ts":"2026-12-01T14:02:11Z","agente":"cves","tipo":"achado","prioridade":"P0","titulo":"PHP 8.3.20 afetado por PHP2Shell","id":"CVE-2026-109619","correcao":"atualizar para 8.3.36","fonte":"osv"}
```

Tipos de evento sugeridos: `inicio`, `progresso`, `achado`, `aviso`, `pedido_autorizacao`, `fim`.

## Estrutura do repositório

```
carcara-security/
├── .claude-plugin/plugin.json   # manifesto do plugin
├── skills/carcara/SKILL.md      # o cérebro (protocolo do AGENTS.md adaptado)
├── base/                        # conhecimento e checklist (já existe)
├── checklist/                   # índice dos itens SEC-* (já existe)
├── agentes/
│   ├── cves/                    # inventário + osv-scanner/Trivy
│   ├── codigo/                  # Semgrep, Gitleaks, zizmor + checklist
│   └── pentest/                 # Nuclei passivo; Strix opcional
├── hooks/                       # checar pacote antes de instalar
├── cli/                         # Node/TypeScript + Ink: tela inicial e monitor
├── action/                      # GitHub Action com cron
└── PLANO.md                     # este arquivo
```

## Escopo da v0.1

1. Manifesto do plugin e `skills/carcara/SKILL.md` apontando para o protocolo existente.
2. Agente de CVEs: detectar lockfiles e runtime (Dockerfile, `composer.json`, `.nvmrc`, `.tool-versions`, workflows), rodar `osv-scanner`, normalizar o resultado em eventos.
3. Gravação de eventos em `.carcara/eventos.jsonl`.
4. CLI mínima: tela inicial com as opções e um monitor simples lendo o arquivo de eventos.
5. Relatório em Markdown em `.carcara/relatorios/`, fora do Git.

Depois: v0.2 análise de código e novos itens de supply chain (SEC-DEP-12 Actions por SHA + zizmor; SEC-DEP-13 pacotes maliciosos) → v0.3 pentest → v0.4 mascote animado, hook de pré-instalação e Action com cron.

## Regras que não mudam

- Manter as regras invioláveis do `AGENTS.md`: não ler segredos, produção só leitura, teste ativo só com autorização, mascarar dados pessoais, relatórios fora do Git.
- Nuclei: só templates passivos por padrão; ativos e Strix exigem flag explícita, URL de staging e autorização registrada no relatório.
- Segurança do próprio projeto desde o primeiro dia: npm com trusted publishing e provenance, 2FA, dependências fixadas, Actions por SHA, sem `curl | bash` como instalação principal, e rodar o próprio Carcará no repositório.

## Referências principais

- Nuclei: https://github.com/projectdiscovery/nuclei — modelo de templates comunitários; separação passivo/ativo; detecção automática da stack.
- Strix: https://github.com/usestrix/strix — IA configurada por variáveis de ambiente; modo headless para CI; distribuição como skill + CLI; sandbox em Docker.
- Motores: osv-scanner, Trivy, Grype, Semgrep, Gitleaks, zizmor, OWASP Dependency-Track.
- Dados: OSV.dev, GitHub Advisory Database, NVD, CISA KEV, EPSS, endoflife.date, páginas oficiais dos projetos.
- Plugins do Claude Code: https://code.claude.com/docs/en/plugins-reference

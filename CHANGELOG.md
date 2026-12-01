# Changelog

Todas as mudanças que importam para quem usa o Carcará. O formato segue o
[Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/) e as versões seguem o
[Versionamento Semântico](https://semver.org/lang/pt-BR/).

Cada versão vira uma tag `vX.Y.Z` e uma [release no GitHub](https://github.com/Luis-lhgdf/carcara-security/releases).
A CLI avisa quando sai uma versão nova (veja [docs/usar.md](docs/usar.md#atualizar)).

## [Não lançado]

## [0.3.2] - 2026-12-01

### Adicionado

- **Skill `security-audit` da Cloudflare** como ferramenta opcional da etapa Código: aparece em
  `npx carcara-security ferramentas` e em Configurações, com instalação confirmada pelo instalador
  `skills`. Na auditoria completa, a IA pergunta antes de usá-la (perfil e escopo), grava a saída em
  `.carcara/security-audit/` e traz os achados confirmados para o relatório como P0/P1/P2 ligados aos
  itens `SEC-*`; os que faltam validar viram `NÃO TESTÁVEL`.

### Corrigido

- `ferramentas`: coluna de nomes mais larga, para os nomes longos não desalinharem a lista.
- Créditos: Semgrep, Gitleaks e zizmor aparecem como v0.4, a versão em que entram.

## [0.3.1] - 2026-11-29

### Corrigido

- Menu do terminal: dentro de Configurações e Agendar, **q** (ou Esc) fecha a tela e volta ao menu;
  antes o terminal ficava preso esperando a tela. Vindo do menu, toda opção volta para ele no fim.

## [0.3.0] - 2026-11-29

### Adicionado

- **Pentest:** `npx carcara-security pentest <url>` testa o site no ar de fora para dentro.
  - Pergunta antes se o site é da pessoa (ou se há autorização por escrito) e o ambiente; sem
    isso, não testa. Pelo agente: `--sou-responsavel --ambiente producao|staging|local`.
  - Passivo por padrão, até em produção: só GET/HEAD/OPTIONS, até 60 requisições, só no host
    informado. Transporte (HTTPS, TLS 1.0/1.1, certificado), cabeçalhos, cookies, CORS, TRACE,
    arquivos expostos (`.git`, `.env` só com os nomes, dumps, `phpinfo`, Actuator, docs da API,
    source maps), página de erro com detalhes internos e versões expostas (OSV + endoflife.date).
    Cada arquivo é conferido pelo conteúdo, para não dar falso positivo em "200 para tudo".
  - Ativo (`--ativo`) só em staging/local, com `AUTORIZO <host>` (ou `--autorizo <host>`
    pelo agente), registrado no relatório. Produção + ativo é recusado.
  - Nuclei opcional: no passivo, só templates seguros (sem intrusive, dos, fuzz, bruteforce).
  - Tela própria (Alvo, Transporte, Cabeçalhos, Exposição, Versões, Relatório) e relatório com
    "Como validar" para cada item.
- **Menu novo**, igual no terminal e na skill: [1] Completo (bibliotecas, código, checklist e pentest
  do site, com a IA; pergunta antes se há site, se é seu e o ambiente), [2] Bibliotecas, [3] Pentest,
  [4] Varreduras, [5] Configurações. Cada opção abre uma tela. O monitor de terminal saiu do menu.
- **Configurações** numa tela: tela ligada ou não, aviso de versão nova e ferramentas, com botão de
  instalar que pede confirmação (`npx carcara-security configuracoes`).
- **Ferramentas** (`lib/ferramentas.mjs`): registro único de osv-scanner, Trivy e Nuclei (e das que
  vêm depois). `npx carcara-security ferramentas` lista e `--instalar <id>` instala com confirmação,
  pelo gerenciador de pacotes. Quadro **Cobertura** na tela, no terminal, no relatório e no JSON: o
  que rodou e o que faria diferença instalar naquele projeto.
- **Trivy** (opcional): com Dockerfile ou docker-compose no projeto, `trivy config` confere a
  configuração das imagens (SEC-DEP-05).
- Na auditoria completa, o pentest do site vira um cartão próprio na tela ("pentest do site").
- **Agendar** (antes "varreduras"): menu [4] Agendar, tela "Agendar verificações" e comando
  `npx carcara-security agendar` (`varredura` continua funcionando). Cada projeto escolhe o que
  verificar: bibliotecas, ou bibliotecas + pentest do site (endereço, ambiente e confirmação de que o
  site é da pessoa, guardada com a data; sempre passivo no agendamento). Completo com IA aparece como
  "em breve". A lista começa vazia: os projetos entram um a um por um seletor de pastas na própria
  tela (atalhos para Início, Documentos, Área de trabalho e unidades; pastas que parecem projeto vêm
  marcadas), e cada um tem botão para sair da lista.
- `testes/site-de-teste.mjs`: site local com falhas de propósito (e um "seguro" que responde 200
  para tudo) para testar o pentest sem tocar em site de ninguém.

### Mudado

- Roteiro: pentest na v0.3, análise de código na v0.4.
- Detecção de programas no Windows enxerga os "alias de execução" da Microsoft Store (como o winget).

## [0.2.4] - 2026-11-29

### Mudado

- **Tela redesenhada**, na verificação das bibliotecas e na auditoria completa:
  - "preparando" com barra em movimento e tempo correndo desde que a página abre, em vez de
    números zerados parados;
  - cada etapa ganha ✓ e o tempo que levou quando termina; a que está rodando mostra o tempo
    correndo;
  - a contagem de achados sobe a cada achado, em vez de aparecer só no fim;
  - na auditoria, um cartão por agente (frente) com o que está fazendo, os achados e o tempo, e
    "3 agentes trabalhando de 5"; abaixo do log, quanto tempo desde a última novidade;
  - fim claro: "Auditoria concluída" ou "Bibliotecas verificadas", com o resumo e os botões
    **Ver relatório** (formatado na própria página), **Copiar caminho** e **Baixar .md**.
- `evento --frente "<nome>"`: cada subagente registra o próprio progresso; o fim de uma frente só
  fecha o cartão dela. A skill pede isso ao dividir o trabalho.
- Tela inicial e `auditoria` no terminal: Enter escolhe a opção 1, e tecla inválida pergunta de
  novo (antes, o menu saía sem fazer nada).

## [0.2.3] - 2026-11-29

### Mudado

- **Todo caminho chega à experiência completa** (menu, tela ao vivo, bibliotecas, código e
  checklist de 202 itens), não só o plugin:
  - `npx carcara-security agente` entrega a qualquer agente de IA as mesmas instruções da skill,
    com a pasta do protocolo, do checklist e da base que já vêm no pacote do npm;
  - o pedido para colar (README, docs e site) passou a usar esse comando: antes ele só verificava
    as bibliotecas;
  - a skill instalada sozinha lê o checklist e a base do pacote do npm (`npx carcara-security
    caminho`) em vez de baixar do GitHub;
  - no terminal, `npx carcara-security auditoria` (e a opção 1 da tela inicial) pergunta e abre o
    Claude Code ou o Codex instalado nesta pasta, com o pedido pronto; sem nenhum, mostra o pedido
    para colar.

## [0.2.2] - 2026-11-29

### Mudado

- **A tela abre por padrão** em toda análise (`cves`, `auditoria`, tela inicial, skill), no
  terminal ou pelo agente. Para não abrir: `npx carcara-security tela desligar` (salvo em
  `~/.carcara/preferencias.json`; `tela ligar` volta), `--sem-tela` só daquela vez ou
  `CARCARA_SEM_TELA=1`. No CI e em máquina sem interface gráfica ela não abre.
- Na auditoria completa a skill sempre abre a tela da auditoria e roda as bibliotecas com
  `--sem-tela`, para não abrir duas abas.

### Corrigido

- Sem ninguém abrir a página (sem navegador), a análise não espera mais 20 s: fecha a tela em até
  15 s (30 s na auditoria), contando o navegador que demora para abrir.
- Sem `xdg-open`/`open` no sistema, abrir o navegador derrubava a CLI; agora só imprime a URL.

## [0.2.1] - 2026-11-29

Lançada no GitHub, não no npm: as mudanças chegam ao npm na 0.2.2.

### Adicionado

- Tela da **auditoria completa**: `npx carcara-security acompanhar [pasta]` abre uma página que
  segue `.carcara/eventos.jsonl` e mostra as bibliotecas, a etapa "Checklist" com cada tema e os
  achados da IA entrando ao vivo, até o fim da auditoria. Antes, a tela fechava ao terminar as
  bibliotecas e o resto ficava só no chat.
- `npx carcara-security evento [pasta] --tipo achado --prioridade P1 --titulo … --correcao …`: a IA
  registra o progresso da auditoria sem montar JSON à mão.
- A skill abre essa tela na auditoria completa (se a pessoa quiser) e registra os passos.

### Corrigido

- `cves --tela` podia deixar o processo vivo por até 5 min depois de terminar (temporizadores e
  conexões keep-alive do navegador seguravam o servidor local).
- A skill instalada sozinha não tenta mais listar a pasta da CLI local antes de usar o npx.

## [0.2.0] - 2026-11-29

### Adicionado

- **Varreduras agendadas:** `npx carcara-security varredura` abre uma tela no navegador (só em
  `127.0.0.1`, com chave aleatória) para escolher projetos, frequência (dia, semana, mês), horário e
  quando avisar. Ativar registra uma tarefa só no sistema (Agendador de Tarefas no Windows, crontab
  no macOS/Linux) que roda `varredura --rodar`, grava o histórico em `~/.carcara/historico/`,
  compara com a verificação anterior e mostra uma notificação quando aparece P0 ou P1 novo.
  "Verificar agora" e "Desativar" na mesma tela.
- **Tela ao vivo:** `cves --tela` abre uma página local com as etapas, o log, a contagem e o que
  corrigir primeiro, para quem roda pelo agente e não vê o terminal.
- Leitura de mais formatos: `pnpm-lock.yaml`, `Pipfile.lock`, `go.sum`/`go.mod`, `pom.xml`
  (com `${propriedades}`), Gradle, `packages.lock.json` e `.csproj` do NuGet, `pyproject.toml` sem lock.
- Avisos do que ficou de fora: dependências sem versão exata, código sem manifesto por pasta e
  "nenhuma biblioteca foi lida" no terminal e no relatório.
- `--stack` acha bibliotecas pelo nome (`pypi:Pillow`, `grupo:artefato` do Maven, `vendor/pacote`,
  módulo Go, pacote npm com escopo) e avisa quando o nome é ambíguo.
- A skill `/carcara-security`, chamada sem um pedido, abre com o mascote, uma apresentação curta e
  as opções (checar bibliotecas, auditoria completa, analisar uma stack, entender como funciona)
  antes de rodar qualquer coisa. No Claude Code as opções aparecem como menu. Oferece `--tela` e
  conta das varreduras agendadas.

### Mudado

- Roteiro: análise de código passa para a v0.3 e pentest para a v0.4.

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

[Não lançado]: https://github.com/Luis-lhgdf/carcara-security/compare/v0.3.2...HEAD
[0.3.2]: https://github.com/Luis-lhgdf/carcara-security/compare/v0.3.1...v0.3.2
[0.3.1]: https://github.com/Luis-lhgdf/carcara-security/compare/v0.3.0...v0.3.1
[0.3.0]: https://github.com/Luis-lhgdf/carcara-security/compare/v0.2.4...v0.3.0
[0.2.4]: https://github.com/Luis-lhgdf/carcara-security/compare/v0.2.3...v0.2.4
[0.2.3]: https://github.com/Luis-lhgdf/carcara-security/compare/v0.2.2...v0.2.3
[0.2.2]: https://github.com/Luis-lhgdf/carcara-security/compare/v0.2.1...v0.2.2
[0.2.1]: https://github.com/Luis-lhgdf/carcara-security/compare/v0.2.0...v0.2.1
[0.2.0]: https://github.com/Luis-lhgdf/carcara-security/compare/v0.1.2...v0.2.0
[0.1.2]: https://github.com/Luis-lhgdf/carcara-security/compare/v0.1.1...v0.1.2
[0.1.1]: https://github.com/Luis-lhgdf/carcara-security/releases/tag/v0.1.1
[0.1.0]: https://github.com/Luis-lhgdf/carcara-security/releases/tag/v0.1.0

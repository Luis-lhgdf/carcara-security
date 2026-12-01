# Usar o Carcará

Todas as formas de rodar, com os comandos completos.

[← voltar ao README](../README.md)

## Cole no seu agente

O jeito mais fácil. Funciona no Claude Code, Codex, Cursor e em qualquer agente que rode comandos:

```text
Quero checar a segurança deste projeto com o Carcará (https://github.com/Luis-lhgdf/carcara-security).
Na pasta do projeto, rode `npx -y carcara-security agente` e siga as instruções que ele mostrar.
Precisa de Node 22 ou mais novo: se faltar, me diga como instalar. Se o antivírus bloquear, não
desative: me avise.
```

## Claude Code

```text
/plugin marketplace add Luis-lhgdf/carcara-security
/plugin install carcara-security@carcara-security
/carcara-security
```

O último comando roda na pasta do projeto: a IA lista as falhas, explica cada uma e propõe a correção.

Prefere skill a plugin? Também funciona no Claude Code:

```bash
npx skills add Luis-lhgdf/carcara-security -g -a claude-code
```

A skill fica em `~/.claude/skills/carcara-security`, vale para todos os projetos, e o comando é o mesmo:
`/carcara-security` (abra uma sessão nova do Claude Code para ela aparecer). Sem o `-a claude-code`, o
instalador pergunta os agentes e o Claude Code vem desmarcado: a skill vai para `.agents/skills`,
que o Claude Code não lê. Sem a ferramenta `skills`,
copie a pasta [`skills/carcara-security`](../skills/carcara-security) do repositório para um desses lugares.

## Codex, Cursor e outros agentes

```bash
npx skills add Luis-lhgdf/carcara-security
```

Depois é só pedir "rode o carcará neste projeto". Sem instalar nada, use o [pedido pronto](#cole-no-seu-agente): ele
chega à mesma experiência, porque o comando `agente` entrega à IA as mesmas instruções da skill.

**Plugin, skill ou pedido?** Os três fazem a mesma coisa: menu, tela, bibliotecas, código e checklist.
O plugin guarda o checklist e a base no computador (no Claude Code). A skill e o pedido leem do pacote do
npm, na hora, e funcionam em qualquer agente.

## GitHub (CI)

Salve em `.github/workflows/carcara-security.yml`. Roda a cada push e toda segunda, e falha se aparecer um P0:

```yaml
name: carcara-security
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
      - run: npx -y carcara-security cves . --falhar-em P0
```

> Em repositório público, o log do Actions é público e mostra os achados. A Action oficial, com
> alerta por canal privado, chega na v0.5.

## Terminal

`npx carcara-security` abre o menu. Cada opção abre uma tela no navegador:

| Opção | O que faz |
|---|---|
| **[1] Completo** (Enter) | Tudo: bibliotecas, código, checklist de 202 itens e o pentest do site. Pergunta se há um site no ar, se ele é seu e o ambiente, e abre o seu Claude Code ou Codex com o pedido pronto. Sem IA, roda o que não precisa dela e mostra o pedido para colar |
| **[2] Bibliotecas** | Falhas conhecidas nas versões das bibliotecas, sem IA |
| **[3] Pentest** | O site no ar visto de fora ([detalhes](#pentest)) |
| **[4] Agendar** | Verificações automáticas: bibliotecas e, se quiser, o pentest do site ([detalhes](#agendar-verificações)) |
| **[5] Configurações** | Tela ligada ou não, aviso de versão nova e ferramentas: o que está instalado e um botão para instalar (pede confirmação) |

### Ferramentas que aumentam a cobertura

Tudo funciona sem elas. Instaladas, o Carcará usa sozinho; faltando, o relatório e a tela mostram,
no quadro **Cobertura**, o que cada uma acrescentaria naquele projeto e como instalar.

| Ferramenta | Onde entra | O que acrescenta |
|---|---|---|
| [osv-scanner](https://github.com/google/osv-scanner) | Bibliotecas | mais formatos de lockfile |
| [Trivy](https://github.com/aquasecurity/trivy) | Bibliotecas, se houver Dockerfile ou docker-compose | configuração das imagens (usuário root, versão sem fixar, segredo na imagem) |
| [Nuclei](https://github.com/projectdiscovery/nuclei) | Pentest | verificações da comunidade (no passivo, só as seguras) |
| [security-audit](https://github.com/cloudflare/security-audit-skill) (skill da Cloudflare) | Código, na auditoria completa pela IA | caça falhas no código por classe de ataque e confirma cada uma com um verificador independente. A IA pergunta antes de usar, porque abre muitos subagentes |

`npx carcara-security ferramentas` lista o que está instalado e o comando para instalar no seu
sistema; `ferramentas --instalar trivy` mostra o comando e pergunta antes de rodar. Só pelo
gerenciador de pacotes (winget, Scoop, Homebrew, Go) ou, para a skill, pelo instalador `skills`
(`npx skills add`), nunca `curl | bash`. Gitleaks, Semgrep e zizmor chegam com a análise de código.


Na pasta do seu projeto:

```bash
npx carcara-security
```

Precisa do Node 22 ou mais novo. O npx baixa o pacote do npm e roda, sem instalar nada. Para instalar de
vez: `npm install -g carcara-security`, e o comando fica `carcara-security`.

Sozinho, o terminal verifica as bibliotecas, sem IA. Para a auditoria completa (código e checklist de
202 itens):

```bash
npx carcara-security auditoria
```

Se o Claude Code ou o Codex estiver instalado, ele pergunta e abre o agente nesta pasta com o pedido
pronto (usa a sua assinatura). Sem nenhum, mostra o pedido para colar no agente que você usa.

### Tela ao vivo

Toda análise abre uma página no navegador com as etapas, o log e os achados aparecendo na hora,
pelo terminal ou pelo agente (Claude Code, Codex, Cursor). A página roda só no seu computador
(`127.0.0.1`, com uma chave aleatória na URL) e fecha sozinha.

Não quer a tela?

```bash
npx carcara-security tela desligar     # não abre mais (fica salvo em ~/.carcara/preferencias.json)
npx carcara-security tela ligar        # volta a abrir
npx carcara-security cves --sem-tela   # só desta vez
```

No CI (variável `CI`) e em máquina sem interface gráfica (servidor por SSH, Linux sem tela) ela não
abre. `CARCARA_SEM_TELA=1` também desliga.

Na **auditoria completa** pela skill (bibliotecas, código e checklist de 202 itens), a tela fica
aberta até a IA terminar: a skill abre `npx carcara-security acompanhar` em segundo plano, e a
página mostra as bibliotecas, depois cada tema do checklist e cada achado da IA, até o relatório
final. A IA registra esses passos com `npx carcara-security evento` (veja `--help`). Quando ela divide
o trabalho entre vários agentes, a tela mostra um cartão por agente, com o que cada um está fazendo.
No fim, os botões **Ver relatório**, **Copiar caminho** e **Baixar .md**.

## Pentest

O site no ar, visto de fora, como um atacante veria:

```bash
npx carcara-security pentest https://seusite.com.br
```

Antes de começar, ele pergunta se o site é seu (ou se você tem autorização por escrito de quem é
dono) e qual é o ambiente. Sem um sim, não testa nada: testar site alheio sem autorização é crime.

**Passivo (padrão), vale até em produção.** Só lê: GET, HEAD e OPTIONS, até 60 requisições, uma a
cada 0,4 s, só no endereço informado, sem formulário, login, carga ou payload. Confere:

| Etapa | O que olha | Itens |
|---|---|---|
| Transporte | HTTPS, HTTP→HTTPS, certificado (validade e vencimento), TLS 1.0/1.1 recusados | SEC-WEB-01 a 03 |
| Cabeçalhos | HSTS, CSP, proteção contra frame, nosniff, Referrer-Policy, versões expostas, cookies (HttpOnly, Secure, SameSite), CORS, TRACE | SEC-NAV, SEC-SESS-01, SEC-API-09 |
| Exposição | `.git`, `.env` (só os nomes das variáveis, nunca os valores), dumps e backups, `phpinfo`, `server-status`, Actuator, documentação da API em produção, source maps, página de erro com detalhes internos | SEC-WEB-07, SEC-API-07/08, SEC-SEG-03 |
| Versões | o que o servidor conta nos cabeçalhos ("nginx/1.18.0") passa pelo OSV e pelo endoflife.date | |

Cada arquivo é conferido pelo **conteúdo**, não só pelo status 200, para não dar falso positivo em
site que responde 200 para qualquer endereço. Com o [Nuclei](https://github.com/projectdiscovery/nuclei)
instalado, ele roda também os templates seguros (sem `intrusive`, `dos`, `fuzz`, `bruteforce`).

**Ativo (`--ativo`), só staging ou local, com autorização explícita.** Mais caminhos (painéis
como phpMyAdmin, instalador do WordPress, `package.json`) e o Nuclei além dos templates seguros
(ainda sem `dos`, `fuzz` e `bruteforce`). Em produção, o Carcará recusa. No terminal, você digita
`AUTORIZO <host>`; pelo agente, ele roda com `--autorizo <host>` depois que você autorizar na
conversa. A autorização fica registrada no relatório.

O relatório (`.carcara/relatorios/…-pentest-<host>.md`) traz cada falha com a correção e um comando
para **validar** depois de corrigir. O pentest não entra em áreas logadas nem testa a lógica do
app: isso é a auditoria completa.

Pelo agente: `npx -y carcara-security pentest <url> --sou-responsavel --ambiente producao|staging|local --json`.

## Agendar verificações

Para não depender de lembrar de rodar (opção **[4] Agendar** do menu):

```bash
npx carcara-security agendar
```

Abre uma tela no navegador, só no seu computador, onde você:

- adiciona os projetos um a um: **+ Adicionar projeto** abre um seletor de pastas (Início, Documentos,
  Área de trabalho, unidades), que marca as pastas que parecem projeto; dá também para colar o caminho;
- escolhe **o que verificar** em cada um:
  - **Bibliotecas**: falhas conhecidas nas versões, sem IA;
  - **Bibliotecas + pentest do site**: informe o endereço do site, o ambiente e confirme que ele é seu
    (ou que você tem autorização por escrito). No agendamento o pentest é **sempre passivo**: teste
    ativo precisa de alguém olhando;
  - **Completo com IA**: ainda não é agendável, porque rodaria a IA sem ninguém olhando;
- escolhe a frequência de cada um (todo dia, toda semana, todo mês) e o horário;
- escolhe quando avisar: só quando aparecer um P0 ou P1 novo, ou a cada verificação;
- clica em **Ativar agendamento**, ou em **Verificar agora** para ver o resultado na hora.

Ao ativar, o Carcará registra **uma** tarefa no sistema: no Windows, a "Carcara Security" no
Agendador de Tarefas (se o computador estiver desligado no horário, roda quando ligar); no macOS e
no Linux, uma linha no `crontab`. A tarefa roda `carcara-security varredura --rodar`, que verifica
os projetos do dia, grava o relatório em `.carcara/relatorios` de cada um e mostra uma notificação
quando há algo novo. **Desativar**, na mesma tela, remove a tarefa.

Nada no agendamento usa IA ou gasta tokens. A configuração fica em `~/.carcara/varreduras.json` e o histórico em `~/.carcara/historico/`, fora
dos projetos. Pelo npx, a tarefa usa a versão fixa com que você ativou; para atualizar, abra a tela
de novo e salve.

## Atualizar

A CLI avisa quando sai uma versão nova, na tela inicial e no fim da análise:

```text
  ↑ Carcará 0.2.0 disponível (você usa 0.1.0)
    O que mudou e como atualizar: https://github.com/Luis-lhgdf/carcara-security/releases/latest
```

| Como você usa | Como atualizar |
|---|---|
| `npx carcara-security` | nada a fazer: o npx usa a versão mais nova publicada (se reaproveitar uma cópia antiga, rode `npx carcara-security@latest`) |
| `npm install -g carcara-security` | `npm install -g carcara-security@latest` |
| Plugin do Claude Code | em `/plugin`, atualize o marketplace `carcara-security` |
| Skill | rode `npx skills add Luis-lhgdf/carcara-security` de novo |
| Clone do repositório | `git pull` |

O que mudou em cada versão está no [CHANGELOG](../CHANGELOG.md). Para desligar o aviso (e essa
consulta ao GitHub), defina `CARCARA_SEM_AVISO_DE_VERSAO=1`.

## Uso rápido

```bash
npx carcara-security                        # tela inicial
npx carcara-security cves                           # CVEs da pasta atual
npx carcara-security cves ../meu-projeto --json     # saída para CI ou para a skill
npx carcara-security cves --stack "Django 4.2.1, PostgreSQL 15"
npx carcara-security cves --falhar-em P1            # código 2 se houver P0 ou P1 (use no CI)
npx carcara-security tela desligar                  # a análise para de abrir o navegador
npx carcara-security monitor                        # acompanha os agentes em outro terminal
npx carcara-security agendar                        # agendar verificações (tela no navegador)
```

No Claude Code, com o plugin instalado: `/carcara-security audite este projeto`.

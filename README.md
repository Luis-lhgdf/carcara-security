<p align="center">
  <img src="assets/banner.svg" alt="Carcará: segurança do seu projeto" width="100%">
</p>

<p align="center">
  <a href="https://github.com/Luis-lhgdf/carcara-security/actions/workflows/ci.yml"><img src="https://github.com/Luis-lhgdf/carcara-security/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/licen%C3%A7a-MIT-EEE1CF" alt="Licença MIT"></a>
  <img src="https://img.shields.io/badge/node-22%2B-EEE1CF" alt="Node 22+">
  <img src="https://img.shields.io/badge/depend%C3%AAncias-0-4F86B8" alt="Zero dependências">
</p>

<h3 align="center">Descubra as falhas que hackers já conhecem no seu projeto.</h3>

<p align="center">
  <a href="https://luisfonseca.com.br/carcara-security"><b>Veja funcionando</b></a> ·
  <a href="#usar-agora"><b>Usar agora</b></a> ·
  <a href="docs/como-funciona.md">Como funciona</a>
</p>

<p align="center">
  <img src="assets/demo.svg" alt="Carcará analisando um SaaS em Next.js: execução real com 81 achados, 1 urgente" width="100%">
</p>

## Como funciona

<p align="center">
  <img src="assets/como-funciona.svg" alt="1. Lê o seu projeto. 2. Procura falhas conhecidas. 3. Diz o que corrigir." width="100%">
</p>

Funciona sem IA. Com IA, explica cada falha no seu código. Seu código e o `.env` não saem do computador.

## Usar agora

**O jeito mais fácil:** cole isto no seu agente (Claude Code, Codex, Cursor ou outro que rode comandos).
Ele roda o Carcará no seu projeto e explica o resultado.

```text
Quero checar a segurança deste projeto com o Carcará (https://github.com/Luis-lhgdf/carcara-security).
Na pasta do projeto, rode `npx -y carcara-security agente` e siga as instruções que ele mostrar.
Precisa de Node 22 ou mais novo: se faltar, me diga como instalar. Se o antivírus bloquear, não
desative: me avise.
```

Ou escolha a ferramenta. **Qualquer caminho chega à experiência completa**: menu, tela ao vivo,
bibliotecas, código e checklist de 202 itens.

| Onde | Como |
|---|---|
| **Terminal** | `npx carcara-security` na pasta do projeto (Node 22+); `npx carcara-security auditoria` abre a auditoria completa no seu Claude Code ou Codex |
| **Claude Code** | plugin: `/plugin marketplace add Luis-lhgdf/carcara-security`, depois `/plugin install carcara-security@carcara-security` e `/carcara-security` · ou skill: `npx skills add Luis-lhgdf/carcara-security -g -a claude-code` |
| **Codex, Cursor e outros** | `npx skills add Luis-lhgdf/carcara-security` e peça "rode o carcará" |
| **GitHub** | [workflow pronto](docs/usar.md#github-ci) que falha o CI quando aparece um P0 |
| **Pentest** | `npx carcara-security pentest https://seusite`: o site no ar visto de fora (HTTPS, cabeçalhos, cookies, CORS, arquivos expostos). Só leitura por padrão ([como](docs/usar.md#pentest)) |
| **Agendar** | `npx carcara-security agendar`: escolha projetos, o que verificar (bibliotecas, pentest do site) e o horário numa tela; o sistema roda sozinho e avisa quando aparece falha nova ([como](docs/usar.md#agendar-verificações)) |

Comandos completos em [docs/usar.md](docs/usar.md).

## Sempre atualizado

O Carcará não guarda lista de falhas. A cada execução, ele pergunta na hora ao
[OSV.dev](https://osv.dev), ao [CISA KEV](https://www.cisa.gov/known-exploited-vulnerabilities-catalog),
ao [EPSS](https://www.first.org/epss/) e ao [endoflife.date](https://endoflife.date). Uma falha publicada hoje
aparece na próxima vez que você rodar. [Como ele decide a prioridade](docs/como-funciona.md#como-decide)

## Roteiro

| Versão | O que traz |
|---|---|
| v0.1 | falhas conhecidas nas bibliotecas, plugin, skill, CLI e relatório |
| v0.2 | mais formatos (Java, Go, .NET, pnpm, Pipfile), tela ao vivo e varreduras agendadas |
| **v0.3** | pentest: o site visto de fora, passivo por padrão; ativo só em staging, com autorização; skill [security-audit](https://github.com/cloudflare/security-audit-skill) da Cloudflare no código, na auditoria completa |
| v0.4 | análise de código: segredos, padrões inseguros e workflows |
| v0.5 | aviso antes de instalar pacote e Action oficial com alerta privado |

## Mais

[Como funciona](docs/como-funciona.md) · [Usar](docs/usar.md) · [Contribuir](docs/contribuir.md) ·
[Créditos](docs/creditos.md) · [Segurança](SECURITY.md) · [Licença MIT](LICENSE)

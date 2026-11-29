# Usar o Carcará

Todas as formas de rodar, com os comandos completos.

[← voltar ao README](../README.md)

## Cole no seu agente

O jeito mais fácil. Funciona no Claude Code, Codex, Cursor e em qualquer agente que rode comandos:

```text
Quero checar a segurança deste projeto com o Carcará (https://github.com/Luis-lhgdf/carcara-security).
Na pasta do projeto, rode `npx -y https://github.com/Luis-lhgdf/carcara-security/releases/latest/download/carcara.tgz cves .`
(precisa de Node 22 ou mais novo; se faltar, me diga como instalar; se o antivírus bloquear, não
desative: me avise). Depois me explique os achados P0 e
P1 em palavras simples, com a versão para a qual atualizar cada um, e pergunte antes de mudar
qualquer arquivo.
```

## Claude Code

```text
/plugin marketplace add Luis-lhgdf/carcara-security
/plugin install carcara@carcara
/carcara
```

O último comando roda na pasta do projeto: a IA lista as falhas, explica cada uma e propõe a correção.

## Codex, Cursor e outros agentes

```bash
npx skills add Luis-lhgdf/carcara-security
```

Depois é só pedir "rode o carcará neste projeto". Sem instalar nada, use o [pedido pronto](#cole-no-seu-agente).

## GitHub (CI)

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
      - run: npx -y https://github.com/Luis-lhgdf/carcara-security/releases/latest/download/carcara.tgz cves . --falhar-em P0
```

> Em repositório público, o log do Actions é público e mostra os achados. A Action oficial, com
> alerta por canal privado, chega na v0.4.

## Terminal

Na pasta do seu projeto:

```bash
npx -y https://github.com/Luis-lhgdf/carcara-security/releases/latest/download/carcara.tgz
```

Precisa do Node 22 ou mais novo. O npx baixa o pacote da última release por HTTPS e roda, sem instalar
nada. Se o antivírus bloquear, não desative a proteção: use o plugin do Claude Code ou aguarde a versão no
npm, quando o comando vira só `npx carcara`.

## Atualizar

A CLI avisa quando sai uma versão nova, na tela inicial e no fim da análise:

```text
  ↑ Carcará 0.2.0 disponível (você usa 0.1.0)
    O que mudou e como atualizar: https://github.com/Luis-lhgdf/carcara-security/releases/latest
```

| Como você usa | Como atualizar |
|---|---|
| `npx -y …/releases/latest/download/carcara.tgz` | nada a fazer: o link aponta sempre para a última versão (se o npx reaproveitar uma cópia antiga, acrescente `--prefer-online`) |
| Plugin do Claude Code | em `/plugin`, atualize o marketplace `carcara` |
| Skill | rode `npx skills add Luis-lhgdf/carcara-security` de novo |
| Clone do repositório | `git pull` |

O que mudou em cada versão está no [CHANGELOG](../CHANGELOG.md). Para desligar o aviso (e essa
consulta ao GitHub), defina `CARCARA_SEM_AVISO_DE_VERSAO=1`.

## Uso rápido

Enquanto o pacote não está no npm, troque `npx carcara` por `npx -y https://github.com/Luis-lhgdf/carcara-security/releases/latest/download/carcara.tgz`.

```bash
npx carcara                                # tela inicial
npx carcara cves                           # CVEs da pasta atual
npx carcara cves ../meu-projeto --json     # saída para CI ou para a skill
npx carcara cves --stack "Django 4.2.1, PostgreSQL 15"
npx carcara cves --falhar-em P1            # código 2 se houver P0 ou P1 (use no CI)
npx carcara monitor                        # acompanha os agentes em outro terminal
```

No Claude Code, com o plugin instalado: `/carcara audite este projeto`.

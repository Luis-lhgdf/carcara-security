# Usar o Carcará

Todas as formas de rodar, com os comandos completos.

[← voltar ao README](../README.md)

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

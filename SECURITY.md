# Política de segurança

## Como reportar uma vulnerabilidade no Carcará

**Não abra issue pública.** Use o reporte privado do GitHub:
aba **Security → Report a vulnerability** deste repositório.

Inclua: versão (`npx carcara-security --versao`), sistema operacional, passos para reproduzir e o impacto.
Resposta inicial em até 7 dias. Correções de falhas críticas saem como versão de patch com aviso
(GHSA) publicado depois da correção.

## O que o Carcará promete

- Não lê segredos do projeto analisado (`.env`, chaves, dumps); só verifica presença.
- Não altera o projeto analisado. Grava apenas em `<projeto>/.carcara/`, que tem `.gitignore` próprio.
- Rede: envia só nomes e versões de pacotes públicos (api.osv.dev), IDs de CVE (api.first.org) e
  nomes de produtos (endoflife.date). Nenhum código-fonte sai da máquina pela CLI.
- Sem dependências de runtime no pacote npm.
- Pentest ativo nunca roda sem flag explícita, URL de staging e autorização registrada.

## Cadeia de suprimentos do próprio projeto

- Publicação no npm com trusted publishing e provenance; 2FA nas contas.
- Actions fixadas por SHA; Dependabot para as Actions.
- Instalação oficial via `npx carcara-security` ou plugin; nunca `curl | bash`.

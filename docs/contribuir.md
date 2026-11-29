# Contribuir

Estrutura do repositório, a base de conhecimento e as regras para contribuir.

[← voltar ao README](../README.md)

## Estrutura

```
.claude-plugin/      manifesto do plugin e do marketplace
skills/carcara-security/  a skill (protocolo do AGENTS.md adaptado)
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
de um requisito do ASVS ou de um teste do WSTG, use [`checklist/mapeamentos.md`](../checklist/mapeamentos.md).

**Relatórios ficam locais.** Um relatório de auditoria descreve infraestrutura real (rotas, versões,
falhas abertas): não vai para o Git nem para issue ou PR público.

## Como contribuir

1. Código: `npm test` precisa passar. Sem dependências de runtime novas sem discussão em issue.
2. Conhecimento: siga o formato dos `checklist.md` (ver [`checklist/INDICE.md`](../checklist/INDICE.md)),
   um assunto por arquivo, `> **Revisado em:** AAAA-MM-DD` no topo, fontes oficiais no
   `referencias.md`. Nunca inclua nome de projeto ou cliente, caminho local, segredo, IP, domínio
   privado ou dado pessoal. Rode `python scripts/verificar-links.py` (0 problemas).
3. Commits em português.

Vulnerabilidade no próprio Carcará: veja [SECURITY.md](../SECURITY.md). Nada de issue pública.

## Lançar uma versão

1. Mova o que está em `[Não lançado]` no [CHANGELOG](../CHANGELOG.md) para `## [X.Y.Z] - AAAA-MM-DD`
   e atualize os links do fim do arquivo.
2. Troque `version` no `package.json` (e em `.claude-plugin/plugin.json`). `npm test` confere que
   o CHANGELOG tem a versão do `package.json`.
3. Commit, tag e release:

   ```bash
   git tag -a vX.Y.Z -m "vX.Y.Z"
   git push origin main vX.Y.Z
   gh release create vX.Y.Z --title "vX.Y.Z" --notes "<trecho da versão no CHANGELOG>"
   ```

A release publicada é o que dispara o aviso de versão nova em quem usa o Carcará.

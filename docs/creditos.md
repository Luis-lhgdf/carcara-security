# Créditos

Projetos e bases públicas que o Carcará usa.

[← voltar ao README](../README.md)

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
| [Trivy](https://github.com/aquasecurity/trivy) | Apache-2.0 | configuração de Dockerfile e docker-compose, opcional (v0.3) |
| [Semgrep](https://github.com/semgrep/semgrep) | LGPL-2.1 | padrões inseguros no código (v0.4) |
| [Gitleaks](https://github.com/gitleaks/gitleaks) | MIT | segredos no repositório (v0.4) |
| [zizmor](https://github.com/zizmorcore/zizmor) | MIT | workflows do GitHub Actions (v0.4) |
| [Nuclei](https://github.com/projectdiscovery/nuclei) | MIT | pentest, opcional (v0.3) |
| [security-audit](https://github.com/cloudflare/security-audit-skill) (Cloudflare) | MIT | skill que a IA usa na auditoria completa para caçar falhas no código, com o aceite da pessoa (v0.3.2) |
| [Strix](https://github.com/usestrix/strix) | Apache-2.0 | pentest com IA, só em staging (futuro) |

A base de conhecimento se apoia em material público do [OWASP](https://owasp.org) (Top 10, ASVS,
WSTG, Cheat Sheets), [NIST](https://www.nist.gov) e [CWE](https://cwe.mitre.org); as fontes de cada
tema estão no `referencias.md` da pasta. O mascote em pixel art foi feito para o projeto
(`scripts/gerar-arte.mjs`) e segue a licença MIT.

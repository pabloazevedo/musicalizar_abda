# Changelog

Todas as mudanças notáveis do **Musicalizar - Abda** são documentadas neste arquivo.

O formato segue [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/),
e o projeto adota [Semantic Versioning](https://semver.org/lang/pt-BR/).

## [Unreleased]

### Added
- Painéis de **Matrículas**, **Chamada** e **Avaliação** na turma (histórico, lote, export).
- Lista de **Alunos** com busca, filtros, turmas ativas e export CSV sem PII.
- API: `GET /assessments?classGroupId=`, `POST /assessments/batch`, `PATCH /assessments/:id`.
- Campos `currentClasses` / `hasActiveEnrollment` na listagem de alunos.
- Docs: arquitetura visual (`11`), UX onda (`12`), MER colorido e AWS detalhado (`10`).
- Skill de projeto `.cursor/skills/musicalizar-abda/`.
- **Onda 3 da prestação de contas:**
  - painel de indicadores (JSON/PDF executivo);
  - território normalizado com CRAS;
  - relatório de execução do objeto em DOCX;
  - pacote ZIP com `manifest.json` e SHA-256 por arquivo;
  - assinatura PAdES opcional (certificado A1 da ONG);
  - relatório de retenção de 10 anos e anonimização LGPD (coordenação);
  - página pública `/transparencia` com supressão de contagens menores que 5.
- Seed de demonstração com histórico de chamadas (aula semanal por turma desde fev/2026, feriados Osasco, alunos em risco).

- **Segurança:**
  - suíte `api-security` com testes anti-IDOR, RBAC, tokens forjados e força bruta;
  - limite de tentativas de login (`429` com `Retry-After`) e login sem enumeração de e-mail;
  - gitleaks, pip-audit e npm audit no `test-all`;
  - headers de segurança no nginx (CSP, anti-clickjacking, nosniff).

### Security
- Professor não consegue mais matricular aluno de outro professor na própria turma. Antes, isso dava acesso aos dados e documentos do aluno.
- Só Analista de Sistemas concede o papel de analista ou altera contas de analista. Antes, a coordenação conseguia se promover via `/teachers`.
- Produção recusa JWT secret padrão ou curto e desliga `/docs`.
- Seed em produção exige `SEED_ACCOUNT_PASSWORD`; as senhas de demonstração ficam só no ambiente local.
- Dependências atualizadas para corrigir CVEs: FastAPI 0.168 (Starlette 1.11), python-multipart 0.0.37, PyJWT 2.15, pytest 9.2, react-router-dom 7.18.

### Changed
- Prestação de contas reagrupada em 6 abas: Indicadores, Listas e diários, Público e território, Pacote de entrega, Pausas, Retenção.
- Testes de integração da Onda 1 e do calendário agora rodam no `test-all`. Estavam sem o marker `integration` e eram ignorados.
- Lista `GET /students` omite CPF e dados sensíveis (`for_list`).
- Ficha do aluno oculta PII até revelar; WhatsApp na lista vira ícone.
- Matrículas: filtros por status, densidade e agrupamento.

### Security
- Redução de exposição de CPF/PII em listagens e exports.

## [0.3.0] — 2026-05-14

### Added
- Versionamento SemVer central (`VERSION`, `CHANGELOG.md`, endpoint `/version`).
- UI React + Ant Design (`apps/web`) no lugar do Streamlit.
- Exibição da versão na interface e no health da API.

### Changed
- Cliente web migrado de Streamlit para React + Vite + Ant Design.
- Documentação de stack atualizada para FastAPI + Ant Design.

### Removed
- Streamlit e artefatos legados NestJS/Flutter.

## [0.2.0] — 2026-05-14

### Added
- API FastAPI + SQLAlchemy + Alembic.
- Worker WhatsApp em Python.
- RBAC ortogonal (papel × perfil docente).

### Changed
- Stack backend de NestJS/Prisma para Python.

### Removed
- Cliente Flutter/Dart e API NestJS (legado).

## [0.1.0] — 2026-03-04

### Added
- Fundação Prompt 0, ADRs e monorepo inicial (NestJS + Flutter).

[Unreleased]: https://github.com/abda/musicalizar_abda/compare/v0.3.0...HEAD
[0.3.0]: https://github.com/abda/musicalizar_abda/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/abda/musicalizar_abda/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/abda/musicalizar_abda/releases/tag/v0.1.0

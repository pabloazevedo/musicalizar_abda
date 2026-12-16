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

### Changed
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

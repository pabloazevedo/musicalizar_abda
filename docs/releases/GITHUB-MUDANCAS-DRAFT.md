# Musicalizar-Abda — mudanças para GitHub

> Rascunho PO · não commitado automaticamente. Use como corpo de PR ou release notes.

## Summary

- **Turmas — Chamada:** painel em 2 passos com vigência na data, status de sessão e calendário Osasco/pausas.
- **Turmas — Matrículas:** filtros por status, busca, densidade, agrupamento, transferência, export CSV e vagas.
- **Turmas — Avaliação:** individual + lote + histórico, rubricas, PATCH, export; bloco na ficha do aluno; API `classGroupId` / batch / PATCH.
- **Alunos:** busca/filtros/contadores/turmas ativas; CPF fora da lista; ficha com revelar PII; export sem contatos; deep-link `?q=&highlight=`.
- **API LGPD:** `GET /students` redige PII (`for_list`); inclui `currentClasses` e `hasActiveEnrollment`.
- **Docs / skill:** MER colorido, arquitetura visual, AWS baixo custo detalhado, UX onda, skill `.cursor/skills/musicalizar-abda/`.
- **Testes:** `./scripts/test-all.sh` — foundation + 23 unit + 12 integration **PASS**; UI e2e forms + mobile **6 PASS** (URL pós-salvar aluno aceita `?highlight=`).

## Test plan

- [ ] `./scripts/test-all.sh`
- [ ] Login seed `coord@musicalizar.abda` / `Coord123!`
- [ ] Turmas → Matrículas: filtrar Encerradas / Por status / export
- [ ] Turmas → Chamada: dia útil vs pausa; salvar presença
- [ ] Turmas → Avaliação: criar, editar no histórico, lote, ver na ficha do aluno
- [ ] Alunos: buscar, filtrar pendentes, confirmar ausência de CPF na tabela; revelar PII na ficha; export CSV
- [ ] `GET /api/v1/students` sem campo `cpf`; `GET /students/:id` com `cpf`
- [ ] Build web / compose local sobe em `:8080`

## Breaking changes

- Clientes que liam **`cpf` (e outros PII) em `GET /students`** ou no nested `student` de matrículas precisam usar **`GET /students/:id`** ou aceitar o payload reduzido.
- Não há hard-delete de avaliações na UI; correção via PATCH.
- `POST /assessments` (com turma) e `/batch` rejeitam aluno sem matrícula vigente na data.

## AWS (nota)

Stack `musicalizar-abda` **não estava ativa** na conta/região consultada (sa-east-1 / us-east-*). Recriar com `./scripts/aws-deploy.sh create` + `bootstrap`. Detalhes: `docs/architecture/10-aws-deploy.md`.

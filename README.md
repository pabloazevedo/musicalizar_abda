# Musicalizar - Abda

Gestão e Controle de Escola de Música — UI React + Ant Design, API FastAPI, isolamento por professor e avisos via WhatsApp.

**Versão atual:** ver [`VERSION`](VERSION) · histórico em [`CHANGELOG.md`](CHANGELOG.md) · política em [`docs/architecture/09-versionamento.md`](docs/architecture/09-versionamento.md)

## Stack

- `apps/web` — React + Vite + Ant Design (nginx)
- `services/api` — FastAPI + SQLAlchemy + worker WhatsApp
- `docker/` — Compose (`db`, `api`, `worker`, `web`)
- `docs/` — arquitetura e ADRs

## Runtime local

```bash
docker compose -f docker/docker-compose.yml up --build
```

- Web: http://localhost:8080  
- API: http://localhost:3000/api/v1  
- Health: http://localhost:3000/health  

### Contas seed

| E-mail | Senha | Papel |
|--------|-------|-------|
| coord@musicalizar.abda | Coord123! | Coordenador (+ professor) |
| teacher.a@musicalizar.abda | TeacherA123! | Professor |
| analista@musicalizar.abda | Analyst123! | Analista (+ professor) |

## Testes

```bash
./scripts/test-all.sh
# ou só a API no runtime:
docker compose -f docker/docker-compose.yml exec api pytest -q
```

## Versionamento

```bash
./scripts/bump-version.sh 0.3.1   # atualiza VERSION + package.json
# editar CHANGELOG.md, commit e: git tag -a v0.3.1 -m "v0.3.1"
```

- API: `GET /version` e `GET /health` (campo `version`)
- UI: badge `vX.Y.Z` no login, sidebar e rodapé

## Specs

- Stack: [`docs/architecture/01-stack-e-decisoes.md`](docs/architecture/01-stack-e-decisoes.md)
- Isolamento / MER: [`docs/architecture/02-modelo-dados-isolamento.md`](docs/architecture/02-modelo-dados-isolamento.md)
- Contratos: [`docs/architecture/03-contratos-e-fluxos.md`](docs/architecture/03-contratos-e-fluxos.md)
- Arquitetura visual: [`docs/architecture/11-arquitetura-visual.md`](docs/architecture/11-arquitetura-visual.md)
- Deploy AWS: [`docs/architecture/10-aws-deploy.md`](docs/architecture/10-aws-deploy.md)
- UX turmas/alunos: [`docs/architecture/12-ux-onda-chamada-matricula-avaliacao-alunos.md`](docs/architecture/12-ux-onda-chamada-matricula-avaliacao-alunos.md)
- Versionamento: [`docs/architecture/09-versionamento.md`](docs/architecture/09-versionamento.md)

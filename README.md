# Musicalizar - Abda

Gestão e Controle de Escola de Música — UI Material Design 3 (Windows, macOS, Android, iOS), API modular, isolamento por professor e avisos via WhatsApp.

## Estrutura

- `docs/` — especificação de referência (Prompt 0 + Fase 1)
- `services/api` — NestJS + Prisma + worker WhatsApp
- `apps/mobile` — Flutter M3 (Android, iOS, Windows, macOS)
- `docker/` — compose runtime e testes
- `scripts/test-all.sh` — validação oficial em containers

## Validação (sempre em containers)

```bash
./scripts/test-all.sh
```

Inclui foundation-check, api-unit, api-integration, api-security e flutter-test.

## Runtime local

```bash
docker compose -f docker/docker-compose.yml up --build
```

App Flutter: `apps/mobile` com `--dart-define=API_BASE_URL=http://localhost:3000/api/v1`.

## Specs

- Prompt 0: [`docs/architecture/00-PROMPT0-FUNDACAO.md`](docs/architecture/00-PROMPT0-FUNDACAO.md)
- Fase 1: [`docs/architecture/06-fase1-status.md`](docs/architecture/06-fase1-status.md)
- Fase 2: [`docs/architecture/07-fase2.md`](docs/architecture/07-fase2.md)

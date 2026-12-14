# 9. Versionamento — Musicalizar - Abda

## Política

- **SemVer** (`MAJOR.MINOR.PATCH`) na raiz: [`VERSION`](../../VERSION)
- Histórico: [`CHANGELOG.md`](../../CHANGELOG.md) (Keep a Changelog)
- Tags Git: `vMAJOR.MINOR.PATCH` (ex.: `v0.3.0`)

| Mudança | Bump |
|---------|------|
| Breaking change de API/contrato | MAJOR |
| Feature compatível (UI, endpoint novo opcional) | MINOR |
| Correção / hardening sem contrato novo | PATCH |

## Onde a versão aparece

| Local | Como |
|-------|------|
| `VERSION` | Fonte de verdade |
| `apps/web/package.json` | Espelho (via `scripts/bump-version.sh`) |
| API `GET /version` e `GET /api/v1/version` | Lê `VERSION` / `APP_VERSION` |
| API `GET /health` | Inclui `version` |
| UI (sidebar) | `VITE_APP_VERSION` no build |

## Release

```bash
./scripts/bump-version.sh 0.3.1
# editar CHANGELOG.md
git add VERSION CHANGELOG.md apps/web/package.json
git commit -m "chore: release v0.3.1"
git tag -a v0.3.1 -m "v0.3.1"
```

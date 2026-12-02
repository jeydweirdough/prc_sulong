# @sulong/contracts

TypeScript types for the Sulong API v1.

- `src/index.ts` mirrors `docs/architecture/api-contract.md` by hand.
- `src/generated.ts` is produced by `pnpm --filter @sulong/contracts gen` (openapi-typescript against `http://127.0.0.1:8080/api/openapi.json`). It is a placeholder until the API is running.

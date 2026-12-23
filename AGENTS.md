# EXPIM Analytics
- Node 24, npm, strict TypeScript. Shared API types in packages/contracts.ts.
- Use integer kopecks. Only server calculates financial metrics. Keep FIFO pure and deterministic.
- Replay affected product across all marketplaces inside the write transaction. Filter after FIFO.
- Use isolated SQLite databases for tests. Run npm test and npm run build before delivery.
- Russian UI and documentation. Record verified changes and limitations in docs/ai-development-log.md.

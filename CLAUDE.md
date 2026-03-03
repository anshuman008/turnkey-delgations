# Turnkey Delegation — Limit Order Demo

Next.js app for Solana limit orders with Turnkey embedded wallets and policy-based delegated signing.

## Files

| File | What | When to read |
|------|------|--------------|
| `README.md` | Project overview, setup, architecture, CLI usage | Getting started, understanding the delegation flow |
| `.env.example` | Required environment variables template | Configuring the app, adding new env vars |
| `package.json` | Dependencies and npm scripts | Adding dependencies, checking available commands |
| `next.config.ts` | Next.js configuration | Modifying build or runtime settings |
| `tsconfig.json` | TypeScript compiler options, path aliases | Fixing type errors, adding path aliases |

## Directories

| Directory | What | When to read |
|-----------|------|--------------|
| `src/` | Application source (frontend + server actions) | Modifying app features, fixing bugs |
| `scripts/` | CLI scripts for delegation setup (create sub-org, add policy, sign tx) | Running or modifying the delegation workflow |
| `public/` | Static assets (SVGs) | Adding or changing icons/images |

## Build & Run

```bash
npm run dev        # Development server
npm run build      # Production build
npm start          # Start production server
```

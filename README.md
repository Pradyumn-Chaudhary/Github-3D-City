# GitHub City 3D

GitHub City 3D is a shared 3D world where every GitHub username maps to a persistent building.
City coordinates are stored centrally in Cloudflare D1, so all users see the same world layout.

## Product Summary

- Shared persistent city across all users.
- Search any GitHub username and jump to that building.
- Building shape is data-driven from real GitHub profile activity.
- Lazy-loaded nearby buildings for better runtime performance.
- Desktop and mobile movement controls.

## Tech Stack

- Next.js 15 (App Router)
- React 19 + TypeScript
- three.js + @react-three/fiber + @react-three/drei
- Cloudflare D1 (via Cloudflare REST API)

## Core Mapping Rules

- Building width is derived from `public_repos`.
- Building height is derived from active contribution days.
- Building light intensity is derived from yearly contributions.
- Width is capped with `CITY_MAX_BUILDING_WIDTH` to avoid oversized footprints.

## Architecture

| Layer | File | Responsibility |
|---|---|---|
| UI Orchestration | `components/city/city-client.tsx` | Search flow, HUD, walk/fly mode, touch controls, lazy chunk requests |
| 3D Scene | `components/city/github-city-canvas.tsx` | City rendering, avatar, camera behavior, interactions |
| API | `app/api/github-city/route.ts` | Query parsing and payload routing by username or coordinates |
| GitHub Data | `lib/github/fetch-city-data.ts` | GitHub profile/contribution fetch + metric normalization |
| Placement Store | `lib/city/shared-city-store.ts` | Coordinate persistence, collision-safe placement, D1 fallback |

## Persistence Model

Table: `city_users`

| Column | Type | Notes |
|---|---|---|
| `username` | `TEXT` | Primary key |
| `x` | `REAL` | City X coordinate |
| `z` | `REAL` | City Z coordinate |
| `created_at` | `TEXT` | Default `CURRENT_TIMESTAMP` |

Schema and indexes are auto-created at runtime when D1 credentials are present.

## Placement Algorithm

`ensurePlacement(username)` performs:

1. Normalize username and check existing coordinate.
2. Generate deterministic pseudo-random grid candidates from username seed.
3. Reject candidates outside bounds or too close to existing buildings.
4. Persist with `INSERT OR IGNORE` for race-safe uniqueness.
5. Return the final persisted coordinate.

This avoids overlaps and reduces center clustering while keeping placement stable per username.

## API Reference

Endpoint: `GET /api/github-city`

| Query | Behavior |
|---|---|
| `?username=<name>` | Ensures placement for user, returns user + nearest neighbors |
| `?x=<number>&z=<number>&limit=<number>&radius=<number>` | Returns nearest buildings around city coordinate (used for lazy loading) |
| `?lat=<number>&lng=<number>&limit=<number>` | Maps geo coordinates to city coordinates and returns nearby buildings |
| `?usernames=a,b,c` | Ensures placement for each username and returns all |
| no params | Returns default chunk around city center `(0,0)` |

## Environment Variables

Create `.env.local` from `.env.example`:

```bash
GITHUB_TOKEN=
CLOUDFLARE_D1_ACCOUNT_ID=
CLOUDFLARE_D1_DATABASE_ID=
CLOUDFLARE_D1_API_TOKEN=
```

| Variable | Required | Purpose |
|---|---|---|
| `GITHUB_TOKEN` | No | Increases GitHub API headroom and reliability |
| `CLOUDFLARE_D1_ACCOUNT_ID` | Yes (for persistence) | Cloudflare account identifier |
| `CLOUDFLARE_D1_DATABASE_ID` | Yes (for persistence) | Target D1 database identifier |
| `CLOUDFLARE_D1_API_TOKEN` | Yes (for persistence) | Token used for D1 query API access |

If D1 variables are not set, the app uses an in-memory placement store (non-persistent).

## Local Setup

```bash
npm install
npm run dev
```

App URL: `http://localhost:3000`

Validation commands:

```bash
npm run typecheck
npm run lint
```

## Deployment Notes

- Deploy to Vercel (or any Node-compatible platform).
- Configure all secrets as server-side environment variables.
- Never expose tokens through `NEXT_PUBLIC_*`.

## Troubleshooting

### D1 writes are not happening

- Verify all three D1 env variables are set correctly.
- Confirm token scope allows querying the selected D1 database.
- Check API route logs for `D1 HTTP` errors.

### Search returns no building

- Confirm the GitHub username exists and is public.
- Add `GITHUB_TOKEN` if GitHub API rate limits are hit.

### Browser still shows old favicon

- Perform hard refresh (`Ctrl+F5`) or clear site cache.

## Roadmap

- Multiplayer presence and shared sessions.
- Richer avatar system and cosmetics.
- District/zoning model for city organization.
- Live analytics overlays for growth and activity trends.

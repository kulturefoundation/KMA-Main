# KMA Heritage Sounds

**Every Play Shapes History.**

KMA Heritage Sounds is Kulture Media Africa's music streaming and cultural discovery platform. It pairs a curated East African listening experience with an integrated artist documentation and cultural archive.

## Product & Operating Model

- **Streaming first, archive integrated:** Listeners discover and stream cleared East African music alongside the artist profiles, stories, and heritage behind each recording.
- **Editorial governance:** KMA imports and manages audio via Audius, organises tracks into artist and release records, reviews rights and metadata, and approves eligible recordings before publication. Importing a track does not publish it automatically, and there is no public upload or self-service publishing.
- **Platform ownership:** KMA owns artist relationships, rights approval, catalogue governance, editorial decisions, and platform policy. External protocols provide infrastructure only.

## Architecture

- **Frontend:** React 18, TypeScript, Vite 6, Tailwind CSS 4, Framer Motion, Zustand
- **Backend:** Express 5 (`server.ts`) with catalogue, editorial, streaming proxy, and auth APIs
- **Database & Auth:** Supabase PostgreSQL (`supabase/`) with a development-only local store fallback
- **Audio Infrastructure:** Audius API (server-side discovery, import, sync, and streaming)
- **Static Delivery:** Cloudflare Workers with static assets (`wrangler.toml`)

## Repository Structure

```text
app/            React application components, stores, styles, and legacy assets
src/            Vite entry point, shims, and bundled editorial photography
public/         Root static assets copied directly into dist/ on build
server/         Domain logic, persistence adapter, auth, and Audius provider
server.ts       Express server entry point (serves APIs + Vite dev / dist/)
supabase/       PostgreSQL schema and migrations
tests/          Unit tests (catalogue domain logic)
wrangler.toml   Cloudflare Workers static asset configuration
```

## Local Development

**Requirements:** Node.js 22 or newer (24 supported).

```bash
cp .env.example .env
npm install
npm run dev
```

`npm run dev` starts the Express server with Vite middleware on port `3000`.

### Common Commands

```bash
npm run dev                               # Start full-stack dev server (port 3000)
npm run build                             # Build production frontend bundle to dist/
npm start                                 # Run production server (node server.ts)
npx tsx --test tests/catalogue.test.ts    # Run catalogue unit tests
```

## Environment Variables

Copy `.env.example` to `.env` and fill in the values you need:

| Variable | Scope | Purpose |
| --- | --- | --- |
| `AUDIUS_API_KEY` | Server | Audius API key for server-side discovery & import |
| `AUDIUS_DISCOVERY_HOST` | Server | Audius discovery provider base URL |
| `KMA_AUDIUS_HANDLE` | Server | Optional default KMA Audius handle |
| `SUPABASE_URL` | Server | Supabase project URL |
| `SUPABASE_SERVICE_ROLE_KEY` | Server | Supabase service-role key (server-side only) |
| `VITE_SUPABASE_URL` | Client | Public Supabase project URL |
| `VITE_SUPABASE_ANON_KEY` | Client | Public Supabase anon key |
| `KMA_ADMIN_EMAIL` | Server | Optional local admin bootstrap email |
| `KMA_ADMIN_PASSWORD` | Server | Optional local admin bootstrap password |

Never expose private secrets (`SUPABASE_SERVICE_ROLE_KEY`, `AUDIUS_API_KEY`, or admin passwords) in `VITE_*` variables or client bundles.

## Deployment

### Full-Stack (Recommended for Live Streaming & Catalogue)

Because KMA Heritage Sounds relies on `server.ts` for API routes, Audius streaming, authentication, and Supabase server-side persistence, deploy the full application to a Node.js runtime:

- **Build command:** `npm run build`
- **Start command:** `npm start` (`node server.ts`)
- **Required secrets:** `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `AUDIUS_API_KEY`

### Cloudflare Workers (Static Frontend Assets)

`wrangler.toml` is configured to deploy the compiled `dist/` directory as a static SPA:

- **Worker name:** `kma-main` (`workers_dev = true`)
- **Root directory:** repository root (leave blank / `.`)
- **Build command:** `npm run build`
- **Deploy command:** `npx wrangler deploy`
- **Assets directory:** `./dist` (`not_found_handling = "single-page-application"`)

After deploying, verify the `workers.dev` route is enabled under **Workers & Pages → kma-main → Settings → Domains & Routes**.

> **Note:** Cloudflare Workers static assets only serve the frontend bundle (`dist/`). API endpoints (`/api/*`, `/catalogue/*`, `/home/*`) require hosting `server.ts` on a Node.js backend.

## Product Boundary

KMA Heritage Sounds is a single product and single repository. All feature areas (streaming, artists, releases, playlists, stories, legacy archive, artist workspace, and editorial catalogue desk) live inside this application rather than separate deployed sites.


# Kulture Media Africa

**Your sound. Your sovereignty. Your catalogue.**

KMA is an independent East African music technology and distribution institution. This repository is the single KMA application and deployment.

## Platform foundation

- **Application:** React, TypeScript and Vite
- **Runtime and delivery:** Cloudflare Workers with static assets
- **Identity and institutional data:** Supabase
- **Audio infrastructure:** Audius
- **On-chain cultural experiences:** Zora

KMA owns artist relationships, rights and release approval, catalogue governance, distribution operations, royalty records and platform policy. External protocols provide infrastructure; they do not define KMA's institutional authority.

## Development

Requirements: Node.js 22 or newer.

```bash
npm install
npm run dev
npm run build
```

## Cloudflare Workers

Set the Worker root directory to the repository root.

- Build command: `npm run build`
- Deploy command: `npx wrangler deploy`
- Public client configuration: `VITE_AUDIUS_API_KEY`

Never put Audius private credentials, Supabase service-role keys, ONCE secrets, or other server credentials in `VITE_*` variables. Keep private credentials in Cloudflare Worker secrets and access them only from server-side code.

## Product boundary

KMA is one product and one deployment. Feature areas are modules within this application, not separately deployed websites. The root app is being migrated from the former Rails implementation; remaining legacy files and workflows must be removed or replaced before the migration is considered complete.

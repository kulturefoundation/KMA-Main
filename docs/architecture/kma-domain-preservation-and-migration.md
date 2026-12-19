# KMA platform migration: domain preservation inventory

## Purpose

KMA is replacing the inherited Rails application foundation in stages while retaining the KMA-controlled music institution and its records. Audius is the audio protocol/storage and discovery layer; it is not KMA's application database, artist approval system, rights register, distribution operations system, or settlement ledger.

This inventory is intentionally conservative. It records behavior confirmed in the existing Rails code and identifies areas that must be mapped before any destructive migration.

## Confirmed Rails domain behavior

### Track and media

The existing `Track` model:
- Is tenant-scoped and belongs to a user.
- Tracks editorial and rights reviewers separately.
- Has track-to-user and KMA artist-profile associations.
- Stores audio, video, cover art, MP3, and ZIP media through Active Storage.
- Enforces media type and size validation, including separate DJ-set limits.
- Defines public tracks through tenant scope, non-private state, editorial status `approved` or `legacy`, and excludes rights states `disputed` and `restricted`.
- Distinguishes editorial approval from rights verification.

These controls must survive the framework migration. A protocol upload or Audius track ID must never satisfy either approval.

### Releases

The existing `Release` model:
- Is tenant-scoped.
- Can link playlists and products.
- Uses release sections and release playlists.
- Stores cover/sleeve media and editorial page/theme configuration.
- Validates that linked playlist/product records belong to the same tenant.

### Application surface

The existing Rails routes include a broad inherited application surface beyond music, including courses, newsletters, conversations, tenant billing, events and other marketplace/community functionality. These routes must be inventoried and explicitly classified as:
1. required KMA capability,
2. temporarily retained legacy capability, or
3. retired capability.

Do not port every inherited route merely because it exists.

## Target responsibility boundaries

| Responsibility | System of record |
|---|---|
| Artist applications, identity and authority evidence | KMA database |
| Artist/profile ownership and manager permissions | KMA database |
| Contracts, rights evidence, disputes and restrictions | KMA database |
| Editorial decisions and release readiness | KMA database |
| Release metadata, identifiers and KMA catalogue state | KMA database |
| Distribution submissions, delivery status and takedowns | KMA database + distribution-provider adapters |
| Royalty calculations, statements and settlement history | KMA database |
| Audio/image storage and protocol track references | Audius adapter, with durable KMA references |
| Public discovery/streaming | Audius protocol/API where appropriate |
| Admin audit trail and support cases | KMA database |

## Non-negotiable publishing gate

A KMA release may be sent to an audio protocol only after KMA has recorded:
- an accepted artist/authorized representative,
- verified authority to deliver the recording,
- required rights and metadata checks,
- an explicit editorial approval,
- an auditable staff decision.

The upload step returns storage CIDs. Track creation registers metadata against those CIDs. Neither operation is an approval event. The integration must record protocol identifiers and failures against the KMA release, and must be idempotent so retries do not create duplicate submissions.

## Migration sequence

1. **Freeze and inventory** — capture schema, routes, model callbacks, authorization policies, background jobs, storage references, and production data volumes.
2. **Export and reconcile** — take verified database and media backups; map IDs and tenant boundaries; test restoration before any cutover.
3. **Build the replacement domain** — implement KMA identity, applications, rights, editorial, catalogue, release, distribution, settlement, audit and admin modules in TypeScript/PostgreSQL.
4. **Build Audius adapter** — isolate SDK calls behind a server-side adapter. Keep API secrets/bearer tokens server-only. Use OAuth PKCE for artist-authorized Audius actions where needed.
5. **Shadow and reconcile** — run read-only comparisons against Rails; verify counts, ownership, statuses, media references and audit history.
6. **Cut over by capability** — move one capability at a time with rollback; retain Rails read-only until data and workflow parity are proven.
7. **Retire Rails** — only after all required KMA capabilities, records, media and operational workflows have passed acceptance tests.

## Current implementation status

The `apps/kma-web` application is an isolated TypeScript/Vite discovery foundation. It demonstrates safe use of the public Audius API key and labels network results as external references rather than KMA-approved releases.

It is not yet a replacement for Rails, does not write to Audius, and does not contain KMA authentication, database persistence, upload approval, distribution operations or settlement logic. The Rails application remains untouched while the migration is mapped.

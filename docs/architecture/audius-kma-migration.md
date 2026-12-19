# KMA Audius Foundation Migration

## Decision

KMA-Main remains the product and repository identity. The Rails application is the legacy implementation to be replaced in stages. The new application foundation is TypeScript/React, with Audius Open Audio integration for protocol-level music discovery, media upload and playback.

This migration must not turn KMA into an open publishing platform.

## Boundary of responsibility

### Audius / Open Audio

- Protocol access and network discovery.
- Audio and image upload primitives, content identifiers and media delivery.
- Playback and protocol track metadata where KMA deliberately chooses to publish.
- SDK integration through `@audius/sdk`.

### KMA-owned application

- Artist applications, account identity and verification.
- Rights evidence, contracts, contributor and ownership declarations.
- Editorial and legal review.
- Release intake, validation, approval, scheduling and takedown decisions.
- Private catalogue records, audit trail, royalty calculations and artist settlement.
- Admin roles, permissions and support.

An upload to Audius must never be treated as approval by KMA. No KMA workflow may automatically publish merely because a file has been uploaded or a protocol transaction has succeeded.

## Initial implementation

The isolated `apps/kma-web` application is a TypeScript/React/Vite integration surface. It uses the Audius SDK with the public API key only. It currently supports protocol discovery/search as a technical connection test. Results are explicitly labelled as external reference results, not KMA-approved catalogue items.

## Credentials

- `VITE_AUDIUS_API_KEY`: public API key; safe in client-side code according to Audius documentation.
- Audius API secret and bearer/access tokens: never expose in browser bundles, source control, logs or client-visible environment variables.
- Any write/upload capability must be implemented behind a KMA-controlled server boundary, with authenticated KMA users and explicit review gates.
- Use OAuth PKCE for user-authorized Audius account actions where appropriate. Do not ask artists to share Audius passwords.

## API usage

The Audius free API tier is documented at 10 requests/second and 500,000 requests/month. KMA should cache public discovery responses, debounce search, paginate deliberately and avoid polling. This limit is for API calls; it is not a promise of unlimited media storage, transfer or protocol-node resources.

## Migration sequence

1. Establish this new frontend foundation without disturbing the Rails legacy app.
2. Verify Audius API connectivity using the KMA developer key.
3. Build the KMA-owned TypeScript backend and database for identity, rights, review and catalogue governance.
4. Migrate KMA-specific workflows from Rails with tests and data mapping.
5. Implement staged media upload: private intake first, rights/editorial approval second, protocol publication only after KMA authorization.
6. Migrate the public catalogue and artist workspace.
7. Remove Rails, Active Storage and legacy deployment files only after parity, data export and rollback are verified.

## Non-goals

- No automatic open publishing.
- No Audius branding replacing KMA.
- No requirement to run a validator network before the first integration milestone.
- No production secrets committed to Git.
- No destructive replacement of the current Rails app during the foundation phase.

## Licensing

Before copying Audius source files (as opposed to consuming its published SDK package), retain required Apache-2.0 notices and review compatibility with the existing repository's AGPL-3.0 licensing and distribution model.

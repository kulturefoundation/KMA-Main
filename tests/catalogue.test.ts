import { describe, it } from "node:test"
import assert from "node:assert/strict"
import {
  buildSeparatedMetrics,
  canStreamPublicly,
  canTransitionTrackStatus,
  DEFAULT_LISTENING_DEDUP_WINDOW_MS,
  detectDuplicates,
  evaluateListeningEventDeduplication,
  evaluatePublishEligibility,
  isAdminRole,
  isEditorialRole,
  mapStatusToReviewDecision,
  slugify,
} from "../server/domain/catalogue.ts"
import {
  buildUserPayload,
  hashOpaqueToken,
  verifyCookieMutationCsrf,
} from "../server/auth.ts"
import { resolvePersistenceConfig } from "../server/persistence/adapter.ts"

describe("KMA catalogue domain rules", () => {
  it("slugifies artist and release names safely", () => {
    assert.equal(slugify("Sauti za Busara (Archive)"), "sauti-za-busara-archive")
    assert.equal(slugify("   ", "fallback"), "fallback")
  })

  it("enforces role boundaries accurately", () => {
    assert.equal(isEditorialRole("member"), false)
    assert.equal(isEditorialRole("artist"), false)
    assert.equal(isEditorialRole("archivist"), true)
    assert.equal(isEditorialRole("editor"), true)
    assert.equal(isEditorialRole("admin"), true)
    assert.equal(isEditorialRole("owner"), true)

    assert.equal(isAdminRole("editor"), false)
    assert.equal(isAdminRole("admin"), true)
    assert.equal(isAdminRole("owner"), true)
  })

  it("enforces editorial status transitions", () => {
    assert.equal(canTransitionTrackStatus("imported", "organised"), true)
    assert.equal(canTransitionTrackStatus("imported", "published"), false)
    assert.equal(canTransitionTrackStatus("organised", "under_review"), true)
    assert.equal(canTransitionTrackStatus("under_review", "approved"), true)
    assert.equal(canTransitionTrackStatus("approved", "published"), true)
    assert.equal(canTransitionTrackStatus("published", "unpublished"), true)
    assert.equal(canTransitionTrackStatus("restricted", "published"), false)
    assert.equal(canTransitionTrackStatus("restricted", "under_review"), true)
  })

  it("blocks publishing without artist, cleared rights, or rights declaration", () => {
    const missingAll = evaluatePublishEligibility({
      editorial_status: "approved",
      rights_status: "pending",
      has_rights_declaration: false,
      title: "",
      primary_artist_count: 0,
    })
    assert.equal(missingAll.eligible, false)
    assert.ok(missingAll.reasons.length >= 3)

    const clearedNoDecl = evaluatePublishEligibility({
      editorial_status: "approved",
      rights_status: "cleared",
      has_rights_declaration: false,
      title: "Sample Title",
      primary_artist_count: 1,
    })
    assert.equal(clearedNoDecl.eligible, false)

    const clearedWithDecl = evaluatePublishEligibility({
      editorial_status: "approved",
      rights_status: "cleared",
      has_rights_declaration: true,
      title: "Sample Title",
      primary_artist_count: 1,
    })
    assert.equal(clearedWithDecl.eligible, true)

    const documentedOnly = evaluatePublishEligibility({
      editorial_status: "approved",
      rights_status: "documented_only",
      has_rights_declaration: false,
      title: "Archival Entry",
      primary_artist_count: 1,
    })
    assert.equal(documentedOnly.eligible, true)

    const restricted = evaluatePublishEligibility({
      editorial_status: "restricted",
      rights_status: "cleared",
      has_rights_declaration: true,
      title: "Blocked Entry",
      primary_artist_count: 1,
    })
    assert.equal(restricted.eligible, false)
  })

  it("detects duplicates by provider ID, CID, ISRC, and title+artist", () => {
    const existingImports = [
      {
        id: "imp-1",
        provider: "audius",
        external_track_id: "track-100",
        external_artist_id: "art-1",
        external_artist_handle: "example_artist",
        external_artist_name: "Example Artist",
        title: "Morning Song",
        track_cid: "bafy-cid-1",
        isrc: "KEABC2400001",
      },
    ]
    const existingTracks = [
      {
        id: "kma-t1",
        title: "Evening Echo",
        external_provider: "audius",
        external_track_id: "track-200",
        isrc_code: "KEABC2400099",
        artist_names: ["Archive Collective"],
      },
    ]

    assert.equal(
      detectDuplicates(
        {
          provider: "audius",
          external_track_id: "track-100",
          external_artist_id: null,
          external_artist_handle: null,
          external_artist_name: null,
          title: "Other Title",
          track_cid: null,
          isrc: null,
        },
        existingImports,
        existingTracks
      )[0]?.matchType,
      "provider_track_id"
    )

    assert.equal(
      detectDuplicates(
        {
          provider: "audius",
          external_track_id: "track-101",
          external_artist_id: null,
          external_artist_handle: null,
          external_artist_name: null,
          title: "Renamed",
          track_cid: "bafy-cid-1",
          isrc: null,
        },
        existingImports,
        existingTracks
      )[0]?.matchType,
      "track_cid"
    )

    assert.equal(
      detectDuplicates(
        {
          provider: "audius",
          external_track_id: "track-102",
          external_artist_id: null,
          external_artist_handle: null,
          external_artist_name: null,
          title: "Re-upload",
          track_cid: null,
          isrc: "keabc2400099",
        },
        existingImports,
        existingTracks
      )[0]?.matchType,
      "isrc"
    )

    assert.equal(
      detectDuplicates(
        {
          provider: "audius",
          external_track_id: "track-103",
          external_artist_id: null,
          external_artist_handle: "archive_collective",
          external_artist_name: "Archive Collective",
          title: "Evening Echo!",
          track_cid: null,
          isrc: null,
        },
        existingImports,
        existingTracks
      )[0]?.matchType,
      "title_and_artist"
    )
  })

  it("keeps Audius counts strictly separate from KMA listening counts", () => {
    const metrics = buildSeparatedMetrics({
      providerPlayCount: 4500,
      providerFavoriteCount: 300,
      providerRepostCount: 25,
      providerCommentCount: 12,
      providerSyncedAt: "2026-12-20T00:00:00.000Z",
      kmaPlayCount: 7,
      kmaLikeCount: 2,
    })
    assert.equal(metrics.audius_play_count, 4500)
    assert.equal(metrics.kma_play_count, 7)
    assert.equal(metrics.kma_like_count, 2)
    assert.notEqual(metrics.kma_play_count, 4507)
  })

  it("allows public streaming only for published, cleared tracks with an upstream ID", () => {
    assert.equal(
      canStreamPublicly({ editorial_status: "published", rights_status: "cleared", external_track_id: "ext-1" }),
      true
    )
    assert.equal(
      canStreamPublicly({ editorial_status: "published", rights_status: "documented_only", external_track_id: "ext-1" }),
      false
    )
    assert.equal(
      canStreamPublicly({ editorial_status: "approved", rights_status: "cleared", external_track_id: "ext-1" }),
      false
    )
    assert.equal(
      canStreamPublicly({ editorial_status: "published", rights_status: "cleared", external_track_id: null }),
      false
    )
  })
})

describe("KMA Phase 1 core foundation safeguards", () => {
  it("separates is_admin from can_manage_catalogue accurately in user payloads", () => {
    const member = buildUserPayload({ id: "u1", email: "m@example.org", username: "m", role: "member" })
    assert.equal(member.is_admin, false)
    assert.equal(member.can_manage_catalogue, false)
    assert.equal(member.is_creator, false)

    const editor = buildUserPayload({ id: "u2", email: "e@example.org", username: "e", role: "editor" })
    assert.equal(editor.is_admin, false)
    assert.equal(editor.can_manage_catalogue, true)

    const archivist = buildUserPayload({ id: "u3", email: "a@example.org", username: "a", role: "archivist" })
    assert.equal(archivist.is_admin, false)
    assert.equal(archivist.can_manage_catalogue, true)

    const admin = buildUserPayload({ id: "u4", email: "ad@example.org", username: "ad", role: "admin" })
    assert.equal(admin.is_admin, true)
    assert.equal(admin.can_manage_catalogue, true)

    const owner = buildUserPayload({ id: "u5", email: "o@example.org", username: "o", role: "owner" })
    assert.equal(owner.is_admin, true)
    assert.equal(owner.can_manage_catalogue, true)
  })

  it("fails fast in production when Supabase configuration is missing", () => {
    assert.throws(
      () => resolvePersistenceConfig({ NODE_ENV: "production" }),
      /missing required Supabase configuration/
    )
    assert.throws(
      () => resolvePersistenceConfig({ NODE_ENV: "production", SUPABASE_URL: "https://example.supabase.co" }),
      /SUPABASE_SERVICE_ROLE_KEY/
    )

    const prodOk = resolvePersistenceConfig({
      NODE_ENV: "production",
      SUPABASE_URL: "https://example.supabase.co",
      SUPABASE_SERVICE_ROLE_KEY: "service-role-placeholder",
    })
    assert.equal(prodOk.mode, "supabase")
    assert.equal(prodOk.allowLocalFallback, false)

    const devLocal = resolvePersistenceConfig({ NODE_ENV: "development" })
    assert.equal(devLocal.mode, "local_file")
    assert.equal(devLocal.allowLocalFallback, true)

    const devSupabase = resolvePersistenceConfig({
      NODE_ENV: "development",
      SUPABASE_URL: "https://example.supabase.co",
      SUPABASE_SERVICE_ROLE_KEY: "service-role-placeholder",
    })
    assert.equal(devSupabase.mode, "supabase_and_local_cache")
  })

  it("hashes session tokens deterministically without storing plaintext", () => {
    const raw = "opaque-session-token-sample"
    const digest = hashOpaqueToken(raw)
    assert.notEqual(digest, raw)
    assert.equal(digest.length, 64)
    assert.equal(hashOpaqueToken(raw), digest)
  })

  it("enforces CSRF/same-origin checks on cookie-authenticated mutations only", () => {
    assert.equal(
      verifyCookieMutationCsrf({ method: "GET", authVia: "cookie" }).allowed,
      true
    )
    assert.equal(
      verifyCookieMutationCsrf({ method: "POST", authVia: "bearer" }).allowed,
      true
    )
    assert.equal(
      verifyCookieMutationCsrf({
        method: "POST",
        authVia: "cookie",
        csrfHeader: "tok-123",
        expectedCsrfToken: "tok-123",
      }).allowed,
      true
    )
    assert.equal(
      verifyCookieMutationCsrf({
        method: "POST",
        authVia: "cookie",
        csrfHeader: "wrong",
        expectedCsrfToken: "tok-123",
        originHeader: "https://evil.example",
        hostHeader: "kma.example",
      }).allowed,
      false
    )
    assert.equal(
      verifyCookieMutationCsrf({
        method: "POST",
        authVia: "cookie",
        originHeader: "https://kma.example",
        hostHeader: "kma.example",
      }).allowed,
      true
    )
    assert.equal(
      verifyCookieMutationCsrf({
        method: "POST",
        authVia: "cookie",
      }).allowed,
      false
    )
  })

  it("deduplicates listening events within the active window across endpoints", () => {
    const t0 = Date.parse("2026-12-21T10:00:00.000Z")
    const existing = [
      {
        track_id: "track-1",
        session_hash: "sess-a",
        event_type: "play_start" as const,
        created_at: new Date(t0).toISOString(),
      },
    ]

    const repeatSoon = evaluateListeningEventDeduplication({
      existingEvents: existing,
      trackId: "track-1",
      sessionHash: "sess-a",
      eventType: "play_start",
      nowMs: t0 + 60_000,
    })
    assert.equal(repeatSoon.accepted, false)
    assert.equal(repeatSoon.incrementPlayCount, false)

    const differentEvent = evaluateListeningEventDeduplication({
      existingEvents: existing,
      trackId: "track-1",
      sessionHash: "sess-a",
      eventType: "play_30s",
      nowMs: t0 + 35_000,
    })
    assert.equal(differentEvent.accepted, true)
    assert.equal(differentEvent.incrementPlayCount, false)

    const differentSession = evaluateListeningEventDeduplication({
      existingEvents: existing,
      trackId: "track-1",
      sessionHash: "sess-b",
      eventType: "play_start",
      nowMs: t0 + 60_000,
    })
    assert.equal(differentSession.accepted, true)
    assert.equal(differentSession.incrementPlayCount, true)

    const afterWindow = evaluateListeningEventDeduplication({
      existingEvents: existing,
      trackId: "track-1",
      sessionHash: "sess-a",
      eventType: "play_start",
      nowMs: t0 + DEFAULT_LISTENING_DEDUP_WINDOW_MS + 1000,
    })
    assert.equal(afterWindow.accepted, true)
    assert.equal(afterWindow.incrementPlayCount, true)
  })

  it("maps lifecycle and review statuses to valid editorial_reviews decisions", () => {
    assert.equal(mapStatusToReviewDecision("approved"), "approve")
    assert.equal(mapStatusToReviewDecision("published"), "publish")
    assert.equal(mapStatusToReviewDecision("unpublished"), "unpublish")
    assert.equal(mapStatusToReviewDecision("restricted"), "restrict")
    assert.equal(mapStatusToReviewDecision("disputed"), "restrict")
    assert.equal(mapStatusToReviewDecision("rejected"), "reject")
    assert.equal(mapStatusToReviewDecision("organised"), "request_changes")
  })
})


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
  findMatchingArtistProfile,
  isAdminRole,
  isEditorialRole,
  mapStatusToReviewDecision,
  reconcileProviderTrackSnapshot,
  slugify,
} from "../server/domain/catalogue.ts"
import {
  buildUserPayload,
  hashOpaqueToken,
  verifyCookieMutationCsrf,
} from "../server/auth.ts"
import { resolvePersistenceConfig } from "../server/persistence/adapter.ts"
import {
  AudiusMusicProvider,
  classifyHttpError,
  fetchAudiusJson,
} from "../server/providers/audius.ts"
import { ProviderError } from "../server/providers/musicProvider.ts"
import { KmaStore } from "../server/db.ts"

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

describe("KMA Phase 2 Audius import & reconciliation", () => {
  it("classifies Audius HTTP errors and parses Retry-After cleanly", () => {
    const rl = classifyHttpError(429, "https://node1.example", "2")
    assert.equal(rl.kind, "rate_limited")
    assert.equal(rl.retryable, true)
    assert.equal(rl.retryAfterMs, 2000)

    const rlCapped = classifyHttpError(429, "https://node1.example", "999")
    assert.equal(rlCapped.retryAfterMs, 15_000)

    const nf = classifyHttpError(404, "https://node1.example")
    assert.equal(nf.kind, "not_found")
    assert.equal(nf.retryable, false)

    const unauth = classifyHttpError(401, "https://node1.example")
    assert.equal(unauth.kind, "unauthorized")
    assert.equal(unauth.retryable, false)

    const srv = classifyHttpError(503, "https://node1.example")
    assert.equal(srv.kind, "upstream_5xx")
    assert.equal(srv.retryable, true)

    const bad = classifyHttpError(400, "https://node1.example")
    assert.equal(bad.kind, "bad_request")
    assert.equal(bad.retryable, false)
  })

  it("retries on 429 rate limits with Retry-After and succeeds", async () => {
    const sleeps: number[] = []
    let calls = 0
    const fakeFetch: typeof fetch = async () => {
      calls += 1
      if (calls === 1) {
        return new Response("rate limited", {
          status: 429,
          headers: { "retry-after": "1" },
        })
      }
      return new Response(JSON.stringify({ data: [{ id: "t1", title: "Ok" }] }), {
        status: 200,
        headers: { "content-type": "application/json" },
      })
    }

    const res = await fetchAudiusJson<{ data: Array<{ id: string }> }>(
      "/v1/tracks/trending",
      { limit: 1 },
      {
        hosts: ["https://node-a.example"],
        fetchImpl: fakeFetch,
        maxRetries: 2,
        sleepImpl: async (ms) => {
          sleeps.push(ms)
        },
      }
    )

    assert.equal(calls, 2)
    assert.deepEqual(sleeps, [1000])
    assert.equal(res.host, "https://node-a.example")
    assert.equal(res.data.data[0].id, "t1")
  })

  it("does not retry or fail over on non-retryable 404/401 errors", async () => {
    let calls = 0
    const fakeFetch: typeof fetch = async () => {
      calls += 1
      return new Response("missing", { status: 404 })
    }

    await assert.rejects(
      () =>
        fetchAudiusJson("/v1/tracks/missing", {}, {
          hosts: ["https://node-a.example", "https://node-b.example"],
          fetchImpl: fakeFetch,
          maxRetries: 2,
          sleepImpl: async () => {},
        }),
      (err: unknown) => err instanceof ProviderError && err.kind === "not_found"
    )
    assert.equal(calls, 1)
  })

  it("fails over to a healthy discovery node after 5xx/network errors", async () => {
    const visitedHosts: string[] = []
    const fakeFetch: typeof fetch = async (input) => {
      const host = new URL(String(input)).origin
      visitedHosts.push(host)
      if (host === "https://bad.example") {
        return new Response("error", { status: 502 })
      }
      return new Response(JSON.stringify({ data: { id: "ok-1", title: "Found" } }), {
        status: 200,
        headers: { "content-type": "application/json" },
      })
    }

    const res = await fetchAudiusJson<{ data: { id: string } }>(
      "/v1/tracks/ok-1",
      {},
      {
        hosts: ["https://bad.example", "https://good.example"],
        fetchImpl: fakeFetch,
        maxRetries: 0,
        sleepImpl: async () => {},
      }
    )

    assert.equal(res.host, "https://good.example")
    assert.deepEqual(visitedHosts, ["https://bad.example", "https://good.example"])
  })

  it("respects AbortSignal cancellation immediately", async () => {
    const controller = new AbortController()
    controller.abort()
    let calls = 0
    await assert.rejects(
      () =>
        fetchAudiusJson("/v1/tracks/trending", {}, {
          hosts: ["https://node-a.example"],
          signal: controller.signal,
          fetchImpl: async () => {
            calls += 1
            return new Response("{}")
          },
        }),
      (err: unknown) => err instanceof ProviderError && err.kind === "cancelled"
    )
    assert.equal(calls, 0)
  })

  it("supports offset pagination and reports hasMore on artist catalogue fetch", async () => {
    const requestedUrls: URL[] = []
    const makeTrack = (n: number) => ({
      id: `trk-${n}`,
      title: `Track ${n}`,
      genre: "Traditional",
      duration: 180,
      is_streamable: true,
      user: { id: "u-99", handle: "heritage", name: "Heritage Artist" },
    })
    const fakeFetch: typeof fetch = async (input) => {
      const u = new URL(String(input))
      requestedUrls.push(u)
      if (u.pathname.endsWith("/handle/heritage")) {
        return new Response(
          JSON.stringify({
            data: { id: "u-99", handle: "heritage", name: "Heritage Artist", track_count: 5 },
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        )
      }
      if (u.pathname.endsWith("/u-99/tracks")) {
        const offset = Number(u.searchParams.get("offset") || "0")
        const limit = Number(u.searchParams.get("limit") || "2")
        const slice = Array.from({ length: Math.min(limit, Math.max(0, 5 - offset)) }, (_, idx) =>
          makeTrack(offset + idx + 1)
        )
        return new Response(JSON.stringify({ data: slice }), {
          status: 200,
          headers: { "content-type": "application/json" },
        })
      }
      return new Response(JSON.stringify({ data: [] }), { status: 200 })
    }

    const provider = new AudiusMusicProvider({
      hosts: ["https://node-a.example"],
      fetchImpl: fakeFetch,
      maxRetries: 0,
      sleepImpl: async () => {},
    })

    const page = await provider.getArtistAllTracks("heritage", 2, { offset: 1, bypassCache: true })
    assert.ok(page)
    assert.equal(page.tracks.length, 2)
    assert.equal(page.tracks[0].id, "trk-2")
    assert.equal(page.hasMore, true)

    await provider.searchTracks("ennono", 10, { offset: 20, bypassCache: true })
    const searchUrl = requestedUrls.find((u) => u.pathname.endsWith("/v1/tracks/search"))
    assert.ok(searchUrl)
    assert.equal(searchUrl.searchParams.get("offset"), "20")
    assert.equal(searchUrl.searchParams.get("limit"), "10")
  })

  it("matches KMA artist profiles by external ID, display name, and aliases", () => {
    const profiles = [
      {
        id: "art-k",
        display_name: "Kasumba Bamweyana Lubowa",
        aliases: ["Swahaba Kasumba", "Jajja Kasumba Lubowa Bamweyana"],
        external_provider: "audius",
        external_artist_id: "aud-artist-7",
      },
    ]

    assert.deepEqual(
      findMatchingArtistProfile(
        { provider: "audius", externalArtistId: "aud-artist-7", name: "Different" },
        profiles
      ),
      { profileId: "art-k", matchReason: "external_artist_id" }
    )
    assert.deepEqual(
      findMatchingArtistProfile(
        { provider: "audius", externalArtistId: null, name: "Kasumba Bamweyana Lubowa" },
        profiles
      ),
      { profileId: "art-k", matchReason: "display_name" }
    )
    assert.deepEqual(
      findMatchingArtistProfile(
        { provider: "audius", externalArtistId: null, name: "Swahaba Kasumba" },
        profiles
      ),
      { profileId: "art-k", matchReason: "alias" }
    )
    assert.equal(
      findMatchingArtistProfile({ provider: "audius", name: "Unrelated Artist" }, profiles),
      null
    )
  })

  it("reconciles snapshots without overwriting KMA metadata or deleting unavailable records", () => {
    const basePrevious = {
      title: "Original Upstream Title",
      genre: "World",
      artwork_url: "https://img/old.jpg",
      license: "All rights reserved",
      is_streamable: true,
      is_stream_gated: false,
      is_unlisted: false,
      provider_play_count: 10,
      provider_favorite_count: 2,
      provider_repost_count: 1,
      provider_comment_count: 0,
      provider_availability: "available" as const,
    }
    const baseUpstream = {
      title: "Original Upstream Title",
      genre: "World",
      artworkUrl: "https://img/old.jpg",
      license: "All rights reserved",
      isStreamable: true,
      isStreamGated: false,
      isUnlisted: false,
      playCount: 10,
      favoriteCount: 2,
      repostCount: 1,
      commentCount: 0,
      isAvailable: true,
      isDeleted: false,
    }

    const unchanged = reconcileProviderTrackSnapshot({ previous: basePrevious, upstream: baseUpstream })
    assert.equal(unchanged.outcome, "unchanged")
    assert.equal(unchanged.requiresEditorialReview, false)

    const updatedWithDivergence = reconcileProviderTrackSnapshot({
      previous: basePrevious,
      upstream: { ...baseUpstream, title: "Upstream Renamed", playCount: 42 },
      kmaTrack: { title: "Curated KMA Title", genre: "Kiganda Heritage", editorial_status: "published" },
    })
    assert.equal(updatedWithDivergence.outcome, "updated")
    assert.ok(updatedWithDivergence.changedFields.includes("title"))
    assert.ok(updatedWithDivergence.changedFields.includes("provider_play_count"))
    assert.deepEqual(updatedWithDivergence.editorialDivergences, ["title", "genre"])
    assert.equal(updatedWithDivergence.requiresEditorialReview, false)

    const unavailable = reconcileProviderTrackSnapshot({
      previous: basePrevious,
      upstream: null,
      kmaTrack: { title: "Curated KMA Title", genre: "Kiganda Heritage", editorial_status: "published" },
    })
    assert.equal(unavailable.outcome, "unavailable")
    assert.equal(unavailable.nextAvailability, "unavailable")
    assert.equal(unavailable.requiresEditorialReview, true)

    const deleted = reconcileProviderTrackSnapshot({
      previous: basePrevious,
      upstream: { ...baseUpstream, isDeleted: true },
      kmaTrack: { title: "Curated KMA Title", genre: "Kiganda Heritage", editorial_status: "organised" },
    })
    assert.equal(deleted.outcome, "deleted")
    assert.equal(deleted.nextAvailability, "deleted")
    assert.equal(deleted.requiresEditorialReview, true)

    const reappeared = reconcileProviderTrackSnapshot({
      previous: { ...basePrevious, provider_availability: "unavailable" },
      upstream: baseUpstream,
    })
    assert.equal(reappeared.outcome, "reappeared")
    assert.equal(reappeared.nextAvailability, "available")
    assert.equal(reappeared.requiresEditorialReview, true)

    const streamLost = reconcileProviderTrackSnapshot({
      previous: basePrevious,
      upstream: { ...baseUpstream, isStreamable: false },
    })
    assert.equal(streamLost.outcome, "updated")
    assert.equal(streamLost.requiresEditorialReview, true)
  })

  it("enforces idempotent provider_track_references and blocks disputed/auto-published tracks", () => {
    const store = new KmaStore({ NODE_ENV: "development" })
    store.data.provider_track_references = []
    const first = store.upsertProviderTrackReference({
      trackId: "kma-track-1",
      providerSlug: "audius",
      externalTrackId: "ext-99",
      externalPermalink: "/artist/song",
      providerImportId: "imp-99",
    })
    const second = store.upsertProviderTrackReference({
      trackId: "kma-track-1",
      providerSlug: "audius",
      externalTrackId: "ext-99",
      externalPermalink: "/artist/song-updated",
      providerImportId: "imp-99",
    })

    assert.equal(first.created, true)
    assert.equal(second.created, false)
    assert.equal(store.data.provider_track_references.length, 1)
    assert.equal(store.data.provider_track_references[0].external_permalink, "/artist/song-updated")

    // Importing never bypasses approval or disputed rights restrictions
    assert.equal(canTransitionTrackStatus("imported", "published"), false)
    assert.equal(
      evaluatePublishEligibility({
        editorial_status: "approved",
        rights_status: "disputed",
        has_rights_declaration: true,
        title: "Disputed Work",
        primary_artist_count: 1,
      }).eligible,
      false
    )
    assert.equal(
      canStreamPublicly({
        editorial_status: "published",
        rights_status: "disputed",
        external_track_id: "ext-99",
      }),
      false
    )
  })
})


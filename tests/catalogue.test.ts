import { describe, it } from "node:test"
import assert from "node:assert/strict"
import {
  buildSeparatedMetrics,
  canStreamPublicly,
  canTransitionTrackStatus,
  detectDuplicates,
  evaluatePublishEligibility,
  isAdminRole,
  isEditorialRole,
  slugify,
} from "../server/domain/catalogue.ts"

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

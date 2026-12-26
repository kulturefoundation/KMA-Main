import type { SupabaseClient } from "@supabase/supabase-js"
import type {
  DbArtistProfile,
  DbApplication,
  DbAuditRecord,
  DbEditorialReview,
  DbLegacyClaim,
  DbLegacyContribution,
  DbLike,
  DbListeningEvent,
  DbPlaylist,
  DbProfileEdit,
  DbProfileManager,
  DbProviderImport,
  DbProviderTrackReference,
  DbRelease,
  DbRightsDeclaration,
  DbStory,
  DbTrack,
  KmaStoreData,
} from "../db.ts"
import type { UserRole } from "../domain/catalogue.ts"

export type PersistenceMode = "supabase" | "supabase_and_local_cache" | "local_file"

export interface PersistenceConfig {
  mode: PersistenceMode
  isProduction: boolean
  supabaseUrl: string | null
  supabaseServiceRoleKey: string | null
  allowLocalFallback: boolean
}

/**
 * Resolves database persistence configuration cleanly.
 * Production NEVER silently falls back to .kma-data/store.json — it fails fast
 * if SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY is missing.
 */
export function resolvePersistenceConfig(
  env: Record<string, string | undefined> = process.env
): PersistenceConfig {
  const isProduction = env.NODE_ENV === "production"
  const supabaseUrl = (env.SUPABASE_URL || "").trim() || null
  const supabaseServiceRoleKey = (env.SUPABASE_SERVICE_ROLE_KEY || "").trim() || null
  const hasSupabase = Boolean(supabaseUrl && supabaseServiceRoleKey)

  if (isProduction && !hasSupabase) {
    const missing: string[] = []
    if (!supabaseUrl) missing.push("SUPABASE_URL")
    if (!supabaseServiceRoleKey) missing.push("SUPABASE_SERVICE_ROLE_KEY")
    throw new Error(
      `Production startup aborted: missing required Supabase configuration (${missing.join(", ")}). ` +
        `The local JSON fallback (.kma-data/store.json) is strictly disabled in production.`
    )
  }

  if (isProduction) {
    return {
      mode: "supabase",
      isProduction: true,
      supabaseUrl,
      supabaseServiceRoleKey,
      allowLocalFallback: false,
    }
  }

  if (hasSupabase) {
    return {
      mode: "supabase_and_local_cache",
      isProduction: false,
      supabaseUrl,
      supabaseServiceRoleKey,
      allowLocalFallback: true,
    }
  }

  return {
    mode: "local_file",
    isProduction: false,
    supabaseUrl: null,
    supabaseServiceRoleKey: null,
    allowLocalFallback: true,
  }
}

export class SupabasePersistenceRepository {
  private tenantId: string | null = null

  constructor(private readonly supabase: SupabaseClient) {}

  async ensureCentralTenantId(): Promise<string> {
    if (this.tenantId) return this.tenantId

    const { data: existing, error: selectErr } = await this.supabase
      .from("tenants")
      .select("id")
      .eq("slug", "kma")
      .maybeSingle()

    if (selectErr) {
      throw new Error(`Failed to resolve central KMA tenant: ${selectErr.message}`)
    }
    if (existing?.id) {
      this.tenantId = String(existing.id)
      return this.tenantId
    }

    const { data: created, error: insertErr } = await this.supabase
      .from("tenants")
      .insert({
        slug: "kma",
        name: "Kulture Media Africa",
        is_central: true,
      })
      .select("id")
      .single()

    if (insertErr || !created?.id) {
      throw new Error(
        `Failed to create central KMA tenant in Supabase: ${insertErr?.message || "unknown error"}`
      )
    }
    this.tenantId = String(created.id)
    return this.tenantId
  }

  async getUserRole(userId: string): Promise<UserRole> {
    const tenantId = await this.ensureCentralTenantId()
    const { data, error } = await this.supabase
      .from("memberships")
      .select("role")
      .eq("tenant_id", tenantId)
      .eq("user_id", userId)
      .maybeSingle()

    if (error || !data?.role) return "member"
    const role = String(data.role)
    if (["owner", "admin", "editor", "archivist", "artist", "member"].includes(role)) {
      return role as UserRole
    }
    return "member"
  }

  async ensureMembership(userId: string, role: UserRole): Promise<void> {
    const tenantId = await this.ensureCentralTenantId()
    const { error } = await this.supabase
      .from("memberships")
      .upsert({ tenant_id: tenantId, user_id: userId, role }, { onConflict: "tenant_id,user_id" })
    if (error) {
      throw new Error(`Failed to persist user membership: ${error.message}`)
    }
  }

  async hydrateStore(target: KmaStoreData): Promise<void> {
    await this.ensureCentralTenantId()

    const [
      importsRes,
      providerRefsRes,
      artistsRes,
      artistAliasesRes,
      managersRes,
      releasesRes,
      releaseTracksRes,
      tracksRes,
      trackArtistsRes,
      rightsRes,
      playlistsRes,
      playlistTracksRes,
      storiesRes,
      storyEntitiesRes,
      appsRes,
      claimsRes,
      editsRes,
      contribsRes,
      likesRes,
      eventsRes,
      reviewsRes,
      auditRes,
    ] = await Promise.all([
      this.supabase.from("provider_imports").select("*").order("fetched_at", { ascending: false }),
      this.supabase.from("provider_track_references").select("*").order("created_at", { ascending: false }),
      this.supabase.from("artist_profiles").select("*").order("created_at", { ascending: false }),
      this.supabase.from("artist_aliases").select("*"),
      this.supabase.from("artist_profile_managers").select("*"),
      this.supabase.from("releases").select("*").order("created_at", { ascending: false }),
      this.supabase.from("release_tracks").select("*"),
      this.supabase.from("tracks").select("*").order("created_at", { ascending: false }),
      this.supabase.from("track_artists").select("*").order("position", { ascending: true }),
      this.supabase.from("rights_declarations").select("*").order("created_at", { ascending: false }),
      this.supabase.from("editorial_playlists").select("*").order("created_at", { ascending: false }),
      this.supabase.from("editorial_playlist_tracks").select("*").order("position", { ascending: true }),
      this.supabase.from("stories").select("*").order("created_at", { ascending: false }),
      this.supabase.from("story_entities").select("*"),
      this.supabase.from("artist_applications").select("*").order("created_at", { ascending: false }),
      this.supabase.from("legacy_artist_claims").select("*").order("created_at", { ascending: false }),
      this.supabase.from("artist_profile_edit_requests").select("*").order("created_at", { ascending: false }),
      this.supabase.from("legacy_contributions").select("*").order("created_at", { ascending: false }),
      this.supabase.from("user_likes").select("*"),
      this.supabase.from("kma_listening_events").select("*").order("created_at", { ascending: false }).limit(5000),
      this.supabase.from("editorial_reviews").select("*").order("created_at", { ascending: false }).limit(1000),
      this.supabase.from("audit_records").select("*").order("created_at", { ascending: false }).limit(500),
    ])

    if (importsRes.data) {
      target.provider_imports = importsRes.data.map((r: any) => ({
        id: r.id,
        provider: r.provider,
        external_track_id: r.external_track_id,
        external_artist_id: r.external_artist_id ?? null,
        external_artist_handle: r.external_artist_handle ?? null,
        external_artist_name: r.external_artist_name ?? null,
        title: r.title,
        genre: r.genre ?? null,
        mood: r.mood ?? null,
        tags: Array.isArray(r.raw_metadata?.tags) ? r.raw_metadata.tags : [],
        duration_seconds: r.duration_seconds ?? 0,
        artwork_url: r.artwork_url ?? null,
        permalink: r.permalink ?? null,
        track_cid: r.track_cid ?? null,
        isrc: r.isrc ?? null,
        iswc: r.iswc ?? null,
        license: r.license ?? null,
        copyright_line: r.copyright_line ?? null,
        bpm: r.raw_metadata?.bpm ?? null,
        musical_key: r.raw_metadata?.musical_key ?? null,
        is_streamable: Boolean(r.is_streamable),
        is_stream_gated: Boolean(r.is_stream_gated),
        is_downloadable: Boolean(r.raw_metadata?.is_downloadable),
        is_unlisted: Boolean(r.is_unlisted),
        provider_play_count: Number(r.provider_play_count || 0),
        provider_favorite_count: Number(r.provider_favorite_count || 0),
        provider_repost_count: Number(r.provider_repost_count || 0),
        provider_comment_count: Number(r.provider_comment_count || 0),
        raw_metadata: r.raw_metadata || {},
        import_status: r.import_status,
        duplicate_of_track_id: r.duplicate_of_track_id ?? null,
        duplicate_matches: Array.isArray(r.raw_metadata?.duplicate_matches)
          ? r.raw_metadata.duplicate_matches
          : [],
        linked_track_id: r.linked_track_id ?? null,
        imported_by: r.imported_by ?? null,
        fetched_at: r.fetched_at,
        last_synced_at: r.last_synced_at,
        provider_availability:
          r.provider_availability || r.raw_metadata?.provider_availability || "available",
        last_sync_status: r.last_sync_status || r.raw_metadata?.last_sync_status || "ok",
        last_error_code: r.last_error_code ?? r.raw_metadata?.last_error_code ?? null,
        last_error_message: r.last_error_message ?? r.raw_metadata?.last_error_message ?? null,
        failed_attempts:
          typeof r.failed_attempts === "number"
            ? r.failed_attempts
            : Number(r.raw_metadata?.failed_attempts || 0),
        last_reconciled_at: r.last_reconciled_at ?? r.raw_metadata?.last_reconciled_at ?? null,
      })) as DbProviderImport[]
    }

    if (providerRefsRes.data) {
      target.provider_track_references = providerRefsRes.data.map((r: any) => ({
        id: r.id,
        track_id: r.track_id,
        provider_slug: r.provider_slug,
        external_track_id: r.external_track_id,
        external_permalink: r.external_permalink ?? null,
        provider_import_id: r.provider_import_id ?? null,
        is_primary: Boolean(r.is_primary),
        last_verified_at: r.last_verified_at ?? null,
        created_at: r.created_at,
      })) as DbProviderTrackReference[]
    }

    const aliasesByArtist = new Map<string, string[]>()
    for (const row of (artistAliasesRes.data || []) as any[]) {
      if (!row?.artist_profile_id || !row?.alias_name) continue
      const list = aliasesByArtist.get(row.artist_profile_id) || []
      if (!list.includes(row.alias_name)) list.push(row.alias_name)
      aliasesByArtist.set(row.artist_profile_id, list)
    }

    if (artistsRes.data) {
      target.artist_profiles = artistsRes.data.map((r: any) => ({
        id: r.id,
        slug: r.slug,
        display_name: r.display_name,
        sort_name: r.sort_name || r.display_name,
        aliases: aliasesByArtist.get(r.id) || [],
        biography: r.biography || "",
        historical_background: r.historical_background || "",
        musical_contributions: r.musical_contributions || "",
        influences: r.influences || "",
        country: r.country || "",
        region: r.region || "",
        place_of_origin: r.place_of_origin || "",
        active_years: r.active_years || "",
        birth_year: r.birth_year ?? null,
        death_year: r.death_year ?? null,
        portrait_url: r.portrait_url ?? null,
        portrait_credit: r.portrait_credit || "",
        cover_url: r.cover_url ?? null,
        life_status: r.life_status,
        catalogue_tier: r.catalogue_tier,
        claim_status: r.claim_status,
        verification_status: r.verification_status,
        external_provider: r.external_provider ?? null,
        external_artist_id: r.external_artist_id ?? null,
        estate_notes: r.estate_notes || "",
        timeline: [],
        archival_media: [],
        citations: [],
        external_links: [],
        published_at: r.published_at ?? null,
        created_at: r.created_at,
        updated_at: r.updated_at,
      })) as DbArtistProfile[]
    }

    if (managersRes.data) {
      target.artist_profile_managers = managersRes.data as DbProfileManager[]
    }

    if (releasesRes.data) {
      target.releases = releasesRes.data.map((r: any) => ({
        id: r.id,
        slug: r.slug,
        title: r.title,
        primary_artist_id: r.primary_artist_id ?? null,
        release_type: r.release_type,
        release_date: r.release_date ?? null,
        release_year: r.release_year ?? null,
        label_imprint: r.label_imprint || "",
        upc_code: r.upc_code ?? null,
        cover_url: r.cover_url ?? null,
        cover_credit: r.cover_credit || "",
        liner_notes: r.liner_notes || "",
        editorial_status: r.editorial_status,
        rights_status: r.rights_status,
        published_at: r.published_at ?? null,
        created_at: r.created_at,
        updated_at: r.updated_at,
      })) as DbRelease[]
    }

    const creditsByTrack = new Map<string, DbTrack["artist_credits"]>()
    for (const c of (trackArtistsRes.data || []) as any[]) {
      const list = creditsByTrack.get(c.track_id) || []
      list.push({
        artist_profile_id: c.artist_profile_id,
        role: c.role,
        credit_notes: c.credit_notes || "",
        position: c.position ?? 0,
      })
      creditsByTrack.set(c.track_id, list)
    }

    const releaseIdByTrack = new Map<string, string>()
    for (const rt of (releaseTracksRes.data || []) as any[]) {
      if (rt?.track_id && rt?.release_id && !releaseIdByTrack.has(rt.track_id)) {
        releaseIdByTrack.set(rt.track_id, rt.release_id)
      }
    }

    if (tracksRes.data) {
      target.tracks = tracksRes.data.map((r: any) => ({
        id: r.id,
        slug: r.slug,
        title: r.title,
        description: r.description || "",
        story_context: r.story_context || "",
        release_id: r.release_id ?? releaseIdByTrack.get(r.id) ?? null,
        source_import_id: r.source_import_id ?? null,
        genre: r.genre || "",
        mood: r.mood ?? null,
        tags: Array.isArray(r.tags) ? r.tags : [],
        isrc_code: r.isrc_code ?? null,
        iswc_code: r.iswc_code ?? null,
        duration_seconds: Number(r.duration_seconds || 0),
        track_number: r.track_number ?? null,
        release_year: r.release_year ?? null,
        artwork_url: r.artwork_url ?? null,
        external_provider: r.external_provider ?? null,
        external_track_id: r.external_track_id ?? null,
        external_permalink: r.external_permalink ?? null,
        artist_credits: creditsByTrack.get(r.id) || [],
        kma_play_count: Number(r.kma_play_count || 0),
        kma_like_count: Number(r.kma_like_count || 0),
        editorial_status: r.editorial_status,
        rights_status: r.rights_status,
        editorial_notes: r.editorial_notes || "",
        published_at: r.published_at ?? null,
        unpublished_at: r.unpublished_at ?? null,
        created_at: r.created_at,
        updated_at: r.updated_at,
      })) as DbTrack[]
    }

    if (rightsRes.data) {
      target.rights_declarations = rightsRes.data.map((r: any) => ({
        id: r.id,
        track_id: r.track_id ?? null,
        release_id: r.release_id ?? null,
        rights_holder: r.rights_holder || "",
        permission_scope: r.permission_scope || "restricted",
        ownership_summary: r.ownership_summary || "",
        evidence_refs: Array.isArray(r.evidence_urls) ? r.evidence_urls : [],
        declared_by: r.declared_by ?? null,
        verified_by: r.verified_by ?? null,
        verified_at: r.verified_at ?? null,
        created_at: r.created_at,
      })) as DbRightsDeclaration[]
    }

    const playlistTrackIds = new Map<string, string[]>()
    for (const row of (playlistTracksRes.data || []) as any[]) {
      const list = playlistTrackIds.get(row.playlist_id) || []
      list.push(row.track_id)
      playlistTrackIds.set(row.playlist_id, list)
    }

    if (playlistsRes.data) {
      target.editorial_playlists = playlistsRes.data.map((r: any) => ({
        id: r.id,
        slug: r.slug,
        title: r.title,
        description: r.description || "",
        curator_name: r.curator_name || "",
        cover_url: r.cover_url ?? null,
        track_ids: playlistTrackIds.get(r.id) || [],
        published_at: r.published_at ?? null,
        created_at: r.created_at,
        updated_at: r.updated_at,
      })) as DbPlaylist[]
    }

    const storyEntityMap = new Map<string, { artists: string[]; tracks: string[]; releases: string[] }>()
    for (const se of (storyEntitiesRes.data || []) as any[]) {
      const bucket = storyEntityMap.get(se.story_id) || { artists: [], tracks: [], releases: [] }
      if (se.entity_type === "artist_profile") bucket.artists.push(se.entity_id)
      else if (se.entity_type === "track") bucket.tracks.push(se.entity_id)
      else if (se.entity_type === "release") bucket.releases.push(se.entity_id)
      storyEntityMap.set(se.story_id, bucket)
    }

    if (storiesRes.data) {
      target.stories = storiesRes.data.map((r: any) => {
        const linked = storyEntityMap.get(r.id) || { artists: [], tracks: [], releases: [] }
        return {
          id: r.id,
          slug: r.slug,
          title: r.title,
          subtitle: r.subtitle || "",
          story_type: r.story_type,
          body: r.body || "",
          author_name: r.author_name || "",
          cover_url: r.cover_url ?? null,
          cover_credit: r.cover_credit || "",
          verification_status: r.verification_status,
          linked_artist_ids: linked.artists,
          linked_track_ids: linked.tracks,
          linked_release_ids: linked.releases,
          citations: [],
          published_at: r.published_at ?? null,
          created_at: r.created_at,
          updated_at: r.updated_at,
        }
      }) as DbStory[]
    }

    if (appsRes.data) {
      target.artist_applications = appsRes.data.map((r: any) => ({
        id: r.id,
        applicant_user_id: r.applicant_user_id ?? null,
        artist_name: r.artist_name,
        contact_name: r.contact_name || "",
        email: r.email,
        country: r.country || "",
        biography: r.biography || "",
        music_links: Array.isArray(r.music_links) ? r.music_links : [],
        rights_declaration_text: r.rights_declaration_text || "",
        rights_confirmed: Boolean(r.rights_confirmed),
        status: r.status,
        review_notes: r.review_notes || "",
        reviewed_by: r.reviewed_by ?? null,
        reviewed_at: r.reviewed_at ?? null,
        artist_profile_id: r.artist_profile_id ?? null,
        submitted_at: r.created_at,
      })) as DbApplication[]
    }

    if (claimsRes.data) {
      target.legacy_artist_claims = claimsRes.data.map((r: any) => ({
        id: r.id,
        artist_profile_id: r.artist_profile_id ?? null,
        artist_slug: "",
        claimant_user_id: r.claimant_user_id ?? null,
        claimant_name: r.claimant_name,
        email: r.email,
        relationship: r.relationship,
        authority_statement: r.authority_statement,
        evidence_refs: Array.isArray(r.evidence_urls) ? r.evidence_urls : [],
        status: r.status,
        review_notes: r.review_notes || "",
        reviewed_by: r.reviewed_by ?? null,
        reviewed_at: r.reviewed_at ?? null,
        submitted_at: r.created_at,
      })) as DbLegacyClaim[]
    }

    if (editsRes.data) {
      target.artist_profile_edit_requests = editsRes.data.map((r: any) => ({
        id: r.id,
        artist_slug: "",
        artist_profile_id: r.artist_profile_id ?? null,
        user_id: r.submitted_by_user_id || "",
        proposed_fields: r.proposed_fields || {},
        source_notes: r.source_notes || "",
        status: r.status,
        review_notes: r.review_notes || "",
        reviewed_by: r.reviewed_by ?? null,
        reviewed_at: r.reviewed_at ?? null,
        submitted_at: r.created_at,
      })) as DbProfileEdit[]
    }

    if (contribsRes.data) {
      target.legacy_contributions = contribsRes.data.map((r: any) => ({
        id: r.id,
        artist_profile_id: r.artist_profile_id ?? null,
        artist_slug: "",
        contributor_name: r.contributor_name,
        email: r.email || "",
        contribution_type: r.contribution_type,
        content: r.content,
        source_reference: r.source_reference || "",
        status: r.status,
        review_notes: r.review_notes || "",
        reviewed_by: r.reviewed_by ?? null,
        reviewed_at: r.reviewed_at ?? null,
        submitted_at: r.created_at,
      })) as DbLegacyContribution[]
    }

    if (likesRes.data) {
      target.user_likes = likesRes.data.map((r: any) => ({
        user_id: r.user_id,
        track_id: r.track_id,
        created_at: r.created_at,
      })) as DbLike[]
    }

    if (eventsRes.data) {
      target.kma_listening_events = eventsRes.data as DbListeningEvent[]
    }

    if (reviewsRes.data) {
      target.editorial_reviews = reviewsRes.data as DbEditorialReview[]
    }

    if (auditRes.data) {
      target.audit_records = auditRes.data as DbAuditRecord[]
    }
  }

  async insertAuditRecord(record: DbAuditRecord): Promise<void> {
    const tenantId = await this.ensureCentralTenantId()
    const { error } = await this.supabase.from("audit_records").insert({
      id: record.id,
      tenant_id: tenantId,
      actor_user_id: record.actor_user_id,
      actor_email: record.actor_email,
      action: record.action,
      entity_type: record.entity_type,
      entity_id: record.entity_id,
      metadata: record.metadata,
      created_at: record.created_at,
    })
    if (error) {
      console.error("Supabase audit insert failed:", error.message)
    }
  }

  async insertEditorialReview(review: DbEditorialReview): Promise<void> {
    const { error } = await this.supabase.from("editorial_reviews").insert({
      id: review.id,
      entity_type: review.entity_type,
      entity_id: review.entity_id,
      reviewer_id: review.reviewer_id,
      decision: review.decision,
      notes: review.notes,
      created_at: review.created_at,
    })
    if (error) {
      console.error("Supabase editorial_reviews insert failed:", error.message)
    }
  }

  async insertListeningEventAndCount(
    event: DbListeningEvent,
    trackPlayCount: number,
    incrementPlayCount: boolean
  ): Promise<void> {
    const { error } = await this.supabase.from("kma_listening_events").insert({
      id: event.id,
      track_id: event.track_id,
      user_id: event.user_id,
      session_hash: event.session_hash,
      event_type: event.event_type,
      dedup_bucket: event.dedup_bucket || null,
      created_at: event.created_at,
    })
    if (error) {
      console.error("Supabase listening event insert failed:", error.message)
      return
    }
    if (incrementPlayCount) {
      const { error: updateErr } = await this.supabase
        .from("tracks")
        .update({ kma_play_count: trackPlayCount })
        .eq("id", event.track_id)
      if (updateErr) {
        console.error("Supabase kma_play_count update failed:", updateErr.message)
      }
    }
  }

  async syncCatalogueSnapshot(data: KmaStoreData): Promise<void> {
    const tenantId = await this.ensureCentralTenantId()
    if (data.provider_imports.length > 0) {
      await this.supabase.from("provider_imports").upsert(
        data.provider_imports.map((imp) => ({
          id: imp.id,
          tenant_id: tenantId,
          provider: imp.provider,
          external_track_id: imp.external_track_id,
          external_artist_id: imp.external_artist_id,
          external_artist_handle: imp.external_artist_handle,
          external_artist_name: imp.external_artist_name,
          title: imp.title,
          genre: imp.genre,
          mood: imp.mood,
          duration_seconds: imp.duration_seconds,
          artwork_url: imp.artwork_url,
          permalink: imp.permalink,
          track_cid: imp.track_cid,
          isrc: imp.isrc,
          iswc: imp.iswc,
          license: imp.license,
          copyright_line: imp.copyright_line,
          is_streamable: imp.is_streamable,
          is_stream_gated: imp.is_stream_gated,
          is_unlisted: imp.is_unlisted,
          provider_play_count: imp.provider_play_count,
          provider_favorite_count: imp.provider_favorite_count,
          provider_repost_count: imp.provider_repost_count,
          provider_comment_count: imp.provider_comment_count,
          raw_metadata: {
            ...imp.raw_metadata,
            tags: imp.tags,
            bpm: imp.bpm,
            musical_key: imp.musical_key,
            is_downloadable: imp.is_downloadable,
            duplicate_matches: imp.duplicate_matches,
            provider_availability: imp.provider_availability || "available",
            last_sync_status: imp.last_sync_status || "ok",
            last_error_code: imp.last_error_code ?? null,
            last_error_message: imp.last_error_message ?? null,
            failed_attempts: imp.failed_attempts ?? 0,
            last_reconciled_at: imp.last_reconciled_at ?? null,
          },
          import_status: imp.import_status,
          duplicate_of_track_id: imp.duplicate_of_track_id,
          linked_track_id: imp.linked_track_id,
          imported_by: imp.imported_by,
          fetched_at: imp.fetched_at,
          last_synced_at: imp.last_synced_at,
          provider_availability: imp.provider_availability || "available",
          last_sync_status: imp.last_sync_status || "ok",
          last_error_code: imp.last_error_code ?? null,
          last_error_message: imp.last_error_message ?? null,
          failed_attempts: imp.failed_attempts ?? 0,
          last_reconciled_at: imp.last_reconciled_at ?? null,
        })),
        { onConflict: "id" }
      )
    }

    if (data.artist_profiles.length > 0) {
      await this.supabase.from("artist_profiles").upsert(
        data.artist_profiles.map((a) => ({
          id: a.id,
          tenant_id: tenantId,
          slug: a.slug,
          display_name: a.display_name,
          sort_name: a.sort_name,
          biography: a.biography,
          historical_background: a.historical_background,
          musical_contributions: a.musical_contributions,
          influences: a.influences,
          country: a.country,
          region: a.region,
          place_of_origin: a.place_of_origin,
          active_years: a.active_years,
          birth_year: a.birth_year,
          death_year: a.death_year,
          portrait_url: a.portrait_url,
          portrait_credit: a.portrait_credit,
          cover_url: a.cover_url,
          life_status: a.life_status,
          catalogue_tier: a.catalogue_tier,
          claim_status: a.claim_status,
          verification_status: a.verification_status,
          external_provider: a.external_provider,
          external_artist_id: a.external_artist_id,
          estate_notes: a.estate_notes,
          published_at: a.published_at,
          created_at: a.created_at,
          updated_at: a.updated_at,
        })),
        { onConflict: "id" }
      )
    }

    if (data.releases.length > 0) {
      await this.supabase.from("releases").upsert(
        data.releases.map((r) => ({
          id: r.id,
          tenant_id: tenantId,
          primary_artist_id: r.primary_artist_id,
          title: r.title,
          slug: r.slug,
          release_type: r.release_type,
          release_date: r.release_date,
          release_year: r.release_year,
          label_imprint: r.label_imprint,
          upc_code: r.upc_code,
          cover_url: r.cover_url,
          cover_credit: r.cover_credit,
          liner_notes: r.liner_notes,
          editorial_status: r.editorial_status,
          rights_status: r.rights_status,
          published_at: r.published_at,
          created_at: r.created_at,
          updated_at: r.updated_at,
        })),
        { onConflict: "id" }
      )
    }

    if (data.tracks.length > 0) {
      await this.supabase.from("tracks").upsert(
        data.tracks.map((t) => ({
          id: t.id,
          tenant_id: tenantId,
          release_id: t.release_id,
          source_import_id: t.source_import_id,
          title: t.title,
          slug: t.slug,
          description: t.description,
          story_context: t.story_context,
          genre: t.genre,
          mood: t.mood,
          tags: t.tags,
          isrc_code: t.isrc_code,
          iswc_code: t.iswc_code,
          duration_seconds: t.duration_seconds,
          track_number: t.track_number,
          release_year: t.release_year,
          artwork_url: t.artwork_url,
          external_provider: t.external_provider,
          external_track_id: t.external_track_id,
          external_permalink: t.external_permalink,
          kma_play_count: t.kma_play_count,
          kma_like_count: t.kma_like_count,
          editorial_status: t.editorial_status,
          rights_status: t.rights_status,
          editorial_notes: t.editorial_notes,
          published_at: t.published_at,
          unpublished_at: t.unpublished_at,
          created_at: t.created_at,
          updated_at: t.updated_at,
        })),
        { onConflict: "id" }
      )
    }

    if (data.rights_declarations.length > 0) {
      await this.supabase.from("rights_declarations").upsert(
        data.rights_declarations.map((rd) => ({
          id: rd.id,
          track_id: rd.track_id,
          release_id: rd.release_id,
          declared_by: rd.declared_by,
          rights_holder: rd.rights_holder,
          permission_scope: rd.permission_scope,
          ownership_summary: rd.ownership_summary,
          evidence_urls: rd.evidence_refs,
          verified_by: rd.verified_by,
          verified_at: rd.verified_at,
          created_at: rd.created_at,
        })),
        { onConflict: "id" }
      )
    }

    const aliasRows = data.artist_profiles.flatMap((a) =>
      (Array.isArray(a.aliases) ? a.aliases : [])
        .map((alias) => alias.trim())
        .filter(Boolean)
        .map((alias_name) => ({
          artist_profile_id: a.id,
          alias_name,
          alias_type: "also_known_as",
        }))
    )
    if (aliasRows.length > 0) {
      await this.supabase
        .from("artist_aliases")
        .upsert(aliasRows, { onConflict: "artist_profile_id,alias_name" })
    }

    const creditRows = data.tracks.flatMap((t) =>
      (t.artist_credits || []).map((c, idx) => ({
        track_id: t.id,
        artist_profile_id: c.artist_profile_id,
        role: c.role || "primary",
        credit_notes: c.credit_notes || "",
        position: typeof c.position === "number" ? c.position : idx,
      }))
    )
    if (creditRows.length > 0) {
      await this.supabase
        .from("track_artists")
        .upsert(creditRows, { onConflict: "track_id,artist_profile_id,role" })
    }

    const releaseTrackRows = data.tracks
      .filter((t) => Boolean(t.release_id))
      .map((t) => ({
        release_id: t.release_id as string,
        track_id: t.id,
        disc_number: 1,
        position: t.track_number ?? 0,
      }))
    if (releaseTrackRows.length > 0) {
      await this.supabase
        .from("release_tracks")
        .upsert(releaseTrackRows, { onConflict: "release_id,track_id" })
    }

    if (data.provider_track_references.length > 0) {
      await this.supabase.from("provider_track_references").upsert(
        data.provider_track_references.map((ref) => ({
          id: ref.id,
          track_id: ref.track_id,
          provider_slug: ref.provider_slug,
          external_track_id: ref.external_track_id,
          external_permalink: ref.external_permalink,
          provider_import_id: ref.provider_import_id,
          is_primary: ref.is_primary,
          last_verified_at: ref.last_verified_at,
          created_at: ref.created_at,
        })),
        { onConflict: "provider_slug,external_track_id" }
      )
    }
  }
}

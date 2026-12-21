import React, { useCallback, useEffect, useState } from "react"
import { Link } from "react-router-dom"
import useAuthStore, { getSessionToken } from "@/stores/authStore"

const STATUS_BADGE = {
  imported: "border-stone-400/50 text-stone-300",
  organised: "border-sky-400/50 text-sky-300",
  under_review: "border-amber-400/50 text-amber-300",
  approved: "border-emerald-400/50 text-emerald-300",
  published: "border-[#9a7938] bg-[#9a7938]/15 text-[#e6c98b]",
  unpublished: "border-stone-500/60 text-stone-400",
  restricted: "border-red-400/50 text-red-300",
  duplicate: "border-amber-500/50 text-amber-300",
  linked: "border-emerald-500/50 text-emerald-300",
  ignored: "border-stone-600 text-stone-500",
  pending: "border-amber-400/50 text-amber-300",
  cleared: "border-emerald-400/50 text-emerald-300",
  documented_only: "border-sky-400/50 text-sky-300",
  disputed: "border-red-400/50 text-red-300",
}

const NEXT_STATUS_OPTIONS = {
  imported: ["organised", "under_review", "restricted"],
  organised: ["under_review", "imported", "restricted"],
  under_review: ["approved", "organised", "restricted"],
  approved: ["published", "under_review", "restricted"],
  published: ["unpublished", "restricted"],
  unpublished: ["under_review", "approved", "published", "restricted"],
  restricted: ["under_review", "unpublished"],
}

async function apiJson(url, options = {}) {
  const token = getSessionToken()
  const res = await fetch(url, {
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {}),
    },
    ...options,
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`)
  }
  return data
}

const TABS = [
  { id: "overview", label: "Overview" },
  { id: "imports", label: "Audius Import" },
  { id: "tracks", label: "Catalogue" },
  { id: "artists", label: "Artists & Legacy" },
  { id: "releases", label: "Releases & Playlists" },
  { id: "stories", label: "Stories" },
  { id: "reviews", label: "Reviews & Claims" },
  { id: "analytics", label: "Analytics" },
  { id: "audit", label: "Audit Log" },
]

export default function KmaEditorialAdmin() {
  const { currentUser } = useAuthStore()
  const isAdmin = Boolean(currentUser?.is_admin)
  const visibleTabs = isAdmin ? TABS : TABS.filter((t) => t.id !== "audit")
  const [tab, setTab] = useState("overview")
  const [notice, setNotice] = useState({ type: "", text: "" })
  const [loading, setLoading] = useState(false)

  const [overview, setOverview] = useState(null)
  const [imports, setImports] = useState([])
  const [tracks, setTracks] = useState([])
  const [artists, setArtists] = useState([])
  const [releases, setReleases] = useState([])
  const [playlists, setPlaylists] = useState([])
  const [stories, setStories] = useState([])
  const [applications, setApplications] = useState([])
  const [claims, setClaims] = useState([])
  const [edits, setEdits] = useState([])
  const [contributions, setContributions] = useState([])
  const [audit, setAudit] = useState([])
  const [analytics, setAnalytics] = useState(null)

  const [fetchMode, setFetchMode] = useState("handle")
  const [fetchQuery, setFetchQuery] = useState("")
  const [trackFilter, setTrackFilter] = useState("")
  const [previewUrl, setPreviewUrl] = useState("")

  // Draft forms
  const [newArtist, setNewArtist] = useState({
    display_name: "",
    life_status: "living",
    catalogue_tier: "established",
    country: "",
    region: "",
    place_of_origin: "",
    active_years: "",
    biography: "",
    historical_background: "",
    musical_contributions: "",
    influences: "",
    portrait_url: "",
    portrait_credit: "",
    verification_status: "verified",
    publish: false,
  })
  const [editingArtistId, setEditingArtistId] = useState(null)
  const [timelineDraft, setTimelineDraft] = useState({ year: "", title: "", description: "", source_citation: "", verification_status: "verified" })
  const [mediaDraft, setMediaDraft] = useState({ media_type: "photograph", url: "", caption: "", year_label: "", credit: "", rights_status: "cleared", published: true })

  const [newRelease, setNewRelease] = useState({ title: "", release_type: "single", release_year: "", label_imprint: "", primary_artist_id: "", liner_notes: "", cover_url: "", publish: false })
  const [newPlaylist, setNewPlaylist] = useState({ title: "", description: "", curator_name: "KMA Editorial", track_ids: [], publish: false })
  const [newStory, setNewStory] = useState({ title: "", subtitle: "", story_type: "essay", author_name: "", body: "", verification_status: "verified", linked_artist_ids: [], linked_track_ids: [], publish: false })

  const [selectedTrack, setSelectedTrack] = useState(null)
  const [rightsDraft, setRightsDraft] = useState({ rights_holder: "", permission_scope: "streaming_only", ownership_summary: "", evidence_ref: "" })

  const showNotice = (type, text) => setNotice({ type, text })

  const loadAll = useCallback(async () => {
    setLoading(true)
    try {
      const [ov, imp, tr, ar, rel, pl, st, ap, cl, ed, co, au, an] = await Promise.all([
        apiJson("/api/admin/overview"),
        apiJson("/api/admin/imports"),
        apiJson("/api/admin/tracks"),
        apiJson("/api/admin/artists"),
        apiJson("/api/admin/releases"),
        apiJson("/api/admin/playlists"),
        apiJson("/api/admin/stories"),
        apiJson("/api/admin/applications"),
        apiJson("/api/admin/legacy-claims"),
        apiJson("/api/admin/profile-edits"),
        apiJson("/api/admin/contributions"),
        isAdmin ? apiJson("/api/admin/audit") : Promise.resolve({ audit_records: [] }),
        apiJson("/api/admin/analytics"),
      ])
      setOverview(ov)
      setImports(imp.imports || [])
      setTracks(tr.tracks || [])
      setArtists(ar.artists || [])
      setReleases(rel.releases || [])
      setPlaylists(pl.playlists || [])
      setStories(st.stories || [])
      setApplications(ap.applications || [])
      setClaims(cl.claims || [])
      setEdits(ed.edits || [])
      setContributions(co.contributions || [])
      setAudit(au.audit_records || [])
      setAnalytics(an)
      if (!fetchQuery && ov.default_audius_handle) {
        setFetchQuery(ov.default_audius_handle)
      }
    } catch (err) {
      showNotice("error", err.message)
    } finally {
      setLoading(false)
    }
  }, [isAdmin])

  useEffect(() => {
    loadAll()
  }, [loadAll])

  const handleFetchAudius = async (e) => {
    e.preventDefault()
    if (fetchMode !== "trending" && !fetchQuery.trim()) return
    setLoading(true)
    showNotice("", "")
    try {
      const res = await apiJson("/api/admin/audius/fetch", {
        method: "POST",
        body: JSON.stringify({
          mode: fetchMode,
          query: fetchMode === "trending" ? "" : fetchQuery.trim(),
          limit: fetchMode === "trending" ? 20 : 40,
        }),
      })
      showNotice(
        "success",
        `Fetched ${res.summary.fetched} track(s) from ${res.source}: ${res.summary.created} new, ${res.summary.updated} refreshed, ${res.summary.duplicates} flagged as possible duplicates.`
      )
      await loadAll()
    } catch (err) {
      showNotice("error", err.message)
    } finally {
      setLoading(false)
    }
  }

  const handleOrganiseImport = async (imp) => {
    try {
      const res = await apiJson(`/api/admin/imports/${imp.id}/organise`, {
        method: "POST",
        body: JSON.stringify({ title: imp.title }),
      })
      showNotice("success", `Imported "${imp.title}" into KMA Catalogue as an unpublished draft. Complete the checklist below to publish.`)
      await loadAll()
      if (res?.track) {
        setSelectedTrack({ ...res.track, artist_credits: res.track.artist_credits || [] })
      }
      setTab("tracks")
    } catch (err) {
      showNotice("error", err.message)
    }
  }

  const handleIgnoreImport = async (imp) => {
    try {
      await apiJson(`/api/admin/imports/${imp.id}/ignore`, { method: "POST" })
      showNotice("success", `Marked "${imp.title}" as ignored.`)
      await loadAll()
    } catch (err) {
      showNotice("error", err.message)
    }
  }

  const handleSaveTrackDetails = async (e) => {
    e.preventDefault()
    if (!selectedTrack) return
    try {
      const res = await apiJson(`/api/admin/tracks/${selectedTrack.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          title: selectedTrack.title,
          description: selectedTrack.description,
          story_context: selectedTrack.story_context,
          genre: selectedTrack.genre,
          release_id: selectedTrack.release_id || null,
          release_year: selectedTrack.release_year || null,
          editorial_notes: selectedTrack.editorial_notes,
          artist_credits: selectedTrack.artist_credits || [],
          rights_status: selectedTrack.rights_status,
        }),
      })
      showNotice("success", `Saved KMA metadata for "${selectedTrack.title}" (original Audius snapshot preserved).`)
      await loadAll()
      if (res?.track) {
        setSelectedTrack({ ...res.track, artist_credits: res.track.artist_credits || [] })
      }
    } catch (err) {
      showNotice("error", err.message)
    }
  }

  const handleRecordRights = async (e) => {
    e.preventDefault()
    if (!selectedTrack) return
    const scope = rightsDraft.permission_scope
    const nextRightsStatus =
      scope === "documented_only"
        ? "documented_only"
        : scope === "restricted"
        ? "restricted"
        : "cleared"
    try {
      await apiJson(`/api/admin/tracks/${selectedTrack.id}/rights`, {
        method: "POST",
        body: JSON.stringify({
          rights_holder: rightsDraft.rights_holder,
          permission_scope: scope,
          ownership_summary: rightsDraft.ownership_summary,
          evidence_refs: rightsDraft.evidence_ref ? [rightsDraft.evidence_ref] : [],
        }),
      })
      setRightsDraft({ rights_holder: "", permission_scope: "streaming_only", ownership_summary: "", evidence_ref: "" })
      showNotice("success", "Rights declaration recorded.")
      await loadAll()
      setSelectedTrack((prev) => (prev ? { ...prev, rights_status: nextRightsStatus } : null))
    } catch (err) {
      showNotice("error", err.message)
    }
  }

  const handleTransitionStatus = async (trackId, nextStatus) => {
    try {
      await apiJson(`/api/admin/tracks/${trackId}/status`, {
        method: "POST",
        body: JSON.stringify({ status: nextStatus }),
      })
      showNotice("success", `Track moved to '${nextStatus.replaceAll("_", " ")}'.`)
      await loadAll()
      if (selectedTrack?.id === trackId) {
        setSelectedTrack((prev) => (prev ? { ...prev, editorial_status: nextStatus } : null))
      }
    } catch (err) {
      showNotice("error", err.message)
    }
  }

  const handleSaveArtist = async (e) => {
    e.preventDefault()
    try {
      if (editingArtistId) {
        await apiJson(`/api/admin/artists/${editingArtistId}`, {
          method: "PATCH",
          body: JSON.stringify(newArtist),
        })
        showNotice("success", `Updated artist profile "${newArtist.display_name}".`)
      } else {
        await apiJson("/api/admin/artists", {
          method: "POST",
          body: JSON.stringify(newArtist),
        })
        showNotice("success", `Created artist profile "${newArtist.display_name}".`)
      }
      setEditingArtistId(null)
      setNewArtist({
        display_name: "",
        life_status: "living",
        catalogue_tier: "established",
        country: "",
        region: "",
        place_of_origin: "",
        active_years: "",
        biography: "",
        historical_background: "",
        musical_contributions: "",
        influences: "",
        portrait_url: "",
        portrait_credit: "",
        verification_status: "verified",
        publish: false,
      })
      await loadAll()
    } catch (err) {
      showNotice("error", err.message)
    }
  }

  const handleToggleArtistPublish = async (artist) => {
    try {
      await apiJson(`/api/admin/artists/${artist.id}`, {
        method: "PATCH",
        body: JSON.stringify({ publish: !artist.published_at }),
      })
      showNotice("success", `${artist.display_name} ${artist.published_at ? "unpublished" : "published"}.`)
      await loadAll()
    } catch (err) {
      showNotice("error", err.message)
    }
  }

  const handleAddTimeline = async (artist) => {
    if (!timelineDraft.title.trim()) return
    const next = [
      ...(artist.timeline || []),
      {
        id: `${Date.now()}`,
        year: timelineDraft.year ? Number(timelineDraft.year) : null,
        date_label: timelineDraft.year || "",
        title: timelineDraft.title,
        description: timelineDraft.description,
        source_citation: timelineDraft.source_citation,
        verification_status: timelineDraft.verification_status,
      },
    ]
    await apiJson(`/api/admin/artists/${artist.id}`, { method: "PATCH", body: JSON.stringify({ timeline: next }) })
    setTimelineDraft({ year: "", title: "", description: "", source_citation: "", verification_status: "verified" })
    showNotice("success", "Timeline milestone added.")
    await loadAll()
  }

  const handleAddMedia = async (artist) => {
    if (!mediaDraft.url.trim()) return
    const next = [
      ...(artist.archival_media || []),
      { id: `${Date.now()}`, ...mediaDraft, alt_text: mediaDraft.caption },
    ]
    await apiJson(`/api/admin/artists/${artist.id}`, { method: "PATCH", body: JSON.stringify({ archival_media: next }) })
    setMediaDraft({ media_type: "photograph", url: "", caption: "", year_label: "", credit: "", rights_status: "cleared", published: true })
    showNotice("success", "Archival image reference added.")
    await loadAll()
  }

  const handleCreateRelease = async (e) => {
    e.preventDefault()
    try {
      await apiJson("/api/admin/releases", { method: "POST", body: JSON.stringify(newRelease) })
      setNewRelease({ title: "", release_type: "single", release_year: "", label_imprint: "", primary_artist_id: "", liner_notes: "", cover_url: "", publish: false })
      showNotice("success", "Release created.")
      await loadAll()
    } catch (err) {
      showNotice("error", err.message)
    }
  }

  const handleCreatePlaylist = async (e) => {
    e.preventDefault()
    try {
      await apiJson("/api/admin/playlists", { method: "POST", body: JSON.stringify(newPlaylist) })
      setNewPlaylist({ title: "", description: "", curator_name: "KMA Editorial", track_ids: [], publish: false })
      showNotice("success", "Curated playlist created.")
      await loadAll()
    } catch (err) {
      showNotice("error", err.message)
    }
  }

  const handleCreateStory = async (e) => {
    e.preventDefault()
    try {
      await apiJson("/api/admin/stories", { method: "POST", body: JSON.stringify(newStory) })
      setNewStory({ title: "", subtitle: "", story_type: "essay", author_name: "", body: "", verification_status: "verified", linked_artist_ids: [], linked_track_ids: [], publish: false })
      showNotice("success", "Story saved.")
      await loadAll()
    } catch (err) {
      showNotice("error", err.message)
    }
  }

  const handleReviewAction = async (path, status, label) => {
    try {
      await apiJson(path, { method: "POST", body: JSON.stringify({ status }) })
      showNotice("success", `${label} marked as '${status.replaceAll("_", " ")}'.`)
      await loadAll()
    } catch (err) {
      showNotice("error", err.message)
    }
  }

  const filteredTracks = trackFilter ? tracks.filter((t) => t.editorial_status === trackFilter) : tracks

  return (
    <div className="min-h-screen bg-[#0a0a08] text-[#faf8f3]">
      <header className="border-b border-[#2a2720] bg-[#100f0c]">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-6 py-4">
          <div className="flex items-center gap-4">
            <img src="/logo.png" alt="KMA" className="h-10 w-10 object-contain" />
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.26em] text-[#9a7938]">
                Private Editorial Console
              </p>
              <h1 className="font-serif text-xl tracking-tight">Kulture Media Africa · Catalogue Desk</h1>
            </div>
          </div>
          <div className="flex items-center gap-4 text-xs">
            <span className="font-mono text-[#9a9386]">{currentUser?.email}</span>
            <Link to="/" className="border border-[#3a352c] px-3 py-1.5 uppercase tracking-wider text-[#d6cebe] hover:border-[#9a7938]">
              Public Site ↗
            </Link>
          </div>
        </div>
        <nav className="mx-auto flex max-w-7xl gap-1 overflow-x-auto px-6">
          {visibleTabs.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`shrink-0 border-b-2 px-3 py-3 text-xs uppercase tracking-[0.14em] transition ${
                tab === item.id
                  ? "border-[#9a7938] text-[#e6c98b]"
                  : "border-transparent text-[#8c8577] hover:text-[#faf8f3]"
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>
      </header>

      <main className="mx-auto max-w-7xl px-6 py-8">
        {notice.text && (
          <div
            role="status"
            className={`mb-6 flex items-center justify-between border px-4 py-3 text-sm ${
              notice.type === "error"
                ? "border-red-500/40 bg-red-950/40 text-red-200"
                : "border-[#9a7938]/50 bg-[#9a7938]/10 text-[#f1e1bc]"
            }`}
          >
            <span>{notice.text}</span>
            <button type="button" onClick={() => setNotice({ type: "", text: "" })} className="ml-4 text-xs uppercase opacity-70 hover:opacity-100">
              Dismiss
            </button>
          </div>
        )}

        {previewUrl && (
          <div className="mb-6 flex flex-wrap items-center justify-between gap-4 border border-[#3a352c] bg-[#14130f] px-4 py-3">
            <span className="text-xs uppercase tracking-wider text-[#9a7938]">Admin Audio Preview (Unpublished)</span>
            <audio controls autoPlay src={previewUrl} className="h-8 flex-1 max-w-xl" />
            <button type="button" onClick={() => setPreviewUrl("")} className="text-xs uppercase text-[#8c8577] hover:text-white">
              Close
            </button>
          </div>
        )}

        {/* OVERVIEW */}
        {tab === "overview" && overview && (
          <div className="space-y-8">
            <div className="flex flex-wrap items-center justify-between gap-4 border border-[#9a7938]/40 bg-[#14120d] px-5 py-4">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#9a7938]">
                  Audius Audio Infrastructure
                </p>
                <p className="mt-1 text-sm text-[#e7e1d4]">
                  {overview.music_provider?.reachable
                    ? `Connected (${overview.music_provider.mode === "authenticated_api" ? "authenticated API key active" : "public discovery"}) via ${overview.music_provider.activeHost}`
                    : "Audius API is currently unreachable. Check network or AUDIUS_API_KEY."}
                </p>
                {overview.counts.tracks_by_status.published === 0 && (
                  <p className="mt-1 text-xs text-[#9a9386]">
                    Nothing is auto-published to the public site. Import tracks in Audius Import → Organise & link an artist → Record rights → Approve → Publish.
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setTab("imports")}
                className="bg-[#9a7938] px-4 py-2 text-xs font-semibold uppercase tracking-[0.16em] text-[#0a0a08]"
              >
                Open Audius Import →
              </button>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {[
                ["Audius Imports", overview.counts.provider_imports, `${overview.counts.duplicates} flagged duplicates`],
                ["Published Tracks", overview.counts.tracks_by_status.published, `${overview.counts.tracks_total} total in KMA`],
                ["Artist Records", overview.counts.artists_published, `${overview.counts.legacy_artists} legacy / deceased`],
                ["Pending Reviews", overview.counts.pending_applications + overview.counts.pending_claims + overview.counts.pending_edits + overview.counts.pending_contributions, "Apps · Claims · Edits · Corrections"],
              ].map(([label, value, sub]) => (
                <div key={label} className="border border-[#2a2720] bg-[#12110e] p-5">
                  <p className="text-[11px] uppercase tracking-[0.2em] text-[#9a7938]">{label}</p>
                  <p className="mt-3 font-serif text-4xl">{value}</p>
                  <p className="mt-2 text-xs text-[#8c8577]">{sub}</p>
                </div>
              ))}
            </div>

            <div className="grid gap-6 lg:grid-cols-2">
              <div className="border border-[#2a2720] bg-[#12110e] p-6">
                <h2 className="font-serif text-2xl">Catalogue Pipeline</h2>
                <div className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
                  {Object.entries(overview.counts.tracks_by_status).map(([status, count]) => (
                    <button
                      key={status}
                      type="button"
                      onClick={() => {
                        setTrackFilter(status)
                        setTab("tracks")
                      }}
                      className="border border-[#2a2720] p-3 text-left hover:border-[#9a7938]"
                    >
                      <p className="text-[10px] uppercase tracking-wider text-[#8c8577]">{status.replaceAll("_", " ")}</p>
                      <p className="mt-1 font-mono text-xl">{count}</p>
                    </button>
                  ))}
                </div>
              </div>

              <div className="border border-[#2a2720] bg-[#12110e] p-6">
                <h2 className="font-serif text-2xl">Separated Listening Metrics</h2>
                <p className="mt-2 text-xs text-[#8c8577]">{overview.analytics.note}</p>
                <div className="mt-5 grid grid-cols-2 gap-4 text-sm">
                  <div className="border-l-2 border-[#9a7938] pl-3">
                    <p className="text-[10px] uppercase tracking-wider text-[#9a7938]">KMA Plays (Internal)</p>
                    <p className="mt-1 font-mono text-2xl">{overview.analytics.kma_play_starts}</p>
                    <p className="text-[11px] text-[#8c8577]">{overview.analytics.kma_play_completes} completes · {overview.analytics.kma_total_likes} likes</p>
                  </div>
                  <div className="border-l-2 border-[#4f4b43] pl-3">
                    <p className="text-[10px] uppercase tracking-wider text-[#8c8577]">Audius Snapshot (External)</p>
                    <p className="mt-1 font-mono text-2xl">{overview.analytics.audius_reported_play_snapshot_total.toLocaleString()}</p>
                    <p className="text-[11px] text-[#8c8577]">Reported by Audius API</p>
                  </div>
                </div>
              </div>
            </div>

            {isAdmin && (
              <div className="border border-[#2a2720] bg-[#12110e] p-6">
                <div className="flex items-center justify-between">
                  <h2 className="font-serif text-2xl">Recent Editorial Audit Trail</h2>
                  <span className="font-mono text-[11px] text-[#8c8577]">Persistence: {overview.persistence}</span>
                </div>
                {overview.recent_audit.length === 0 ? (
                  <p className="mt-4 text-sm text-[#8c8577]">No administrative actions recorded yet.</p>
                ) : (
                  <div className="mt-4 divide-y divide-[#222019] text-xs">
                    {overview.recent_audit.map((a) => (
                      <div key={a.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                        <div>
                          <span className="font-mono text-[#e6c98b]">{a.action}</span>
                          <span className="ml-2 text-[#8c8577]">{a.entity_type} · {a.entity_id}</span>
                        </div>
                        <span className="text-[#706a5e]">{a.actor_email || "system"} · {new Date(a.created_at).toLocaleString()}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* AUDIUS IMPORT */}
        {tab === "imports" && (
          <div className="space-y-8">
            <form onSubmit={handleFetchAudius} className="border border-[#2a2720] bg-[#12110e] p-6">
              <p className="text-[11px] uppercase tracking-[0.2em] text-[#9a7938]">Step 1 · Fetch from Audius Infrastructure</p>
              <h2 className="mt-2 font-serif text-3xl">Import recordings for review</h2>
              <p className="mt-2 max-w-2xl text-sm text-[#8c8577]">
                Fetched tracks are stored as raw provider snapshots and checked for duplicates. Nothing fetched here is ever published automatically.
              </p>
              <div className="mt-5 flex flex-wrap gap-3">
                <select
                  value={fetchMode}
                  onChange={(e) => setFetchMode(e.target.value)}
                  className="border border-[#3a352c] bg-[#0a0a08] px-3 py-2.5 text-sm text-[#faf8f3]"
                >
                  <option value="handle">By Audius Handle</option>
                  <option value="search">Search Audius Tracks</option>
                  <option value="track_id">By Audius Track ID</option>
                  <option value="trending">Trending on Audius (preview import)</option>
                </select>
                {fetchMode !== "trending" && (
                  <input
                    value={fetchQuery}
                    onChange={(e) => setFetchQuery(e.target.value)}
                    placeholder={fetchMode === "handle" ? "e.g. kulturemediaafrica" : fetchMode === "track_id" ? "e.g. D7KyD" : "Search term"}
                    className="min-w-[260px] flex-1 border border-[#3a352c] bg-[#0a0a08] px-4 py-2.5 text-sm text-[#faf8f3]"
                  />
                )}
                <button
                  disabled={loading}
                  className="bg-[#9a7938] px-6 py-2.5 text-xs font-semibold uppercase tracking-[0.16em] text-[#0a0a08] disabled:opacity-50"
                >
                  {loading ? "Fetching…" : "Fetch from Audius"}
                </button>
              </div>
            </form>

            <div className="border border-[#2a2720] bg-[#12110e] p-6">
              <h3 className="font-serif text-2xl">Imported Provider Snapshots ({imports.length})</h3>
              {imports.length === 0 ? (
                <p className="mt-4 text-sm text-[#8c8577]">No Audius tracks imported yet. Use the form above to fetch tracks.</p>
              ) : (
                <div className="mt-4 divide-y divide-[#222019]">
                  {imports.map((imp) => (
                    <div key={imp.id} className="flex flex-col gap-3 py-4 lg:flex-row lg:items-center lg:justify-between">
                      <div className="flex items-start gap-4">
                        {imp.artwork_url ? (
                          <img src={imp.artwork_url} alt="" className="h-14 w-14 object-cover" />
                        ) : (
                          <div className="h-14 w-14 bg-[#222019]" />
                        )}
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="font-serif text-xl">{imp.title}</p>
                            <span className={`border px-2 py-0.5 font-mono text-[10px] uppercase ${STATUS_BADGE[imp.import_status] || ""}`}>
                              {imp.import_status}
                            </span>
                          </div>
                          <p className="mt-1 text-xs text-[#9a9386]">
                            {imp.external_artist_name} (@{imp.external_artist_handle}) · ID: <span className="font-mono">{imp.external_track_id}</span>
                            {imp.isrc ? ` · ISRC: ${imp.isrc}` : ""}
                            {imp.license ? ` · License: ${imp.license}` : ""}
                          </p>
                          <p className="mt-1 font-mono text-[11px] text-[#706a5e]">
                            Audius snapshot: {imp.provider_play_count.toLocaleString()} plays · {imp.provider_favorite_count} favs · Streamable: {imp.is_streamable ? "yes" : "no"}
                          </p>
                          {imp.duplicate_matches?.length > 0 && (
                            <p className="mt-1 text-xs text-amber-300">
                              ⚠ {imp.duplicate_matches.map((m) => m.reason).join(" ")}
                            </p>
                          )}
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => setPreviewUrl(`/api/admin/imports/${imp.id}/stream`)}
                          className="border border-[#3a352c] px-3 py-1.5 text-[11px] uppercase tracking-wider text-[#d6cebe] hover:border-[#9a7938]"
                        >
                          Preview
                        </button>
                        {!imp.linked_track_id && imp.import_status !== "ignored" && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleOrganiseImport(imp)}
                              className="bg-[#faf8f3] px-3 py-1.5 text-[11px] font-medium uppercase tracking-wider text-[#0a0a08]"
                            >
                              Add to Catalogue
                            </button>
                            <button
                              type="button"
                              onClick={() => handleIgnoreImport(imp)}
                              className="border border-[#3a352c] px-3 py-1.5 text-[11px] uppercase tracking-wider text-[#8c8577]"
                            >
                              Ignore
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* TRACKS & RIGHTS WORKFLOW */}
        {tab === "tracks" && (
          <div className="grid gap-6 lg:grid-cols-[1.1fr_0.9fr]">
            <div className="border border-[#2a2720] bg-[#12110e] p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="font-serif text-2xl">KMA Catalogue ({filteredTracks.length})</h2>
                <select
                  value={trackFilter}
                  onChange={(e) => setTrackFilter(e.target.value)}
                  className="border border-[#3a352c] bg-[#0a0a08] px-3 py-1.5 text-xs text-[#faf8f3]"
                >
                  <option value="">All statuses</option>
                  {["imported", "organised", "under_review", "approved", "published", "unpublished", "restricted"].map((s) => (
                    <option key={s} value={s}>{s.replaceAll("_", " ")}</option>
                  ))}
                </select>
              </div>
              {filteredTracks.length === 0 ? (
                <p className="mt-4 text-sm text-[#8c8577]">No tracks in this view yet. Import tracks from the Audius Import tab.</p>
              ) : (
                <div className="mt-4 divide-y divide-[#222019]">
                  {filteredTracks.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setSelectedTrack({ ...t, artist_credits: t.artist_credits || [] })}
                      className={`flex w-full items-center justify-between gap-3 py-4 text-left transition ${
                        selectedTrack?.id === t.id ? "bg-[#1a1813] px-3" : "hover:bg-[#161410]"
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="truncate font-serif text-xl">{t.title}</p>
                        <p className="mt-1 text-xs text-[#8c8577]">
                          {t.artists?.map((a) => a.display_name).join(", ") || "No KMA artist linked yet"} · {t.genre}
                        </p>
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-1">
                        <span className={`border px-2 py-0.5 font-mono text-[10px] uppercase ${STATUS_BADGE[t.editorial_status] || ""}`}>
                          {t.editorial_status.replaceAll("_", " ")}
                        </span>
                        <span className={`font-mono text-[10px] uppercase text-[#8c8577]`}>
                          rights: {t.rights_status}
                        </span>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="border border-[#2a2720] bg-[#12110e] p-6">
              {!selectedTrack ? (
                <p className="text-sm text-[#8c8577]">Select a track on the left to organise KMA metadata, link artists/releases, record rights, and approve publication.</p>
              ) : (
                <div className="space-y-6">
                  <div className="flex items-start justify-between gap-4 border-b border-[#2a2720] pb-4">
                    <div>
                      <p className="font-mono text-[10px] uppercase tracking-widest text-[#9a7938]">
                        {selectedTrack.editorial_status.replaceAll("_", " ")} · Rights: {selectedTrack.rights_status}
                      </p>
                      <h3 className="mt-1 font-serif text-2xl">{selectedTrack.title}</h3>
                    </div>
                    {selectedTrack.source_import_id && (
                      <button
                        type="button"
                        onClick={() => setPreviewUrl(`/api/admin/imports/${selectedTrack.source_import_id}/stream`)}
                        className="border border-[#3a352c] px-3 py-1.5 text-[11px] uppercase tracking-wider hover:border-[#9a7938]"
                      >
                        Preview Audio
                      </button>
                    )}
                  </div>

                  {(() => {
                    const savedTrack = tracks.find((t) => t.id === selectedTrack.id) || selectedTrack
                    const hasArtist = (savedTrack.artist_credits?.length || 0) > 0
                    const hasRights = savedTrack.rights_status === "cleared" || savedTrack.rights_status === "documented_only"
                    const isPublished = savedTrack.editorial_status === "published"
                    return (
                      <div className={`border p-4 text-xs ${isPublished ? "border-emerald-500/40 bg-emerald-950/20" : "border-[#9a7938]/50 bg-[#1a1610]"}`}>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#e6c98b]">
                            {isPublished ? "Live on Public Site" : "Not Visible Publicly Yet — Required Steps"}
                          </p>
                          {isPublished && (
                            <Link
                              to={`/tracks/${savedTrack.slug || savedTrack.id}`}
                              className="border border-emerald-400/50 px-2.5 py-1 font-mono text-[10px] uppercase tracking-wider text-emerald-200 hover:bg-emerald-900/30"
                            >
                              View Public Page ↗
                            </Link>
                          )}
                        </div>
                        <ul className="mt-2.5 space-y-1.5 text-[#d6cebe]">
                          <li className="flex items-center justify-between gap-2">
                            <span>{hasArtist ? "✓" : "○"} 1. Link a KMA Artist Profile {hasArtist ? "(saved)" : "(required before publishing)"}</span>
                            {!hasArtist && artists.length === 0 && (
                              <button
                                type="button"
                                onClick={() => setTab("artists")}
                                className="shrink-0 border border-[#9a7938]/60 px-2 py-0.5 font-mono text-[10px] uppercase text-[#e6c98b] hover:bg-[#9a7938]/20"
                              >
                                Create Artist →
                              </button>
                            )}
                          </li>
                          <li>
                            {hasRights ? "✓" : "○"} 2. Record Rights Declaration as Cleared or Documented Only (currently: <span className="font-mono">{savedTrack.rights_status}</span>)
                          </li>
                          <li>
                            {isPublished ? "✓" : "○"} 3. Move status through Organised → Under Review → Approved → Published (currently: <span className="font-mono">{savedTrack.editorial_status.replaceAll("_", " ")}</span>)
                          </li>
                        </ul>
                      </div>
                    )
                  })()}

                  {selectedTrack.provider_snapshot && (
                    <div className="border border-[#2a2720] bg-[#0d0c09] p-3 text-xs text-[#8c8577]">
                      <p className="font-mono text-[10px] uppercase text-[#9a7938]">Preserved Audius Snapshot (read-only)</p>
                      <p className="mt-1">Original title: {selectedTrack.provider_snapshot.original_title} · External ID: {selectedTrack.provider_snapshot.external_track_id}</p>
                      <p className="mt-1">Audius plays: {selectedTrack.provider_snapshot.audius_play_count} · KMA plays: {selectedTrack.kma_play_count}</p>
                    </div>
                  )}

                  <form onSubmit={handleSaveTrackDetails} className="space-y-3 text-xs">
                    <label className="block">
                      <span className="uppercase tracking-wider text-[#8c8577]">KMA Title</span>
                      <input value={selectedTrack.title} onChange={(e) => setSelectedTrack({ ...selectedTrack, title: e.target.value })} className="mt-1 w-full border border-[#3a352c] bg-[#0a0a08] px-3 py-2 text-sm text-[#faf8f3]" />
                    </label>
                    <div className="grid grid-cols-2 gap-3">
                      <label className="block">
                        <span className="uppercase tracking-wider text-[#8c8577]">Genre</span>
                        <input value={selectedTrack.genre || ""} onChange={(e) => setSelectedTrack({ ...selectedTrack, genre: e.target.value })} className="mt-1 w-full border border-[#3a352c] bg-[#0a0a08] px-3 py-2 text-sm text-[#faf8f3]" />
                      </label>
                      <label className="block">
                        <span className="uppercase tracking-wider text-[#8c8577]">Release Year</span>
                        <input type="number" value={selectedTrack.release_year || ""} onChange={(e) => setSelectedTrack({ ...selectedTrack, release_year: e.target.value })} className="mt-1 w-full border border-[#3a352c] bg-[#0a0a08] px-3 py-2 text-sm text-[#faf8f3]" />
                      </label>
                    </div>
                    <label className="block">
                      <span className="uppercase tracking-wider text-[#8c8577]">Primary KMA Artist Profile</span>
                      <select
                        value={selectedTrack.artist_credits?.[0]?.artist_profile_id || ""}
                        onChange={(e) =>
                          setSelectedTrack({
                            ...selectedTrack,
                            artist_credits: e.target.value
                              ? [{ artist_profile_id: e.target.value, role: "primary", credit_notes: "", position: 0 }]
                              : [],
                          })
                        }
                        className="mt-1 w-full border border-[#3a352c] bg-[#0a0a08] px-3 py-2 text-sm text-[#faf8f3]"
                      >
                        <option value="">— Select artist profile —</option>
                        {artists.map((a) => (
                          <option key={a.id} value={a.id}>{a.display_name} ({a.life_status})</option>
                        ))}
                      </select>
                    </label>
                    <label className="block">
                      <span className="uppercase tracking-wider text-[#8c8577]">Release</span>
                      <select
                        value={selectedTrack.release_id || ""}
                        onChange={(e) => setSelectedTrack({ ...selectedTrack, release_id: e.target.value })}
                        className="mt-1 w-full border border-[#3a352c] bg-[#0a0a08] px-3 py-2 text-sm text-[#faf8f3]"
                      >
                        <option value="">— Standalone / unassigned —</option>
                        {releases.map((r) => (
                          <option key={r.id} value={r.id}>{r.title} ({r.release_type})</option>
                        ))}
                      </select>
                    </label>
                    <label className="block">
                      <span className="uppercase tracking-wider text-[#8c8577]">Story Behind the Song / Archival Context</span>
                      <textarea rows={3} value={selectedTrack.story_context || ""} onChange={(e) => setSelectedTrack({ ...selectedTrack, story_context: e.target.value })} className="mt-1 w-full border border-[#3a352c] bg-[#0a0a08] px-3 py-2 text-sm text-[#faf8f3]" />
                    </label>
                    <button className="bg-[#faf8f3] px-4 py-2 text-[11px] font-semibold uppercase tracking-wider text-[#0a0a08]">
                      Save KMA Metadata
                    </button>
                  </form>

                  <form onSubmit={handleRecordRights} className="space-y-3 border-t border-[#2a2720] pt-5 text-xs">
                    <p className="uppercase tracking-[0.2em] text-[#9a7938]">Rights & Permission Record (Required for Streaming)</p>
                    <input
                      placeholder="Rights holder / Estate / Label"
                      value={rightsDraft.rights_holder}
                      onChange={(e) => setRightsDraft({ ...rightsDraft, rights_holder: e.target.value })}
                      className="w-full border border-[#3a352c] bg-[#0a0a08] px-3 py-2 text-sm text-[#faf8f3]"
                    />
                    <select
                      value={rightsDraft.permission_scope}
                      onChange={(e) => setRightsDraft({ ...rightsDraft, permission_scope: e.target.value })}
                      className="w-full border border-[#3a352c] bg-[#0a0a08] px-3 py-2 text-sm text-[#faf8f3]"
                    >
                      <option value="streaming_only">Cleared — Streaming & Catalogue</option>
                      <option value="archive_display">Cleared — Streaming & Archive Display</option>
                      <option value="documented_only">Documented Only (No Public Audio Stream)</option>
                      <option value="restricted">Restricted / Withheld</option>
                    </select>
                    <textarea
                      required
                      rows={2}
                      placeholder="Document permission basis, license notes, or rights status"
                      value={rightsDraft.ownership_summary}
                      onChange={(e) => setRightsDraft({ ...rightsDraft, ownership_summary: e.target.value })}
                      className="w-full border border-[#3a352c] bg-[#0a0a08] px-3 py-2 text-sm text-[#faf8f3]"
                    />
                    <button className="border border-[#9a7938] px-4 py-2 text-[11px] uppercase tracking-wider text-[#e6c98b] hover:bg-[#9a7938]/15">
                      Record Rights Declaration
                    </button>
                  </form>

                  <div className="border-t border-[#2a2720] pt-5">
                    <p className="text-[11px] uppercase tracking-[0.2em] text-[#9a7938]">Publication Workflow Transition</p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      {(NEXT_STATUS_OPTIONS[selectedTrack.editorial_status] || []).map((next) => (
                        <button
                          key={next}
                          type="button"
                          onClick={() => handleTransitionStatus(selectedTrack.id, next)}
                          className={`px-3 py-1.5 text-[11px] uppercase tracking-wider ${
                            next === "published"
                              ? "bg-[#9a7938] font-semibold text-[#0a0a08]"
                              : next === "restricted"
                              ? "border border-red-500/40 text-red-300"
                              : "border border-[#3a352c] text-[#d6cebe] hover:border-[#9a7938]"
                          }`}
                        >
                          Move to {next.replaceAll("_", " ")}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ARTISTS & LEGACY */}
        {tab === "artists" && (
          <div className="grid gap-6 lg:grid-cols-[0.95fr_1.05fr]">
            <form onSubmit={handleSaveArtist} className="space-y-3 border border-[#2a2720] bg-[#12110e] p-6 text-xs">
              <p className="uppercase tracking-[0.2em] text-[#9a7938]">
                {editingArtistId ? "Edit Artist Record" : "Create Artist / Legacy Record"}
              </p>
              <input required placeholder="Display name" value={newArtist.display_name} onChange={(e) => setNewArtist({ ...newArtist, display_name: e.target.value })} className="w-full border border-[#3a352c] bg-[#0a0a08] px-3 py-2 text-sm text-[#faf8f3]" />
              <div className="grid grid-cols-3 gap-2">
                <select value={newArtist.life_status} onChange={(e) => setNewArtist({ ...newArtist, life_status: e.target.value })} className="border border-[#3a352c] bg-[#0a0a08] px-2 py-2 text-sm">
                  <option value="living">Living</option>
                  <option value="deceased">Deceased (Legacy)</option>
                  <option value="collective">Collective</option>
                  <option value="unknown">Unknown</option>
                </select>
                <select value={newArtist.catalogue_tier} onChange={(e) => setNewArtist({ ...newArtist, catalogue_tier: e.target.value })} className="border border-[#3a352c] bg-[#0a0a08] px-2 py-2 text-sm">
                  <option value="heritage">Heritage</option>
                  <option value="established">Established</option>
                  <option value="emerging">Emerging</option>
                </select>
                <select value={newArtist.verification_status} onChange={(e) => setNewArtist({ ...newArtist, verification_status: e.target.value })} className="border border-[#3a352c] bg-[#0a0a08] px-2 py-2 text-sm">
                  <option value="verified">Verified</option>
                  <option value="attributed">Attributed</option>
                  <option value="uncertain">Uncertain</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input placeholder="Country" value={newArtist.country} onChange={(e) => setNewArtist({ ...newArtist, country: e.target.value })} className="border border-[#3a352c] bg-[#0a0a08] px-3 py-2 text-sm" />
                <input placeholder="Region / City" value={newArtist.place_of_origin} onChange={(e) => setNewArtist({ ...newArtist, place_of_origin: e.target.value })} className="border border-[#3a352c] bg-[#0a0a08] px-3 py-2 text-sm" />
              </div>
              <input placeholder="Active years (e.g. 1968–1994)" value={newArtist.active_years} onChange={(e) => setNewArtist({ ...newArtist, active_years: e.target.value })} className="w-full border border-[#3a352c] bg-[#0a0a08] px-3 py-2 text-sm" />
              <textarea rows={3} placeholder="Biography" value={newArtist.biography} onChange={(e) => setNewArtist({ ...newArtist, biography: e.target.value })} className="w-full border border-[#3a352c] bg-[#0a0a08] px-3 py-2 text-sm" />
              <textarea rows={2} placeholder="Musical contributions & historical significance" value={newArtist.musical_contributions} onChange={(e) => setNewArtist({ ...newArtist, musical_contributions: e.target.value })} className="w-full border border-[#3a352c] bg-[#0a0a08] px-3 py-2 text-sm" />
              <input placeholder="Portrait URL (verified source)" value={newArtist.portrait_url} onChange={(e) => setNewArtist({ ...newArtist, portrait_url: e.target.value })} className="w-full border border-[#3a352c] bg-[#0a0a08] px-3 py-2 text-sm" />
              <input placeholder="Portrait credit / photographer" value={newArtist.portrait_credit} onChange={(e) => setNewArtist({ ...newArtist, portrait_credit: e.target.value })} className="w-full border border-[#3a352c] bg-[#0a0a08] px-3 py-2 text-sm" />
              <label className="flex items-center gap-2 text-xs text-[#d6cebe]">
                <input type="checkbox" checked={newArtist.publish} onChange={(e) => setNewArtist({ ...newArtist, publish: e.target.checked })} />
                Publish artist profile immediately
              </label>
              <div className="flex gap-2">
                <button className="bg-[#9a7938] px-5 py-2 text-xs font-semibold uppercase tracking-wider text-[#0a0a08]">
                  {editingArtistId ? "Save Changes" : "Create Artist Record"}
                </button>
                {editingArtistId && (
                  <button type="button" onClick={() => setEditingArtistId(null)} className="border border-[#3a352c] px-4 py-2 text-xs uppercase">Cancel</button>
                )}
              </div>
            </form>

            <div className="space-y-4">
              {artists.length === 0 ? (
                <div className="border border-[#2a2720] bg-[#12110e] p-6 text-sm text-[#8c8577]">
                  No artist records created yet. Document East African artists individually using the form.
                </div>
              ) : (
                artists.map((a) => (
                  <div key={a.id} className="border border-[#2a2720] bg-[#12110e] p-5">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="font-mono text-[10px] uppercase tracking-widest text-[#9a7938]">
                          {a.catalogue_tier} · {a.life_status} · {a.verification_status}
                        </p>
                        <h3 className="mt-1 font-serif text-2xl">{a.display_name}</h3>
                        <p className="text-xs text-[#8c8577]">{[a.place_of_origin, a.country, a.active_years].filter(Boolean).join(" · ")}</p>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <button type="button" onClick={() => { setEditingArtistId(a.id); setNewArtist({ ...newArtist, ...a, portrait_url: a.portrait_url || "", publish: Boolean(a.published_at) }) }} className="border border-[#3a352c] px-2.5 py-1 text-[10px] uppercase">Edit</button>
                        <button type="button" onClick={() => handleToggleArtistPublish(a)} className={`px-2.5 py-1 text-[10px] uppercase ${a.published_at ? "border border-stone-500 text-stone-300" : "bg-[#9a7938] text-[#0a0a08]"}`}>
                          {a.published_at ? "Unpublish" : "Publish"}
                        </button>
                        {a.published_at && (
                          <Link to={`/artists/${a.slug}`} className="border border-[#3a352c] px-2.5 py-1 text-[10px] uppercase text-[#e6c98b]">View ↗</Link>
                        )}
                      </div>
                    </div>
                    <details className="mt-4 border-t border-[#222019] pt-3 text-xs">
                      <summary className="cursor-pointer uppercase tracking-wider text-[#9a7938]">
                        Timeline ({a.timeline?.length || 0}) & Archival Photos ({a.archival_media?.length || 0})
                      </summary>
                      <div className="mt-3 grid gap-3 sm:grid-cols-2">
                        <div className="space-y-2">
                          <input placeholder="Year" value={timelineDraft.year} onChange={(e) => setTimelineDraft({ ...timelineDraft, year: e.target.value })} className="w-full border border-[#3a352c] bg-[#0a0a08] px-2 py-1.5" />
                          <input placeholder="Milestone title" value={timelineDraft.title} onChange={(e) => setTimelineDraft({ ...timelineDraft, title: e.target.value })} className="w-full border border-[#3a352c] bg-[#0a0a08] px-2 py-1.5" />
                          <input placeholder="Source citation" value={timelineDraft.source_citation} onChange={(e) => setTimelineDraft({ ...timelineDraft, source_citation: e.target.value })} className="w-full border border-[#3a352c] bg-[#0a0a08] px-2 py-1.5" />
                          <button type="button" onClick={() => handleAddTimeline(a)} className="border border-[#9a7938] px-3 py-1 text-[10px] uppercase text-[#e6c98b]">Add Milestone</button>
                        </div>
                        <div className="space-y-2">
                          <input placeholder="Image URL" value={mediaDraft.url} onChange={(e) => setMediaDraft({ ...mediaDraft, url: e.target.value })} className="w-full border border-[#3a352c] bg-[#0a0a08] px-2 py-1.5" />
                          <input placeholder="Caption" value={mediaDraft.caption} onChange={(e) => setMediaDraft({ ...mediaDraft, caption: e.target.value })} className="w-full border border-[#3a352c] bg-[#0a0a08] px-2 py-1.5" />
                          <input placeholder="Credit / Photographer" value={mediaDraft.credit} onChange={(e) => setMediaDraft({ ...mediaDraft, credit: e.target.value })} className="w-full border border-[#3a352c] bg-[#0a0a08] px-2 py-1.5" />
                          <button type="button" onClick={() => handleAddMedia(a)} className="border border-[#9a7938] px-3 py-1 text-[10px] uppercase text-[#e6c98b]">Add Archival Image</button>
                        </div>
                      </div>
                    </details>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* RELEASES & PLAYLISTS */}
        {tab === "releases" && (
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="space-y-4 border border-[#2a2720] bg-[#12110e] p-6">
              <h2 className="font-serif text-2xl">Releases ({releases.length})</h2>
              <form onSubmit={handleCreateRelease} className="space-y-3 text-xs">
                <input required placeholder="Release title" value={newRelease.title} onChange={(e) => setNewRelease({ ...newRelease, title: e.target.value })} className="w-full border border-[#3a352c] bg-[#0a0a08] px-3 py-2 text-sm" />
                <div className="grid grid-cols-2 gap-2">
                  <select value={newRelease.release_type} onChange={(e) => setNewRelease({ ...newRelease, release_type: e.target.value })} className="border border-[#3a352c] bg-[#0a0a08] px-2 py-2 text-sm">
                    <option value="single">Single</option>
                    <option value="ep">EP</option>
                    <option value="album">Album</option>
                    <option value="archival_reissue">Archival Reissue</option>
                    <option value="compilation">Compilation</option>
                  </select>
                  <input type="number" placeholder="Year" value={newRelease.release_year} onChange={(e) => setNewRelease({ ...newRelease, release_year: e.target.value })} className="border border-[#3a352c] bg-[#0a0a08] px-3 py-2 text-sm" />
                </div>
                <select value={newRelease.primary_artist_id} onChange={(e) => setNewRelease({ ...newRelease, primary_artist_id: e.target.value })} className="w-full border border-[#3a352c] bg-[#0a0a08] px-3 py-2 text-sm">
                  <option value="">— Primary Artist —</option>
                  {artists.map((a) => <option key={a.id} value={a.id}>{a.display_name}</option>)}
                </select>
                <textarea rows={2} placeholder="Liner notes / historical context" value={newRelease.liner_notes} onChange={(e) => setNewRelease({ ...newRelease, liner_notes: e.target.value })} className="w-full border border-[#3a352c] bg-[#0a0a08] px-3 py-2 text-sm" />
                <label className="flex items-center gap-2"><input type="checkbox" checked={newRelease.publish} onChange={(e) => setNewRelease({ ...newRelease, publish: e.target.checked })} /> Publish release</label>
                <button className="bg-[#9a7938] px-4 py-2 text-xs font-semibold uppercase text-[#0a0a08]">Create Release</button>
              </form>
              <div className="divide-y divide-[#222019] text-sm">
                {releases.map((r) => (
                  <div key={r.id} className="flex items-center justify-between py-2.5">
                    <span>{r.title} <span className="text-xs text-[#8c8577]">({r.release_type} · {r.release_year || "—"})</span></span>
                    <button type="button" onClick={async () => { await apiJson(`/api/admin/releases/${r.id}`, { method: "PATCH", body: JSON.stringify({ publish: r.editorial_status !== "published" }) }); await loadAll() }} className="text-[10px] uppercase text-[#e6c98b]">
                      {r.editorial_status === "published" ? "Unpublish" : "Publish"}
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-4 border border-[#2a2720] bg-[#12110e] p-6">
              <h2 className="font-serif text-2xl">Curated Playlists ({playlists.length})</h2>
              <form onSubmit={handleCreatePlaylist} className="space-y-3 text-xs">
                <input required placeholder="Playlist title" value={newPlaylist.title} onChange={(e) => setNewPlaylist({ ...newPlaylist, title: e.target.value })} className="w-full border border-[#3a352c] bg-[#0a0a08] px-3 py-2 text-sm" />
                <textarea rows={2} placeholder="Curatorial note" value={newPlaylist.description} onChange={(e) => setNewPlaylist({ ...newPlaylist, description: e.target.value })} className="w-full border border-[#3a352c] bg-[#0a0a08] px-3 py-2 text-sm" />
                <label className="flex items-center gap-2"><input type="checkbox" checked={newPlaylist.publish} onChange={(e) => setNewPlaylist({ ...newPlaylist, publish: e.target.checked })} /> Publish playlist</label>
                <button className="bg-[#9a7938] px-4 py-2 text-xs font-semibold uppercase text-[#0a0a08]">Create Playlist</button>
              </form>
              <div className="divide-y divide-[#222019] text-sm">
                {playlists.map((p) => (
                  <div key={p.id} className="flex items-center justify-between py-2.5">
                    <span>{p.title} <span className="text-xs text-[#8c8577]">({p.track_ids.length} tracks)</span></span>
                    <button type="button" onClick={async () => { await apiJson(`/api/admin/playlists/${p.id}`, { method: "PATCH", body: JSON.stringify({ publish: !p.published_at }) }); await loadAll() }} className="text-[10px] uppercase text-[#e6c98b]">
                      {p.published_at ? "Unpublish" : "Publish"}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* STORIES */}
        {tab === "stories" && (
          <div className="grid gap-6 lg:grid-cols-2">
            <form onSubmit={handleCreateStory} className="space-y-3 border border-[#2a2720] bg-[#12110e] p-6 text-xs">
              <h2 className="font-serif text-2xl">Document a Story</h2>
              <input required placeholder="Story title" value={newStory.title} onChange={(e) => setNewStory({ ...newStory, title: e.target.value })} className="w-full border border-[#3a352c] bg-[#0a0a08] px-3 py-2 text-sm" />
              <input placeholder="Subtitle" value={newStory.subtitle} onChange={(e) => setNewStory({ ...newStory, subtitle: e.target.value })} className="w-full border border-[#3a352c] bg-[#0a0a08] px-3 py-2 text-sm" />
              <div className="grid grid-cols-2 gap-2">
                <select value={newStory.story_type} onChange={(e) => setNewStory({ ...newStory, story_type: e.target.value })} className="border border-[#3a352c] bg-[#0a0a08] px-2 py-2 text-sm">
                  <option value="essay">Essay</option>
                  <option value="interview">Interview</option>
                  <option value="song_history">Song History</option>
                  <option value="legacy_profile">Legacy Profile</option>
                  <option value="movement">Musical Movement</option>
                  <option value="oral_memory">Oral Memory</option>
                </select>
                <select value={newStory.verification_status} onChange={(e) => setNewStory({ ...newStory, verification_status: e.target.value })} className="border border-[#3a352c] bg-[#0a0a08] px-2 py-2 text-sm">
                  <option value="verified">Verified</option>
                  <option value="attributed">Attributed</option>
                  <option value="uncertain">Uncertain</option>
                </select>
              </div>
              <input placeholder="Author / Researcher" value={newStory.author_name} onChange={(e) => setNewStory({ ...newStory, author_name: e.target.value })} className="w-full border border-[#3a352c] bg-[#0a0a08] px-3 py-2 text-sm" />
              <textarea required rows={6} placeholder="Write the story, documented memory, or historical context…" value={newStory.body} onChange={(e) => setNewStory({ ...newStory, body: e.target.value })} className="w-full border border-[#3a352c] bg-[#0a0a08] px-3 py-2 text-sm" />
              <label className="flex items-center gap-2"><input type="checkbox" checked={newStory.publish} onChange={(e) => setNewStory({ ...newStory, publish: e.target.checked })} /> Publish story</label>
              <button className="bg-[#9a7938] px-5 py-2 text-xs font-semibold uppercase text-[#0a0a08]">Save Story</button>
            </form>
            <div className="space-y-3 border border-[#2a2720] bg-[#12110e] p-6">
              <h2 className="font-serif text-2xl">Editorial Stories ({stories.length})</h2>
              {stories.length === 0 ? <p className="text-sm text-[#8c8577]">No stories documented yet.</p> : stories.map((s) => (
                <div key={s.id} className="flex items-center justify-between border-b border-[#222019] py-3">
                  <div>
                    <p className="font-serif text-lg">{s.title}</p>
                    <p className="text-[11px] uppercase tracking-wider text-[#8c8577]">{s.story_type.replaceAll("_", " ")} · {s.verification_status}</p>
                  </div>
                  <button type="button" onClick={async () => { await apiJson(`/api/admin/stories/${s.id}`, { method: "PATCH", body: JSON.stringify({ publish: !s.published_at }) }); await loadAll() }} className="text-[10px] uppercase text-[#e6c98b]">
                    {s.published_at ? "Unpublish" : "Publish"}
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* REVIEWS & CLAIMS */}
        {tab === "reviews" && (
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="border border-[#2a2720] bg-[#12110e] p-6">
              <h2 className="font-serif text-2xl">Living Artist Applications ({applications.length})</h2>
              <p className="mt-1 text-xs text-[#8c8577]">Approving creates a draft artist record — never music upload privileges.</p>
              <div className="mt-4 divide-y divide-[#222019] text-sm">
                {applications.length === 0 ? <p className="text-[#8c8577]">No applications yet.</p> : applications.map((a) => (
                  <div key={a.id} className="space-y-2 py-4">
                    <div className="flex justify-between gap-2">
                      <p className="font-serif text-lg">{a.artist_name}</p>
                      <span className="font-mono text-[10px] uppercase text-[#9a7938]">{a.status}</span>
                    </div>
                    <p className="text-xs text-[#8c8577]">{a.contact_name} · {a.email} · {a.country}</p>
                    <div className="flex gap-2">
                      <button type="button" onClick={() => handleReviewAction(`/api/admin/applications/${a.id}/review`, "approved", a.artist_name)} className="bg-[#9a7938] px-3 py-1 text-[10px] uppercase text-[#0a0a08]">Approve Draft</button>
                      <button type="button" onClick={() => handleReviewAction(`/api/admin/applications/${a.id}/review`, "rejected", a.artist_name)} className="border border-[#3a352c] px-3 py-1 text-[10px] uppercase">Reject</button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="border border-[#2a2720] bg-[#12110e] p-6">
              <h2 className="font-serif text-2xl">Legacy Claims ({claims.length})</h2>
              <div className="mt-4 divide-y divide-[#222019] text-sm">
                {claims.length === 0 ? <p className="text-[#8c8577]">No legacy claims yet.</p> : claims.map((c) => (
                  <div key={c.id} className="space-y-2 py-4">
                    <div className="flex justify-between gap-2">
                      <p className="font-serif text-lg">{c.artist_slug}</p>
                      <span className="font-mono text-[10px] uppercase text-[#9a7938]">{c.status}</span>
                    </div>
                    <p className="text-xs text-[#8c8577]">{c.claimant_name} ({c.relationship}) · {c.email}</p>
                    <div className="flex flex-wrap gap-2">
                      <button type="button" onClick={() => handleReviewAction(`/api/admin/legacy-claims/${c.id}/review`, "under_verification", c.artist_slug)} className="border border-[#3a352c] px-2.5 py-1 text-[10px] uppercase">Verify</button>
                      <button type="button" onClick={() => handleReviewAction(`/api/admin/legacy-claims/${c.id}/review`, "approved", c.artist_slug)} className="bg-[#9a7938] px-2.5 py-1 text-[10px] uppercase text-[#0a0a08]">Approve</button>
                      <button type="button" onClick={() => handleReviewAction(`/api/admin/legacy-claims/${c.id}/review`, "disputed", c.artist_slug)} className="border border-red-500/40 px-2.5 py-1 text-[10px] uppercase text-red-300">Dispute</button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="border border-[#2a2720] bg-[#12110e] p-6">
              <h2 className="font-serif text-2xl">Profile Edit Requests ({edits.length})</h2>
              <div className="mt-4 divide-y divide-[#222019] text-sm">
                {edits.length === 0 ? <p className="text-[#8c8577]">No profile edits queued.</p> : edits.map((e) => (
                  <div key={e.id} className="space-y-2 py-3">
                    <p className="font-mono text-xs text-[#e6c98b]">{e.artist_slug} · {e.status}</p>
                    <div className="flex gap-2">
                      <button type="button" onClick={() => handleReviewAction(`/api/admin/profile-edits/${e.id}/review`, "approved", e.artist_slug)} className="bg-[#9a7938] px-3 py-1 text-[10px] uppercase text-[#0a0a08]">Approve</button>
                      <button type="button" onClick={() => handleReviewAction(`/api/admin/profile-edits/${e.id}/review`, "rejected", e.artist_slug)} className="border border-[#3a352c] px-3 py-1 text-[10px] uppercase">Reject</button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="border border-[#2a2720] bg-[#12110e] p-6">
              <h2 className="font-serif text-2xl">Legacy Corrections & Contributions ({contributions.length})</h2>
              <div className="mt-4 divide-y divide-[#222019] text-sm">
                {contributions.length === 0 ? <p className="text-[#8c8577]">No contributions submitted yet.</p> : contributions.map((c) => (
                  <div key={c.id} className="space-y-2 py-3">
                    <p className="text-xs text-[#9a7938] uppercase">{c.artist_slug} · {c.contribution_type} · {c.status}</p>
                    <p className="text-xs text-[#d6cebe]">{c.content}</p>
                    <div className="flex gap-2">
                      <button type="button" onClick={() => handleReviewAction(`/api/admin/contributions/${c.id}/review`, "accepted", c.artist_slug)} className="bg-[#9a7938] px-3 py-1 text-[10px] uppercase text-[#0a0a08]">Accept</button>
                      <button type="button" onClick={() => handleReviewAction(`/api/admin/contributions/${c.id}/review`, "declined", c.artist_slug)} className="border border-[#3a352c] px-3 py-1 text-[10px] uppercase">Decline</button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* SEPARATED ANALYTICS */}
        {tab === "analytics" && analytics && (
          <div className="border border-[#2a2720] bg-[#12110e] p-6">
            <h2 className="font-serif text-2xl">KMA vs. Audius Analytics</h2>
            <p className="mt-2 text-xs text-[#8c8577]">{analytics.note}</p>
            <div className="mt-5 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#2a2720] text-[10px] uppercase tracking-wider text-[#9a7938]">
                  <tr>
                    <th className="py-2 pr-4">Track</th>
                    <th className="py-2 pr-4">Status</th>
                    <th className="py-2 pr-4">KMA Plays</th>
                    <th className="py-2 pr-4">KMA 30s / Complete</th>
                    <th className="py-2 pr-4">KMA Likes</th>
                    <th className="py-2 pr-4">Audius Plays (External)</th>
                    <th className="py-2">Audius Favs</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#222019] font-mono">
                  {analytics.tracks.length === 0 ? (
                    <tr><td colSpan={7} className="py-6 text-center font-sans text-[#8c8577]">No tracks in the catalogue yet.</td></tr>
                  ) : (
                    analytics.tracks.map((t) => (
                      <tr key={t.id}>
                        <td className="py-3 pr-4 font-serif text-sm text-[#faf8f3]">{t.title}</td>
                        <td className="py-3 pr-4 text-[#8c8577]">{t.editorial_status}</td>
                        <td className="py-3 pr-4 text-[#e6c98b]">{t.kma_play_starts}</td>
                        <td className="py-3 pr-4 text-[#d6cebe]">{t.kma_play_30s} / {t.kma_play_completes}</td>
                        <td className="py-3 pr-4 text-[#d6cebe]">{t.kma_likes}</td>
                        <td className="py-3 pr-4 text-[#8c8577]">{t.audius_play_count !== null ? t.audius_play_count.toLocaleString() : "—"}</td>
                        <td className="py-3 text-[#8c8577]">{t.audius_favorite_count !== null ? t.audius_favorite_count.toLocaleString() : "—"}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* AUDIT LOG */}
        {tab === "audit" && isAdmin && (
          <div className="border border-[#2a2720] bg-[#12110e] p-6">
            <h2 className="font-serif text-2xl">Editorial Audit Log ({audit.length})</h2>
            <div className="mt-4 divide-y divide-[#222019] text-xs">
              {audit.length === 0 ? <p className="text-[#8c8577]">No audit entries recorded yet.</p> : audit.map((entry) => (
                <div key={entry.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                  <div>
                    <span className="font-mono text-[#e6c98b]">{entry.action}</span>
                    <span className="ml-2 text-[#8c8577]">{entry.entity_type} · {entry.entity_id}</span>
                  </div>
                  <span className="text-[#706a5e]">{entry.actor_email || "system"} · {new Date(entry.created_at).toLocaleString()}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </main>
    </div>
  )
}

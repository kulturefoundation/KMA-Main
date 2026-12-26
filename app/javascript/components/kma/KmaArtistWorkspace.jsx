import React from "react"
import { Link } from "react-router-dom"
import { get, post } from "@rails/request.js"
import useAuthStore, { authHeaders } from "@/stores/authStore"

const statusLabel = (value) => (value || "unknown").replaceAll("_", " ")

export default function KmaArtistWorkspace() {
  const { currentUser, loading: authLoading } = useAuthStore()
  const [data, setData] = React.useState(null)
  const [loading, setLoading] = React.useState(true)
  const [error, setError] = React.useState("")
  const [editMessages, setEditMessages] = React.useState({})

  React.useEffect(() => {
    if (authLoading || !currentUser) {
      setLoading(false)
      return
    }
    let cancelled = false
    const load = async () => {
      try {
        const response = await get("/artist-workspace.json", {
          responseKind: "json",
          headers: authHeaders(),
        })
        const result = await response.json
        if (!response.ok) throw new Error(result.error || "Your artist workspace could not be loaded.")
        if (!cancelled) setData(result)
      } catch (err) {
        if (!cancelled) setError(err.message || "Your artist workspace could not be loaded.")
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    load()
    return () => { cancelled = true }
  }, [authLoading, currentUser])

  const submitProfileEdit = async (event, profile) => {
    event.preventDefault()
    const form = event.currentTarget
    const values = Object.fromEntries(new FormData(form).entries())
    setEditMessages((current) => ({ ...current, [profile.id]: "Submitting changes…" }))
    try {
      const response = await post(`/artist-profiles/${encodeURIComponent(profile.slug)}/edits`, {
        responseKind: "json",
        headers: authHeaders(),
        body: JSON.stringify({ artist_profile_edit: values })
      })
      const result = await response.json
      if (!response.ok) throw new Error(result.error || "Your changes could not be submitted.")
      setEditMessages((current) => ({ ...current, [profile.id]: result.message || "Changes submitted for review." }))
      form.reset()
    } catch (err) {
      setEditMessages((current) => ({ ...current, [profile.id]: err.message || "Your changes could not be submitted." }))
    }
  }

  return (
    <main className="min-h-screen bg-[var(--kma-canvas)] text-[var(--kma-ink)]">
      <div className="mx-auto max-w-6xl px-5 py-12 sm:px-8 lg:py-16">
        <p className="text-xs uppercase tracking-[0.22em] text-[var(--kma-brass)]">Kulture Media Africa</p>
        <h1 className="mt-4 font-serif text-5xl">Artist workspace</h1>
        <p className="mt-4 max-w-2xl text-sm leading-7 text-[var(--kma-ink-secondary)]">Your applications, verified artist identities and catalogue permissions in one place. Editorial approval and recording rights remain separate decisions.</p>

        {authLoading || loading ? <p className="mt-12 text-sm text-[var(--kma-ink-muted)]">Loading your workspace…</p> : null}
        {!authLoading && !currentUser && (
          <section className="mt-12 border-t border-[var(--kma-line)] py-8">
            <h2 className="font-serif text-2xl">Sign in to continue</h2>
            <p className="mt-3 text-sm text-[var(--kma-ink-secondary)]">Your artist workspace is linked to your KMA account.</p>
            <Link to="/users/sign_in" className="mt-6 inline-block bg-[var(--kma-brass)] px-6 py-3 text-xs uppercase tracking-wider text-[var(--kma-brass-ink)]">Sign in</Link>
          </section>
        )}
        {error && <p role="alert" className="mt-8 border border-red-300 p-4 text-sm text-red-800">{error}</p>}

        {data && (
          <>
            <section className="mt-12">
              <div className="flex items-end justify-between border-b border-[var(--kma-line)] pb-4">
                <div>
                  <p className="text-xs uppercase tracking-[0.2em] text-[var(--kma-brass)]">Artist identity</p>
                  <h2 className="mt-2 font-serif text-3xl">Managed profiles</h2>
                </div>
                <span className="text-xs text-[var(--kma-ink-muted)]">{data.profiles.length} profiles</span>
              </div>
              {data.profiles.length === 0 ? (
                <div className="py-8">
                  <p className="text-sm text-[var(--kma-ink-secondary)]">No artist profiles are linked to this account yet.</p>
                  <Link to="/artists/apply" className="mt-4 inline-block text-sm text-[var(--kma-brass)]">Apply to join the catalogue ↗</Link>
                </div>
              ) : (
                <div className="divide-y divide-[var(--kma-line)]">
                  {data.profiles.map((profile) => (
                    <article key={profile.id} className="py-8">
                      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                        <div>
                          <p className="text-xs uppercase tracking-[0.16em] text-[var(--kma-brass)]">{statusLabel(profile.catalogue_tier)} · {statusLabel(profile.life_status)}</p>
                          <h3 className="mt-2 font-serif text-3xl">{profile.display_name}</h3>
                          <p className="mt-2 text-xs text-[var(--kma-ink-muted)]">Access: {statusLabel(profile.permission_level)} · {profile.verified ? "Verified authority" : "Profile access only"}</p>
                        </div>
                        <Link to={profile.public_url} className="text-sm text-[var(--kma-brass)]">View public record ↗</Link>
                      </div>
                      <p className="mt-5 max-w-2xl border-l border-[var(--kma-brass)] pl-4 text-sm leading-6 text-[var(--kma-ink-muted)]">
                        KMA controls all audio ingestion, rights verification, and publication. Approved profiles can propose biographical and historical updates below for editorial review.
                      </p>
                      <details className="mt-7 border-y border-[var(--kma-line)] py-5">
                        <summary className="cursor-pointer text-xs uppercase tracking-[0.16em] text-[var(--kma-brass)]">Propose profile changes</summary>
                        <p className="mt-3 max-w-2xl text-xs leading-6 text-[var(--kma-ink-muted)]">Changes are reviewed by KMA before appearing publicly. Artist identity, publication status, catalogue tier and rights information cannot be changed here.</p>
                        <form onSubmit={(event) => submitProfileEdit(event, profile)} className="mt-4 grid gap-4">
                          <label className="text-xs uppercase tracking-wider text-[var(--kma-ink-muted)]">Display name
                            <input name="display_name" defaultValue={profile.display_name} required maxLength={160} className="mt-2 w-full border border-[var(--kma-line)] bg-transparent px-3 py-3 text-sm normal-case tracking-normal" />
                          </label>
                          <label className="text-xs uppercase tracking-wider text-[var(--kma-ink-muted)]">Biography
                            <textarea name="biography" defaultValue={profile.biography || ""} maxLength={10000} rows={5} className="mt-2 w-full border border-[var(--kma-line)] bg-transparent px-3 py-3 text-sm normal-case tracking-normal" />
                          </label>
                          <div className="grid gap-4 sm:grid-cols-2">
                            <label className="text-xs uppercase tracking-wider text-[var(--kma-ink-muted)]">Country
                              <input name="country" defaultValue={profile.country || ""} maxLength={120} className="mt-2 w-full border border-[var(--kma-line)] bg-transparent px-3 py-3 text-sm normal-case tracking-normal" />
                            </label>
                            <label className="text-xs uppercase tracking-wider text-[var(--kma-ink-muted)]">Region
                              <input name="region" defaultValue={profile.region || ""} maxLength={120} className="mt-2 w-full border border-[var(--kma-line)] bg-transparent px-3 py-3 text-sm normal-case tracking-normal" />
                            </label>
                          </div>
                          <button className="justify-self-start bg-[var(--kma-brass)] px-5 py-3 text-xs uppercase tracking-wider text-[var(--kma-brass-ink)]">Submit changes for review</button>
                          {editMessages[profile.id] && <p role="status" className="text-sm text-[var(--kma-ink-muted)]">{editMessages[profile.id]}</p>}
                        </form>
                        {profile.edit_requests?.length > 0 && <div className="mt-5 border-t border-[#e3ded4] pt-4">
                          <p className="text-xs uppercase tracking-wider text-[var(--kma-ink-muted)]">Previous submissions</p>
                          {profile.edit_requests.map((request) => <p key={request.id} className="mt-2 text-xs text-[var(--kma-ink-muted)]">#{request.id} · {statusLabel(request.status)}{request.review_notes ? ` · ${request.review_notes}` : ""}</p>)}
                        </div>}
                      </details>
                      <div className="mt-6">
                        <p className="text-xs uppercase tracking-[0.16em] text-[var(--kma-ink-muted)]">Recordings visible to your access</p>
                        {profile.tracks.length === 0 ? <p className="mt-3 text-sm text-[var(--kma-ink-muted)]">No recordings are attached to this profile.</p> : (
                          <div className="mt-3 divide-y divide-[#e3ded4]">
                            {profile.tracks.map((track) => (
                              <div key={track.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                                <div>
                                  <p className="text-sm">{track.title}</p>
                                  <p className="mt-1 text-xs text-[var(--kma-ink-muted)]">Editorial: {statusLabel(track.editorial_status)} · Rights: {statusLabel(track.rights_status)}</p>
                                </div>
                                <span className={track.publicly_available ? "text-xs text-[#55704d]" : "text-xs text-[var(--kma-brass)]"}>{track.publicly_available ? "Public" : "Not public"}</span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>

            <section className="mt-12">
              <div className="border-b border-[var(--kma-line)] pb-4">
                <p className="text-xs uppercase tracking-[0.2em] text-[var(--kma-brass)]">Editorial process</p>
                <h2 className="mt-2 font-serif text-3xl">Your applications</h2>
              </div>
              {data.applications.length === 0 ? <p className="py-8 text-sm text-[var(--kma-ink-secondary)]">You have no artist applications on this account.</p> : (
                <div className="divide-y divide-[var(--kma-line)]">
                  {data.applications.map((application) => (
                    <article key={application.id} className="py-6">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <h3 className="font-serif text-2xl">{application.artist_name}</h3>
                        <span className="text-xs uppercase tracking-wider text-[var(--kma-brass)]">{statusLabel(application.status)}</span>
                      </div>
                      <p className="mt-2 text-xs text-[var(--kma-ink-muted)]">Submitted {application.submitted_at ? new Date(application.submitted_at).toLocaleDateString() : "—"}</p>
                      {application.profile && <Link to={`/artists/${application.profile.slug}`} className="mt-3 inline-block text-sm text-[var(--kma-brass)]">View linked artist profile ↗</Link>}
                    </article>
                  ))}
                </div>
              )}
            </section>
          </>
        )}
      </div>
    </main>
  )
}

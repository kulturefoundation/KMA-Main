import React from "react"
import { Link } from "react-router-dom"
import { get } from "@rails/request.js"
import useAuthStore from "@/stores/authStore"

const statusLabel = (value) => (value || "unknown").replaceAll("_", " ")

export default function KmaArtistWorkspace() {
  const { currentUser, loading: authLoading } = useAuthStore()
  const [data, setData] = React.useState(null)
  const [loading, setLoading] = React.useState(true)
  const [error, setError] = React.useState("")

  React.useEffect(() => {
    if (authLoading || !currentUser) {
      setLoading(false)
      return
    }
    let cancelled = false
    const load = async () => {
      try {
        const response = await get("/artist-workspace.json", { responseKind: "json" })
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

  return (
    <main className="min-h-screen bg-[#faf8f3] text-[#0a0a08]">
      <div className="mx-auto max-w-6xl px-5 py-12 sm:px-8 lg:py-16">
        <p className="text-xs uppercase tracking-[0.22em] text-[#9a7938]">Kulture Media Africa</p>
        <h1 className="mt-4 font-serif text-5xl">Artist workspace</h1>
        <p className="mt-4 max-w-2xl text-sm leading-7 text-[#625d53]">Your applications, verified artist identities and catalogue permissions in one place. Editorial approval and recording rights remain separate decisions.</p>

        {authLoading || loading ? <p className="mt-12 text-sm text-[#777064]">Loading your workspace…</p> : null}
        {!authLoading && !currentUser && (
          <section className="mt-12 border-t border-[#d9d3c6] py-8">
            <h2 className="font-serif text-2xl">Sign in to continue</h2>
            <p className="mt-3 text-sm text-[#625d53]">Your artist workspace is linked to your KMA account.</p>
            <Link to="/users/sign_in" className="mt-6 inline-block bg-[#0a0a08] px-6 py-3 text-xs uppercase tracking-wider text-[#faf8f3]">Sign in</Link>
          </section>
        )}
        {error && <p role="alert" className="mt-8 border border-red-300 p-4 text-sm text-red-800">{error}</p>}

        {data && (
          <>
            <section className="mt-12">
              <div className="flex items-end justify-between border-b border-[#d9d3c6] pb-4">
                <div>
                  <p className="text-xs uppercase tracking-[0.2em] text-[#9a7938]">Artist identity</p>
                  <h2 className="mt-2 font-serif text-3xl">Managed profiles</h2>
                </div>
                <span className="text-xs text-[#777064]">{data.profiles.length} profiles</span>
              </div>
              {data.profiles.length === 0 ? (
                <div className="py-8">
                  <p className="text-sm text-[#625d53]">No artist profiles are linked to this account yet.</p>
                  <Link to="/artists/apply" className="mt-4 inline-block text-sm text-[#9a7938]">Apply to join the catalogue ↗</Link>
                </div>
              ) : (
                <div className="divide-y divide-[#d9d3c6]">
                  {data.profiles.map((profile) => (
                    <article key={profile.id} className="py-8">
                      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                        <div>
                          <p className="text-xs uppercase tracking-[0.16em] text-[#9a7938]">{statusLabel(profile.catalogue_tier)} · {statusLabel(profile.life_status)}</p>
                          <h3 className="mt-2 font-serif text-3xl">{profile.display_name}</h3>
                          <p className="mt-2 text-xs text-[#777064]">Access: {statusLabel(profile.permission_level)} · {profile.verified ? "Verified authority" : "Profile access only"}</p>
                        </div>
                        <Link to={profile.public_url} className="text-sm text-[#9a7938]">View public record ↗</Link>
                      </div>
                      {profile.can_manage_catalogue && <Link to="/tracks/new" className="mt-5 inline-block bg-[#0a0a08] px-5 py-3 text-xs uppercase tracking-wider text-[#faf8f3]">Submit a recording for review</Link>}
                      {!profile.can_manage_catalogue && <p className="mt-5 max-w-2xl border-l border-[#c9b88f] pl-4 text-sm leading-6 text-[#6a655a]">This account can help maintain the artist profile. Uploading or managing recordings requires separate catalogue authority verified by KMA.</p>}
                      <div className="mt-6">
                        <p className="text-xs uppercase tracking-[0.16em] text-[#777064]">Recordings visible to your access</p>
                        {profile.tracks.length === 0 ? <p className="mt-3 text-sm text-[#777064]">No recordings are attached to this profile.</p> : (
                          <div className="mt-3 divide-y divide-[#e3ded4]">
                            {profile.tracks.map((track) => (
                              <div key={track.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                                <div>
                                  <p className="text-sm">{track.title}</p>
                                  <p className="mt-1 text-xs text-[#777064]">Editorial: {statusLabel(track.editorial_status)} · Rights: {statusLabel(track.rights_status)}</p>
                                </div>
                                <span className={track.publicly_available ? "text-xs text-[#55704d]" : "text-xs text-[#9a7938]"}>{track.publicly_available ? "Public" : "Not public"}</span>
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
              <div className="border-b border-[#d9d3c6] pb-4">
                <p className="text-xs uppercase tracking-[0.2em] text-[#9a7938]">Editorial process</p>
                <h2 className="mt-2 font-serif text-3xl">Your applications</h2>
              </div>
              {data.applications.length === 0 ? <p className="py-8 text-sm text-[#625d53]">You have no artist applications on this account.</p> : (
                <div className="divide-y divide-[#d9d3c6]">
                  {data.applications.map((application) => (
                    <article key={application.id} className="py-6">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <h3 className="font-serif text-2xl">{application.artist_name}</h3>
                        <span className="text-xs uppercase tracking-wider text-[#9a7938]">{statusLabel(application.status)}</span>
                      </div>
                      <p className="mt-2 text-xs text-[#777064]">Submitted {application.submitted_at ? new Date(application.submitted_at).toLocaleDateString() : "—"}</p>
                      {application.review_notes && <p className="mt-3 text-sm leading-6 text-[#625d53]">{application.review_notes}</p>}
                      {application.profile && <Link to={`/artists/${application.profile.slug}`} className="mt-3 inline-block text-sm text-[#9a7938]">View linked artist profile ↗</Link>}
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

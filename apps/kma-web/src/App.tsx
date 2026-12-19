import { useEffect, useState, type FormEvent } from "react";
import {
  audiusConfigured,
  getAudiusTrending,
  searchAudiusTracks,
  type AudiusTrack,
} from "./lib/audius";

export default function App() {
  const [tracks, setTracks] = useState<AudiusTrack[]>([]);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!audiusConfigured) return;
    setLoading(true);
    getAudiusTrending()
      .then(setTracks)
      .catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "Audius request failed."))
      .finally(() => setLoading(false));
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!query.trim()) return;
    setLoading(true);
    setError("");
    try {
      setTracks(await searchAudiusTracks(query.trim()));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Audius search failed.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="shell">
      <header className="topbar">
        <a className="wordmark" href="/" aria-label="KMA home"><span className="mark">K</span><span>KULTURE MEDIA AFRICA</span></a>
        <span className="status"><i className={audiusConfigured ? "online" : "offline"} /> AUDIO PROTOCOL {audiusConfigured ? "READY" : "NOT CONFIGURED"}</span>
      </header>

      <section className="hero">
        <p className="eyebrow">INDEPENDENT MUSIC TECHNOLOGY · EAST AFRICA</p>
        <h1>Your sound.<br /><em>Your sovereignty.</em><br />Your catalogue.</h1>
        <p className="intro">KMA is building its own controlled music institution on open audio infrastructure. Protocol access does not grant publishing approval.</p>
      </section>

      <section className="workspace">
        <div className="section-heading">
          <div><p className="eyebrow">PROTOCOL CONNECTION</p><h2>Audius discovery bridge</h2></div>
          <span className="counter">{tracks.length.toString().padStart(2, "0")} RESULTS</span>
        </div>
        {!audiusConfigured ? (
          <div className="notice"><strong>Connection not configured.</strong><p>Add <code>VITE_AUDIUS_API_KEY</code> to the web app environment. The public API key is safe in the browser; never put an API secret or bearer token here.</p></div>
        ) : (
          <>
            <form className="search" onSubmit={submit}>
              <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search the Audius network…" aria-label="Search Audius" />
              <button disabled={loading}>{loading ? "SEARCHING…" : "SEARCH"}</button>
            </form>
            {error && <p className="error">{error}</p>}
            <div className="notice subtle"><strong>Reference results only.</strong> These are Audius network results, not approved KMA catalogue releases. KMA publishing and rights approval remain separate.</div>
            <div className="tracks">
              {tracks.map((track) => (
                <article className="track" key={track.id}>
                  {track.artwork?._480x480 ? <img src={track.artwork._480x480} alt="" loading="lazy" /> : <div className="art-placeholder">KMA</div>}
                  <div className="track-info"><strong>{track.title}</strong><span>{track.user?.name ?? track.user?.handle ?? "Unknown artist"}</span><small>{track.genre ?? "Genre not listed"}</small></div>
                  {track.permalink && <a href={track.permalink} target="_blank" rel="noreferrer">SOURCE ↗</a>}
                </article>
              ))}
              {!loading && tracks.length === 0 && !error && <p className="empty">No tracks to display yet.</p>}
            </div>
          </>
        )}
      </section>
      <footer><span>KMA · CULTURE IS INFRASTRUCTURE.</span><span>PRIVATE BY DESIGN. CURATED BY KMA.</span></footer>
    </main>
  );
}

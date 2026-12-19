require "rails_helper"

RSpec.describe "KMA public catalogue intake", type: :request do
  let(:tenant) { Tenant.central }

  describe "POST /artist-applications" do
    it "accepts a public application without publishing music or granting an artist account" do
      expect {
        post "/artist-applications", params: {
          artist_application: {
            artist_name: "New East African Artist",
            contact_name: "Artist Contact",
            email: "artist@example.com",
            country: "Uganda",
            biography: "Independent recording artist.",
            rights_declaration: "I control or am authorised to submit these recordings.",
            music_links: ["https://example.com/demo"]
          }
        }, as: :json
      }.to change(Kma::ArtistApplication, :count).by(1)

      expect(response).to have_http_status(:created)
      application = Kma::ArtistApplication.order(:id).last
      expect(application.status).to eq("submitted")
      expect(application.artist_profile).to be_nil
    end

    it "rejects an application without music references" do
      post "/artist-applications", params: {
        artist_application: {
          artist_name: "New Artist",
          contact_name: "Contact",
          email: "contact@example.com",
          music_links: []
        }
      }, as: :json

      expect(response).to have_http_status(:unprocessable_entity)
    end
  end

  describe "POST /legacy-artist-claims" do
    it "accepts claims only for published artist profiles and leaves them pending verification" do
      profile = create(:kma_artist_profile, tenant: tenant, published_at: Time.current)

      expect {
        post "/legacy-artist-claims", params: {
          artist_slug: profile.slug,
          claim: {
            claimant_name: "Family Representative",
            email: "family@example.com",
            relationship: "Daughter",
            authority_statement: "I am authorised to represent the estate."
          }
        }, as: :json
      }.to change(Kma::LegacyArtistClaim, :count).by(1)

      expect(response).to have_http_status(:created)
      expect(profile.reload.claim_status).to eq("claim_pending")
      expect(Kma::LegacyArtistClaim.last.status).to eq("submitted")
    end

    it "does not accept claims against unpublished profiles" do
      profile = create(:kma_artist_profile, tenant: tenant, published_at: nil)

      post "/legacy-artist-claims", params: {
        artist_slug: profile.slug,
        claim: {
          claimant_name: "Family Representative",
          email: "family@example.com",
          relationship: "Daughter",
          authority_statement: "I am authorised to represent the estate."
        }
      }, as: :json

      expect(response).to have_http_status(:not_found)
      expect(Kma::LegacyArtistClaim.count).to eq(0)
    end
  end
  describe "public track access" do
    it "does not expose a new track while it awaits editorial review" do
      artist = create(:user)
      track = create(
        :track,
        tenant: tenant,
        user: artist,
        private: false,
        editorial_status: "pending_review",
        rights_status: "unverified"
      )

      get track_path(track, format: :json)

      expect(response).to have_http_status(:not_found)
    end

    it "does not expose a rights-held track even when it has a signed private URL" do
      artist = create(:user)
      track = create(
        :track,
        tenant: tenant,
        user: artist,
        private: true,
        editorial_status: "rights_hold",
        rights_status: "disputed"
      )

      get private_track_path(track.signed_id, format: :json)

      expect(response).to have_http_status(:not_found)
    end
  end

  describe "GET /artists" do
    it "lists published KMA artist profiles and not unpublished drafts" do
      published = create(:kma_artist_profile, tenant: tenant, display_name: "Published Heritage Artist", published_at: Time.current)
      create(:kma_artist_profile, tenant: tenant, display_name: "Unpublished Draft", published_at: nil)

      get "/artists.json", as: :json

      expect(response).to have_http_status(:ok)
      names = response.parsed_body.fetch("artists").map { |artist| artist.fetch("display_name") }
      expect(names).to include(published.display_name)
      expect(names).not_to include("Unpublished Draft")
    end
  end

  describe "GET /artists/:slug" do
    it "shows only recordings cleared for the public catalogue" do
      profile = create(:kma_artist_profile, tenant: tenant, published_at: Time.current)
      uploader = create(:user)
      available = create(:track, tenant: tenant, user: uploader, editorial_status: "approved", rights_status: "cleared")
      pending = create(:track, tenant: tenant, user: uploader, editorial_status: "pending_review", rights_status: "unverified")
      create(:kma_artist_profile_track, tenant: tenant, artist_profile: profile, track: available)
      create(:kma_artist_profile_track, tenant: tenant, artist_profile: profile, track: pending)

      get "/artists/#{profile.slug}.json", as: :json

      expect(response).to have_http_status(:ok)
      titles = response.parsed_body.fetch("tracks").map { |track| track.fetch("title") }
      expect(titles).to include(available.title)
      expect(titles).not_to include(pending.title)
    end
  end

  describe "signed KMA track media" do
    let(:audio_file) { fixture_file_upload("spec/fixtures/audio.mp3", "audio/mpeg") }

    it "uses a short-lived signed media route for track playback" do
      artist = create(:user)
      track = create(
        :track,
        tenant: tenant,
        user: artist,
        private: false,
        editorial_status: "approved",
        rights_status: "cleared"
      )
      track.mp3_audio.attach(audio_file)
      media_url = MediaStreamUrl.for(track.mp3_audio)

      expect(media_url).to include("/tracks/media/")
      get media_url

      expect(response).to have_http_status(:redirect)
    end

    it "rejects signed media requests after a track enters rights hold" do
      artist = create(:user)
      track = create(
        :track,
        tenant: tenant,
        user: artist,
        private: false,
        editorial_status: "rights_hold",
        rights_status: "disputed"
      )
      track.mp3_audio.attach(audio_file)
      signed_id = track.signed_id(purpose: :track_media, expires_in: 15.minutes)

      get track_media_path(signed_id, :mp3_audio)

      expect(response).to have_http_status(:not_found)
    end
  end


  describe "legacy embed access" do
    it "blocks a rights-held track through its signed private embed URL" do
      artist = create(:user)
      track = create(
        :track,
        tenant: tenant,
        user: artist,
        private: true,
        editorial_status: "rights_hold",
        rights_status: "disputed"
      )

      get private_embed_path(track.signed_id)

      expect(response).to have_http_status(:not_found)
    end

    it "does not allow a signed playlist embed to cross tenant boundaries" do
      other_tenant = create(:tenant)
      owner = create(:user)
      playlist = create(:playlist, tenant: other_tenant, user: owner, private: true)

      get playlist_private_embed_path(playlist.signed_id)

      expect(response).to have_http_status(:not_found)
    end


    it "serves private playlist oEmbed only within the owning tenant" do
      owner = create(:user)
      playlist = create(:playlist, tenant: tenant, user: owner, private: true)

      get private_oembed_playlist_path(playlist_id: playlist.signed_id), as: :json

      expect(response).to have_http_status(:ok)
      expect(response.parsed_body).to include("provider_name" => "KMA")
    end

    it "does not expose private playlists through public oEmbed" do
      owner = create(:user)
      playlist = create(:playlist, tenant: tenant, user: owner, private: true)

      get oembed_playlist_show_path(playlist, format: :json)

      expect(response).to have_http_status(:not_found)
    end
  end

  describe "public album visibility" do
    it "omits albums with no publicly visible recordings and counts only visible recordings" do
      owner = create(:user)
      hidden_only = create(:playlist, tenant: tenant, user: owner, private: false, playlist_type: "album")
      hidden_track = create(:track, tenant: tenant, user: owner, private: false, editorial_status: "pending_review", rights_status: "unverified")
      hidden_only.track_playlists.create!(track: hidden_track)

      mixed_album = create(:playlist, tenant: tenant, user: owner, private: false, playlist_type: "album")
      visible_track = create(:track, tenant: tenant, user: owner, private: false, editorial_status: "legacy", rights_status: "unverified")
      pending_track = create(:track, tenant: tenant, user: owner, private: false, editorial_status: "pending_review", rights_status: "unverified")
      mixed_album.track_playlists.create!(track: visible_track)
      mixed_album.track_playlists.create!(track: pending_track)

      get albums_playlists_path, as: :json

      expect(response).to have_http_status(:ok)
      albums = response.parsed_body.fetch("collection")
      expect(albums.map { |album| album.fetch("id") }).to include(mixed_album.id)
      expect(albums.map { |album| album.fetch("id") }).not_to include(hidden_only.id)
      visible_album = albums.find { |album| album.fetch("id") == mixed_album.id }
      expect(visible_album.fetch("tracks_count")).to eq(1)
    end
  end


  describe "accepted artist applications and artist workspace" do
    it "grants profile-only access when an authenticated applicant is accepted" do
      applicant = create(:user)
      reviewer = create(:admin_user)
      profile = create(:kma_artist_profile, tenant: tenant)
      application = create(
        :kma_artist_application,
        tenant: tenant,
        applicant: applicant,
        artist_name: profile.display_name
      )

      application.accept!(reviewer: reviewer, artist_profile: profile)

      manager = profile.profile_managers.find_by!(user: applicant)
      expect(manager.permission_level).to eq("profile")
      expect(manager.verified_at).to be_nil
      expect(application.reload.status).to eq("accepted")
    end

    it "shows only public recordings to profile-only managers" do
      user = create(:user)
      profile = create(:kma_artist_profile, tenant: tenant)
      create(:kma_artist_profile_manager, artist_profile: profile, user: user, permission_level: "profile")
      visible = create(:track, tenant: tenant, user: user, editorial_status: "legacy", rights_status: "unverified")
      pending = create(:track, tenant: tenant, user: user, editorial_status: "pending_review", rights_status: "unverified")
      create(:kma_artist_profile_track, tenant: tenant, artist_profile: profile, track: visible)
      create(:kma_artist_profile_track, tenant: tenant, artist_profile: profile, track: pending)

      sign_in user
      get "/artist-workspace.json", as: :json

      expect(response).to have_http_status(:ok)
      tracks = response.parsed_body.fetch("profiles").first.fetch("tracks")
      expect(tracks.map { |track| track.fetch("id") }).to contain_exactly(visible.id)
    end

    it "shows pending recordings only to verified catalogue managers" do
      user = create(:user)
      profile = create(:kma_artist_profile, tenant: tenant)
      create(
        :kma_artist_profile_manager,
        artist_profile: profile,
        user: user,
        permission_level: "catalogue",
        verified_at: Time.current,
        verified_by: create(:admin_user)
      )
      pending = create(:track, tenant: tenant, user: user, editorial_status: "pending_review", rights_status: "unverified")
      create(:kma_artist_profile_track, tenant: tenant, artist_profile: profile, track: pending)

      sign_in user
      get "/artist-workspace.json", as: :json

      expect(response).to have_http_status(:ok)
      tracks = response.parsed_body.fetch("profiles").first.fetch("tracks")
      expect(tracks.map { |track| track.fetch("id") }).to include(pending.id)
    end
  end


  describe "verified catalogue authority" do
    it "requires an editor and a verification reference before granting catalogue access" do
      manager = create(:kma_artist_profile_manager)
      reviewer = create(:admin_user)

      expect {
        manager.grant_catalogue_access!(reviewer: reviewer, verification_reference: "")
      }.to raise_error(ArgumentError, "A catalogue authority verification reference is required")

      manager.grant_catalogue_access!(reviewer: reviewer, verification_reference: "KMA-AUTH-2026-014")

      expect(manager.reload.permission_level).to eq("catalogue")
      expect(manager.verified_by).to eq(reviewer)
      expect(manager.verified_at).to be_present
      expect(manager.verification_reference).to eq("KMA-AUTH-2026-014")
    end
  end


  describe "KMA artist profile edit submissions" do
    it "queues manager changes for review without changing the public profile" do
      user = create(:user)
      profile = create(:kma_artist_profile, tenant: tenant, display_name: "Original Artist Name", published_at: Time.current)
      create(:kma_artist_profile_manager, artist_profile: profile, user: user, permission_level: "profile")

      sign_in user
      expect {
        post "/artist-profiles/#{profile.slug}/edits", params: {
          artist_profile_edit: {
            display_name: "Corrected Artist Name",
            biography: "A verified biography.",
            country: "Uganda",
            region: "Central",
            slug: "attempted-slug-change",
            catalogue_tier: "heritage"
          }
        }, as: :json
      }.to change(Kma::ArtistProfileEdit, :count).by(1)

      expect(response).to have_http_status(:created)
      expect(profile.reload.display_name).to eq("Original Artist Name")
      expect(profile.slug).not_to eq("attempted-slug-change")
      expect(Kma::ArtistProfileEdit.last.status).to eq("submitted")
    end

    it "applies proposed profile metadata only after an authorised editor approves it" do
      user = create(:user)
      reviewer = create(:admin_user)
      profile = create(:kma_artist_profile, tenant: tenant, display_name: "Original Artist Name", published_at: Time.current)
      create(:kma_artist_profile_manager, artist_profile: profile, user: user, permission_level: "profile")
      edit = Kma::ArtistProfileEdit.create!(
        artist_profile: profile,
        submitted_by: user,
        proposed_attributes: {
          "display_name" => "Corrected Artist Name",
          "biography" => "Verified biographical text.",
          "country" => "Uganda"
        }
      )

      edit.approve!(reviewer: reviewer)

      expect(profile.reload.display_name).to eq("Corrected Artist Name")
      expect(profile.biography).to eq("Verified biographical text.")
      expect(profile.slug).not_to eq("corrected-artist-name")
      expect(edit.reload.status).to eq("approved")
      expect(edit.reviewed_by).to eq(reviewer)
      expect(edit.reviewed_at).to be_present
    end

    it "does not allow a profile manager to change catalogue or rights authority" do
      user = create(:user)
      profile = create(:kma_artist_profile, tenant: tenant, catalogue_tier: "emerging")
      create(:kma_artist_profile_manager, artist_profile: profile, user: user, permission_level: "profile")

      sign_in user
      post "/artist-profiles/#{profile.slug}/edits", params: {
        artist_profile_edit: { catalogue_tier: "heritage", claim_status: "claimed" }
      }, as: :json

      expect(response).to have_http_status(:unprocessable_entity)
      expect(profile.reload.catalogue_tier).not_to eq("heritage")
    end
  end


end

module Kma
  class ArtistWorkspaceController < ApplicationController
    before_action :authenticate_user!

    def show
      tenant = Current.tenant || Tenant.central
      managers = ArtistProfileManager
        .includes(artist_profile: { profile_tracks: :track })
        .joins(:artist_profile)
        .where(user_id: current_user.id, kma_artist_profiles: { tenant_id: tenant.id })
        .order("kma_artist_profiles.display_name ASC")

      profiles = managers.map do |manager|
        profile = manager.artist_profile
        catalogue_access = manager.permission_level == "catalogue" && manager.verified_at.present?
        tracks = profile.tracks.for_tenant
        tracks = tracks.published unless catalogue_access

        {
          id: profile.id,
          slug: profile.slug,
          display_name: profile.display_name,
          biography: profile.biography,
          country: profile.country,
          region: profile.region,
          life_status: profile.life_status,
          catalogue_tier: profile.catalogue_tier,
          published: profile.published?,
          permission_level: manager.permission_level,
          verified: manager.verified_at.present?,
          can_manage_catalogue: catalogue_access,
          public_url: "/artists/#{profile.slug}",
          edit_requests: profile.profile_edits.where(submitted_by: current_user).order(created_at: :desc).limit(5).map do |edit|
            { id: edit.id, status: edit.status, submitted_at: edit.created_at, review_notes: edit.review_notes }
          end,
          tracks: tracks.order(created_at: :desc).limit(50).map do |track|
            {
              id: track.id,
              title: track.title,
              slug: track.slug,
              editorial_status: track.editorial_status,
              rights_status: track.rights_status,
              publicly_available: track.publicly_available?
            }
          end
        }
      end

      applications = ArtistApplication
        .where(applicant_id: current_user.id, tenant_id: tenant.id)
        .includes(:artist_profile)
        .order(created_at: :desc)
        .map do |application|
          {
            id: application.id,
            artist_name: application.artist_name,
            status: application.status,
            submitted_at: application.submitted_at,
            profile: application.artist_profile && {
              display_name: application.artist_profile.display_name,
              slug: application.artist_profile.slug
            }
          }
        end

      respond_to do |format|
        format.html { render_blank }
        format.json { render json: { profiles: profiles, applications: applications } }
      end
    end
  end
end

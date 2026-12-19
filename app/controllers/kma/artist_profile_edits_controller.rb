module Kma
  class ArtistProfileEditsController < ApplicationController
    before_action :authenticate_user!

    def create
      tenant = Current.tenant || Tenant.central
      profile = ArtistProfile.find_by!(tenant: tenant, slug: params[:slug])
      manager = profile.profile_managers.find_by(user_id: current_user.id)
      raise ActiveRecord::RecordNotFound unless manager

      edit = profile.profile_edits.new(
        submitted_by: current_user,
        proposed_attributes: edit_params.to_h
      )

      if edit.save
        render json: { message: "Your profile changes have been submitted to KMA for editorial review.", status: edit.status }, status: :created
      else
        render json: { error: edit.errors.full_messages.to_sentence }, status: :unprocessable_entity
      end
    rescue ActiveRecord::RecordNotFound
      render json: { error: "You do not have access to submit changes for this artist profile." }, status: :not_found
    end

    private

    def edit_params
      params.require(:artist_profile_edit).permit(:display_name, :biography, :country, :region)
    end
  end
end

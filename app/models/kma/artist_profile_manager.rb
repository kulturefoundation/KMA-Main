module Kma
  class ArtistProfileManager < ApplicationRecord
    self.table_name = "kma_artist_profile_managers"

    belongs_to :artist_profile, class_name: "Kma::ArtistProfile"
    belongs_to :user
    belongs_to :verified_by, class_name: "User", optional: true

    validates :relationship, presence: true
    validates :permission_level, inclusion: { in: %w[profile catalogue] }
    validates :user_id, uniqueness: { scope: :artist_profile_id }
    validate :catalogue_permission_requires_verification

    def grant_catalogue_access!(reviewer:, verification_reference:)
      authorize_reviewer!(reviewer)
      reference = verification_reference.to_s.strip
      raise ArgumentError, "A catalogue authority verification reference is required" if reference.blank?

      update!(
        permission_level: "catalogue",
        verified_by: reviewer,
        verified_at: Time.current,
        verification_reference: reference
      )
    end

    private

    def authorize_reviewer!(reviewer)
      return if reviewer&.admin? || reviewer&.membership_for(artist_profile.tenant)&.role.to_s.in?(%w[editor admin owner])

      raise ArgumentError, "A KMA editor or administrator is required"
    end

    def catalogue_permission_requires_verification
      return unless permission_level == "catalogue" && verified_at.blank?

      errors.add(:permission_level, "requires verified authority")
    end
  end
end

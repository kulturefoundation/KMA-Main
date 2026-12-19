module Kma
  class ArtistProfileEdit < ApplicationRecord
    self.table_name = "kma_artist_profile_edits"

    STATUSES = %w[submitted approved rejected].freeze
    EDITABLE_FIELDS = %w[display_name biography country region].freeze

    belongs_to :artist_profile, class_name: "Kma::ArtistProfile"
    belongs_to :submitted_by, class_name: "User"
    belongs_to :reviewed_by, class_name: "User", optional: true

    validates :status, inclusion: { in: STATUSES }
    validate :attributes_are_editable
    validate :only_one_pending_request, on: :create

    scope :pending_review, -> { where(status: "submitted") }

    def approve!(reviewer:)
      authorize_reviewer!(reviewer)
      raise ArgumentError, "Only submitted profile edits can be approved" unless status == "submitted"

      transaction do
        artist_profile.update!(proposed_attributes.slice(*EDITABLE_FIELDS))
        update!(status: "approved", reviewed_by: reviewer, reviewed_at: Time.current)
      end
    end

    def reject!(reviewer:, notes:)
      authorize_reviewer!(reviewer)
      raise ArgumentError, "A reason is required to reject profile edits" if notes.to_s.strip.blank?
      raise ArgumentError, "Only submitted profile edits can be rejected" unless status == "submitted"

      update!(status: "rejected", reviewed_by: reviewer, reviewed_at: Time.current, review_notes: notes.to_s.strip)
    end

    private

    def authorize_reviewer!(reviewer)
      return if reviewer&.admin? || reviewer&.membership_for(artist_profile.tenant)&.role.to_s.in?(%w[editor admin owner])

      raise ArgumentError, "A KMA editor or administrator is required"
    end

    def attributes_are_editable
      values = proposed_attributes.to_h.stringify_keys
      errors.add(:proposed_attributes, "contains fields that cannot be changed") unless (values.keys - EDITABLE_FIELDS).empty?
      errors.add(:display_name, "can't be blank") if values.key?("display_name") && values["display_name"].to_s.strip.blank?
      errors.add(:display_name, "is too long") if values["display_name"].to_s.length > 160
      errors.add(:biography, "is too long") if values["biography"].to_s.length > 10000
      %w[country region].each do |field|
        errors.add(field, "is too long") if values[field].to_s.length > 120
      end
      errors.add(:proposed_attributes, "must include at least one change") if values.empty?
    end

    def only_one_pending_request
      return unless self.class.where(artist_profile_id: artist_profile_id, submitted_by_id: submitted_by_id, status: "submitted").exists?

      errors.add(:base, "You already have a profile edit awaiting review")
    end
  end
end

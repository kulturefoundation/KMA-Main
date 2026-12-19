class CreateKmaArtistProfileEdits < ActiveRecord::Migration[8.1]
  def change
    create_table :kma_artist_profile_edits do |t|
      t.references :artist_profile, null: false, foreign_key: { to_table: :kma_artist_profiles }
      t.references :submitted_by, null: false, foreign_key: { to_table: :users }
      t.jsonb :proposed_attributes, null: false, default: {}
      t.string :status, null: false, default: "submitted"
      t.references :reviewed_by, foreign_key: { to_table: :users }
      t.datetime :reviewed_at
      t.text :review_notes
      t.timestamps
    end

    add_index :kma_artist_profile_edits, [:artist_profile_id, :submitted_by_id, :status],
      name: "index_kma_profile_edits_on_profile_submitter_status"
  end
end

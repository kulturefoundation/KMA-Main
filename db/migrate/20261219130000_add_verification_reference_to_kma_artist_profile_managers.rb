class AddVerificationReferenceToKmaArtistProfileManagers < ActiveRecord::Migration[8.1]
  def change
    add_column :kma_artist_profile_managers, :verification_reference, :string
  end
end

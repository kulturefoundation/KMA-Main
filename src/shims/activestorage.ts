// Browser shim for @rails/activestorage DirectUpload using local data URLs
export interface BlobResponse {
  id: number
  signed_id: string
  filename: string
  content_type: string
  byte_size: number
  url: string
}

export class DirectUpload {
  file: File
  url: string
  delegate: any

  constructor(file: File, url: string, delegate?: any) {
    this.file = file
    this.url = url
    this.delegate = delegate
  }

  create(callback: (error: Error | null, blob?: BlobResponse) => void) {
    const reader = new FileReader()
    reader.onload = () => {
      const dataUrl = typeof reader.result === "string" ? reader.result : ""
      callback(null, {
        id: Date.now(),
        signed_id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        filename: this.file.name,
        content_type: this.file.type || "application/octet-stream",
        byte_size: this.file.size,
        url: dataUrl,
      })
    }
    reader.onerror = () => callback(new Error("Failed to read file locally"))
    reader.readAsDataURL(this.file)
  }
}

export default { DirectUpload }

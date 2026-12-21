import React from "react"

export const defaultTheme = {}
export const darkTheme = {}

export const ImageBlockConfig = (options: any = {}) => ({ type: "image", ...options })
export const CodeBlockConfig = (options: any = {}) => ({ type: "code", ...options })
export const DividerBlockConfig = (options: any = {}) => ({ type: "divider", ...options })
export const PlaceholderBlockConfig = (options: any = {}) => ({ type: "placeholder", ...options })
export const EmbedBlockConfig = (options: any = {}) => ({ type: "embed", ...options })
export const VideoBlockConfig = (options: any = {}) => ({ type: "video", ...options })
export const GiphyBlockConfig = (options: any = {}) => ({ type: "giphy", ...options })
export const VideoRecorderBlockConfig = (options: any = {}) => ({ type: "video-recorder", ...options })
export const SpeechToTextBlockConfig = (options: any = {}) => ({ type: "speech-to-text", ...options })

function renderBlocks(content: any): React.ReactNode {
  if (!content) return null
  if (typeof content === "string") {
    return <p className="whitespace-pre-wrap leading-7">{content}</p>
  }
  const blocks = Array.isArray(content) ? content : Array.isArray(content.blocks) ? content.blocks : null
  if (!blocks) {
    return null
  }
  return blocks.map((block: any, idx: number) => {
    const key = block.key || idx
    const text = block.text || ""
    switch (block.type) {
      case "header-one":
        return <h1 key={key} className="text-3xl font-bold mt-8 mb-4">{text}</h1>
      case "header-two":
        return <h2 key={key} className="text-2xl font-semibold mt-6 mb-3">{text}</h2>
      case "header-three":
        return <h3 key={key} className="text-xl font-semibold mt-5 mb-2">{text}</h3>
      case "blockquote":
        return <blockquote key={key} className="border-l-4 border-primary pl-4 italic my-4 text-muted-foreground">{text}</blockquote>
      case "image":
        return block.data?.url ? (
          <figure key={key} className="my-6">
            <img src={block.data.url} alt={text} className="w-full rounded-lg object-cover" />
            {text && <figcaption className="text-sm text-muted-foreground mt-2">{text}</figcaption>}
          </figure>
        ) : null
      default:
        return text ? <p key={key} className="my-4 leading-7">{text}</p> : null
    }
  })
}

export default function Dante({
  content,
  onUpdate,
  readOnly = false,
}: {
  content?: any
  theme?: any
  readOnly?: boolean
  widgets?: any[]
  onUpdate?: (editor: { getJSON: () => any }) => void
  editorProps?: any
  [key: string]: any
}) {
  const [text, setText] = React.useState(() => {
    if (typeof content === "string") return content
    if (content?.blocks) {
      return content.blocks.map((b: any) => b.text || "").join("\n\n")
    }
    return ""
  })

  if (readOnly) {
    return <div className="prose dark:prose-invert max-w-none">{renderBlocks(content)}</div>
  }

  return (
    <textarea
      value={text}
      onChange={(e) => {
        const next = e.target.value
        setText(next)
        if (onUpdate) {
          onUpdate({
            getJSON: () => ({
              blocks: next.split(/\n{2,}/).map((p, i) => ({
                key: `block-${i}`,
                type: "unstyled",
                text: p,
              })),
            }),
          })
        }
      }}
      placeholder="Write your article..."
      className="w-full min-h-[320px] rounded-md border border-border bg-background p-4 text-foreground outline-none focus:ring-2 focus:ring-ring"
    />
  )
}

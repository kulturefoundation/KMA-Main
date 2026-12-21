import React, { useState, useEffect } from "react"
import { get, post } from "@rails/request.js"
import { useToast } from "@/hooks/use-toast"
import useAuthStore from "@/stores/authStore"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { format } from "date-fns"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"

export function Comments({ resourceType, resourceId }) {
  const [comments, setComments] = useState([])
  const [newComment, setNewComment] = useState("")
  const [loading, setLoading] = useState(false)
  const [page, setPage] = useState(1)
  const [meta, setMeta] = useState(null)
  const { toast } = useToast()
  const { currentUser } = useAuthStore()

  const fetchComments = async () => {
    setLoading(true)
    try {
      const response = await get(`/${resourceType}s/${resourceId}/comments.json?page=${page}`)
      if (response.ok) {
        const data = await response.json
        const nextComments = Array.isArray(data?.comments) ? data.comments : []
        if (page === 1) {
          setComments(nextComments)
        } else {
          setComments(prev => [...(Array.isArray(prev) ? prev : []), ...nextComments])
        }
        setMeta(data?.meta ?? null)
      }
    } catch (error) {
      console.error("Error fetching comments:", error)
      toast({
        title: "Error",
        description: "Failed to load comments",
        variant: "destructive",
      })
    } finally {
      setLoading(false)
    }
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!newComment.trim()) return

    try {
      const response = await post(`/${resourceType}s/${resourceId}/comments`, {
        body: JSON.stringify({
          comment: { body: newComment }
        }),
        responseKind: "json"
      })

      if (response.ok) {
        const data = await response.json
        if (data?.comment) {
          setComments(prev => [data.comment, ...(Array.isArray(prev) ? prev : [])])
        }
        setNewComment("")
        toast({
          title: "Success",
          description: "Comment posted successfully",
        })
      } else {
        const data = await response.json
        throw new Error(`Failed to post comment: ${data.error || "Unknown error"}`)
      }
    } catch (error) {
      toast({
        title: "Error",
        description: error.message || "Failed to post comment",
        variant: "destructive",
      })
    }
  }

  const loadMore = () => {
    if (meta && page < meta.total_pages) {
      setPage(prev => prev + 1)
    }
  }

  useEffect(() => {
    if (!resourceType || !resourceId) return
    fetchComments()
  }, [resourceType, resourceId, page])

  const safeComments = Array.isArray(comments) ? comments : []

  return (
    <div className="space-y-6">
      {Boolean(currentUser) && (
        <form onSubmit={handleSubmit} className="space-y-4">
          <Textarea
            value={newComment}
            onChange={(e) => setNewComment(e.target.value)}
            placeholder="Write a comment..."
            className="min-h-[100px] bg-background/80"
          />
          <Button type="submit" disabled={!newComment.trim()}>
            Post Comment
          </Button>
        </form>
      )}

      <div className="space-y-6">
        {!loading && safeComments.length === 0 ? (
          <p className="text-sm text-muted-foreground">No comments yet.</p>
        ) : (
          safeComments.map((comment) => {
            const username = comment?.user?.username || "Listener"
            const avatarSrc = comment?.user?.avatar_url?.small
            return (
              <div key={comment.id} className="flex gap-4">
                <Avatar className="h-10 w-10">
                  <AvatarImage src={avatarSrc} alt={username} />
                  <AvatarFallback>{username[0]?.toUpperCase() || "?"}</AvatarFallback>
                </Avatar>
                <div className="flex-1 space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-medium">{username}</span>
                    {comment?.created_at && (
                      <span className="text-sm text-default">
                        {format(new Date(comment.created_at), "MMM d, yyyy")}
                      </span>
                    )}
                  </div>
                  <p className="text-muted">{comment.body}</p>
                </div>
              </div>
            )
          })
        )}
      </div>

      {meta && page < meta.total_pages && (
        <div className="flex justify-center">
          <Button
            variant="outline"
            onClick={loadMore}
            disabled={loading}
            className="w-full"
          >
            {loading ? "Loading..." : "Load More Comments"}
          </Button>
        </div>
      )}
    </div>
  )
}

"use client";

/**
 * Recursive comment component — renders a comment and its nested replies
 */

import { useState } from "react";
import { Heart, CornerDownRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { TiptapEditor } from "@/components/editor/tiptap-editor";
import type { ForumComment } from "@/types/discussion";
import { sanitizeHtml } from "@/lib/sanitize-html";
import { DiscussionDeleteButton } from "./discussion-delete-button";
import { formatVnDate } from "@/lib/vn-datetime";
import { getInitials } from "@/lib/initials";
import { Button } from "@/components/ui/button";

interface DiscussionCommentProps {
  comment: ForumComment;
  depth?: number;
  onVote: (id: string, hasVoted: boolean) => void;
  /** Đang có lượt thích/bỏ thích chờ API: khoá nút để bấm đúp không gửi hai lần. */
  isVoting?: boolean;
  onReply: (parentId: string, content: string) => void;
  isReplying?: boolean;
  /** Khách (chưa đăng nhập) không trả lời được (API 401) nên ẩn nút "Trả lời" (G-03). */
  canReply?: boolean;
  /** Người đang xem; trùng `author_id` thì hiện nút "Xoá bình luận" (QA4 S5). */
  currentUserId?: string;
  onDelete?: (id: string) => Promise<unknown>;
  isDeleting?: boolean;
}

function timeAgo(dateStr: string): string {
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "vừa xong";
  if (mins < 60) return `${mins} phút trước`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs} giờ trước`;
  const days = Math.floor(hrs / 24);
  return days < 30 ? `${days} ngày trước` : formatVnDate(dateStr);
}

export function DiscussionComment({
  comment,
  depth = 0,
  onVote,
  isVoting = false,
  onReply,
  isReplying = false,
  canReply = true,
  currentUserId,
  onDelete,
  isDeleting = false,
}: DiscussionCommentProps) {
  const isAuthor = !!currentUserId && currentUserId === comment.author_id;
  const [showReplyBox, setShowReplyBox] = useState(false);
  const [replyContent, setReplyContent] = useState("");
  const hasVoted = comment.user_vote === "upvote";
  const initials = getInitials(comment.author_name);

  const handleReplySubmit = () => {
    if (!replyContent.trim()) return;
    onReply(comment.id, replyContent);
    setReplyContent("");
    setShowReplyBox(false);
  };

  return (
    <div className={cn("group", depth > 0 && "ml-8 border-l-2 border-border pl-4")}>
      <div className="flex gap-3 py-3">
        {/* Avatar */}
        {comment.avatar_url ? (
          // eslint-disable-next-line @next/next/no-img-element -- avatar từ URL ngoài, chưa cấu hình next/image
          <img src={comment.avatar_url} alt={comment.author_name} className="w-8 h-8 rounded-full object-cover shrink-0" />
        ) : (
          <div className="w-8 h-8 rounded-full bg-primary-100 flex items-center justify-center text-primary-700 font-semibold text-xs shrink-0 dark:bg-primary-500/15 dark:text-primary-300">
            {initials}
          </div>
        )}

        <div className="flex-1 min-w-0">
          {/* Author + time */}
          <div className="flex items-baseline gap-2 mb-1">
            <span className="text-sm font-semibold text-foreground">{comment.author_name}</span>
            <span className="text-xs text-muted-foreground">{timeAgo(comment.created_at)}</span>
          </div>

          {/* Content */}
          <div
            className="prose prose-sm max-w-none text-foreground [&_p]:mb-1"
            dangerouslySetInnerHTML={{ __html: sanitizeHtml(comment.content) }}
          />

          {/* Actions */}
          <div className="flex items-center gap-3 mt-2">
            <Button
              variant="ghost"
              onClick={() => onVote(comment.id, hasVoted)}
              disabled={isVoting}
              aria-pressed={hasVoted}
              aria-label={`${hasVoted ? "Bỏ thích" : "Thích"} bình luận (${comment.upvote_count})`}
              className={cn(
                "h-auto gap-1 p-0 text-xs font-normal hover:bg-transparent",
                hasVoted ? "text-rose-500 hover:text-rose-500" : "text-muted-foreground hover:text-rose-400"
              )}
            >
              <Heart className={cn("w-3.5 h-3.5", hasVoted && "fill-rose-500")} aria-hidden="true" />
              <span>{comment.upvote_count}</span>
            </Button>

            {canReply && depth < 2 && (
              <Button
                variant="ghost"
                onClick={() => setShowReplyBox(!showReplyBox)}
                className="h-auto gap-1 p-0 text-xs font-normal text-muted-foreground hover:bg-transparent hover:text-primary-500"
              >
                <CornerDownRight className="w-3.5 h-3.5" />
                Trả lời
              </Button>
            )}

            {isAuthor && onDelete && (
              <DiscussionDeleteButton
                target="bình luận"
                onConfirm={() => onDelete(comment.id)}
                isPending={isDeleting}
              />
            )}
          </div>

          {/* Inline reply box */}
          {showReplyBox && (
            <div className="mt-3 space-y-2">
              <TiptapEditor
                value={replyContent}
                onChange={setReplyContent}
                placeholder="Viết phản hồi..."
                minHeight={80}
              />
              <div className="flex justify-end gap-2">
                <Button variant="ghost" size="sm" onClick={() => setShowReplyBox(false)} className="h-8 px-3 text-xs font-normal text-muted-foreground">
                  Huỷ
                </Button>
                <Button
                  size="sm"
                  onClick={handleReplySubmit}
                  disabled={!replyContent.trim() || isReplying}
                  className="h-8 px-3 text-xs"
                >
                  {isReplying ? "Đang gửi..." : "Gửi"}
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Nested replies */}
      {comment.replies?.map((reply) => (
        <DiscussionComment
          key={reply.id}
          comment={reply}
          depth={depth + 1}
          onVote={onVote}
          isVoting={isVoting}
          onReply={onReply}
          isReplying={isReplying}
          canReply={canReply}
          currentUserId={currentUserId}
          onDelete={onDelete}
          isDeleting={isDeleting}
        />
      ))}
    </div>
  );
}

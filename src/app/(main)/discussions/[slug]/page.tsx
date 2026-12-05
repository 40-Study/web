"use client";

/**
 * Discussion post detail page — full post content with nested comment thread
 */

import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ArrowLeft, Heart, MessageSquare } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  useDiscussionPost,
  useAddDiscussionComment,
  useVoteDiscussion,
  useRemoveVoteDiscussion,
  useDeleteDiscussion,
} from "@/hooks/queries/use-discussions";
import { getErrorMessage } from "@/lib/error-messages";
import { DiscussionDeleteButton } from "./discussion-delete-button";
import { TiptapEditor } from "@/components/editor/tiptap-editor";
import { DiscussionComment } from "./discussion-comment";
import { useState } from "react";
import { sanitizeHtml } from "@/lib/sanitize-html";
import { useAuthStore } from "@/stores/auth.store";
import { LoginRequiredPrompt } from "@/components/auth/login-required-prompt";
import { discussionCategoryLabel } from "../discussion-categories";
import { formatVnDate } from "@/lib/vn-datetime";
import { getInitials } from "@/lib/initials";
import { QueryState } from "@/components/common/query-state";
import { isResourceUnavailableError, isInvalidResourceIdError } from "@/components/common/resource-unavailable";
import { Button } from "@/components/ui/button";

interface PageProps {
  params: { slug: string };
}

const CATEGORY_COLORS: Record<string, string> = {
  programming: "bg-muted text-muted-foreground",
  design: "bg-blue-100 text-blue-700",
  "learning-tips": "bg-green-100 text-green-700",
  project: "bg-purple-100 text-purple-700",
  qna: "bg-amber-100 text-amber-700",
};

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

export default function DiscussionDetailPage({ params }: PageProps) {
  const { slug } = params;
  const { data: post, isLoading, error, refetch } = useDiscussionPost(slug);
  const addComment = useAddDiscussionComment(slug);
  const votePost = useVoteDiscussion();
  const removeVote = useRemoveVoteDiscussion();
  const deleteDiscussion = useDeleteDiscussion(slug);
  const router = useRouter();
  const currentUserId = useAuthStore((s) => s.user?.id);

  const [commentContent, setCommentContent] = useState("");
  // Khách không bình luận được (API 401): thay ô soạn bằng lời mời đăng nhập (G-03, QA3 261104).
  // "checking" (đang khôi phục phiên) không hiện gì để người đã đăng nhập không thấy CTA chớp nháy.
  const sessionStatus = useAuthStore((s) => s.sessionStatus);

  const hasVoted = post?.user_vote === "upvote";
  const categoryColor = CATEGORY_COLORS[post?.category ?? ""] ?? "bg-muted text-muted-foreground";
  const initials = getInitials(post?.author_name);

  // Bấm nhanh hai lần gửi hai lượt thích, lượt sau bị API từ chối ("already voted with same type"): khoá nút tới khi lượt trước xong.
  const isVoting = votePost.isPending || removeVote.isPending;

  const handlePostVote = () => {
    if (!post || isVoting) return;
    if (hasVoted) {
      removeVote.mutate({ id: post.id });
    } else {
      votePost.mutate({ id: post.id, voteType: "upvote" });
    }
  };

  const handleCommentVote = (id: string, voted: boolean) => {
    if (isVoting) return;
    if (voted) {
      removeVote.mutate({ id });
    } else {
      votePost.mutate({ id, voteType: "upvote" });
    }
  };

  const handleCommentSubmit = () => {
    if (!commentContent.trim()) return;
    addComment.mutate({ content: commentContent });
    setCommentContent("");
  };

  const handleReply = (parentId: string, content: string) => {
    addComment.mutate({ content, parent_id: parentId });
  };

  // Tác giả xoá bài / bình luận của mình (QA4 S5). Lỗi: báo toast và ném lại để hộp xác nhận vẫn mở.
  const handleDelete = async (id: string, isRootPost: boolean) => {
    try {
      await deleteDiscussion.mutateAsync({ id, isRootPost });
    } catch (error) {
      toast.error(getErrorMessage(error, "Không xoá được, vui lòng thử lại"));
      throw error;
    }
    if (isRootPost) {
      toast.success("Đã xoá bài viết");
      router.replace("/discussions");
    } else {
      toast.success("Đã xoá bình luận");
    }
  };
  const isPostAuthor = !!currentUserId && currentUserId === post?.author_id;

  if (isLoading) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-8 animate-pulse space-y-4">
        <div className="h-4 w-24 bg-muted-foreground/20 rounded" />
        <div className="h-8 w-2/3 bg-muted-foreground/20 rounded" />
        <div className="h-4 w-full bg-muted rounded" />
        <div className="h-4 w-4/5 bg-muted rounded" />
      </div>
    );
  }

  // Q9-PG-02: API lỗi (5xx, mất mạng) không được đọc thành "Bài viết không tồn tại". Chỉ 404/403/id sai mới là "không tồn tại".
  if (!post && error && !isResourceUnavailableError(error) && !isInvalidResourceIdError(error)) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16">
        <QueryState isError error={error} onRetry={() => refetch()}>
          {null}
        </QueryState>
        <div className="text-center">
          <Link href="/discussions" className="text-primary-500 hover:underline text-sm mt-4 inline-block">
            Quay lại diễn đàn
          </Link>
        </div>
      </div>
    );
  }

  if (!post) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center">
        <p className="text-muted-foreground">Bài viết không tồn tại.</p>
        <Link href="/discussions" className="text-primary-500 hover:underline text-sm mt-2 inline-block">
          Quay lại diễn đàn
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto px-4 py-8">
      {/* Back link */}
      <Link
        href="/discussions"
        className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-primary-500 transition-colors mb-6"
      >
        <ArrowLeft className="w-4 h-4" />
        Diễn đàn
      </Link>

      {/* Post card */}
      <div className="bg-card rounded-2xl border border-border shadow-sm p-6 mb-6">
        {/* Category + meta */}
        <div className="flex items-center gap-3 mb-4">
          <span className={cn("text-xs font-medium px-2.5 py-1 rounded-full", categoryColor)}>
            {discussionCategoryLabel(post.category)}
          </span>
          <span className="text-xs text-muted-foreground">{timeAgo(post.created_at)}</span>
        </div>

        <h1 className="text-xl font-bold text-foreground mb-4">{post.title}</h1>

        {/* Author */}
        <div className="flex items-center gap-3 mb-5">
          {post.avatar_url ? (
            // eslint-disable-next-line @next/next/no-img-element -- avatar từ URL ngoài, chưa cấu hình next/image
            <img src={post.avatar_url} alt={post.author_name} className="w-9 h-9 rounded-full object-cover" />
          ) : (
            <div className="w-9 h-9 rounded-full bg-primary-100 flex items-center justify-center text-primary-700 font-semibold text-sm dark:bg-primary-500/15 dark:text-primary-300">
              {initials}
            </div>
          )}
          <span className="text-sm font-medium text-foreground">{post.author_name}</span>
        </div>

        {/* Content */}
        <div
          className="prose prose-sm max-w-none text-foreground mb-6"
          dangerouslySetInnerHTML={{ __html: sanitizeHtml(post.content) }}
        />

        {/* Actions */}
        <div className="flex items-center gap-4 pt-4 border-t border-border">
          <Button
            variant="ghost"
            onClick={handlePostVote}
            disabled={isVoting}
            aria-pressed={hasVoted}
            aria-label={`${hasVoted ? "Bỏ thích" : "Thích"} bài viết (${post.upvote_count})`}
            className={cn(
              "h-auto gap-1.5 p-0 text-sm font-normal hover:bg-transparent",
              hasVoted ? "text-rose-500 hover:text-rose-500" : "text-muted-foreground hover:text-rose-400"
            )}
          >
            <Heart className={cn("w-4 h-4", hasVoted && "fill-rose-500")} aria-hidden="true" />
            <span>{post.upvote_count}</span>
          </Button>
          <div className="flex items-center gap-1.5 text-sm text-muted-foreground">
            <MessageSquare className="w-4 h-4" />
            <span>{post.reply_count} bình luận</span>
          </div>
          {isPostAuthor && (
            <DiscussionDeleteButton
              target="bài viết"
              className="ml-auto text-sm"
              onConfirm={() => handleDelete(post.id, true)}
              isPending={deleteDiscussion.isPending}
            />
          )}
        </div>
      </div>

      {/* Comment composer */}
      {sessionStatus === "authenticated" && (
        <div className="bg-card rounded-2xl border border-border shadow-sm p-5 mb-6">
          <p className="text-sm font-medium text-foreground mb-3">Viết bình luận</p>
          <TiptapEditor
            value={commentContent}
            onChange={setCommentContent}
            placeholder="Chia sẻ suy nghĩ của bạn..."
            minHeight={100}
          />
          <div className="flex justify-end mt-3">
            <Button onClick={handleCommentSubmit} disabled={!commentContent.trim() || addComment.isPending}>
              {addComment.isPending ? "Đang gửi..." : "Gửi bình luận"}
            </Button>
          </div>
        </div>
      )}
      {sessionStatus === "anonymous" && (
        <div className="bg-card rounded-2xl border border-border shadow-sm p-5 mb-6" data-testid="discussion-login-cta">
          <LoginRequiredPrompt message="Đăng nhập để tham gia bình luận." returnTo={`/discussions/${slug}`} />
        </div>
      )}

      {/* Comments thread */}
      {post.comments?.length > 0 && (
        <div className="bg-card rounded-2xl border border-border shadow-sm px-5 divide-y divide-border">
          {post.comments.map((comment) => (
            <DiscussionComment
              key={comment.id}
              comment={comment}
              onVote={handleCommentVote}
              isVoting={isVoting}
              onReply={handleReply}
              canReply={sessionStatus === "authenticated"}
              isReplying={addComment.isPending}
              currentUserId={currentUserId}
              onDelete={(id) => handleDelete(id, false)}
              isDeleting={deleteDiscussion.isPending}
            />
          ))}
        </div>
      )}
    </div>
  );
}

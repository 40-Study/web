"use client";

/**
 * Hỏi đáp theo bài học (contract §5).
 *
 * Dùng lại API discussion sẵn có, chỉ gắn thêm `lesson_id`: đọc qua
 * `GET /lessons/:lessonId/discussions`, hỏi qua `POST /discussions` kèm
 * `lesson_id`. Không thêm kênh realtime mới — comment vẫn qua `/discussions/:slug/comments`.
 *
 * Backend chưa có `GET /lessons/:lessonId/discussions` thì danh sách rỗng và
 * panel hiện empty state, không có lỗi đỏ.
 */

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, MessageCircleQuestion, Send, ThumbsUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { discussionService } from "@/services/discussion.service";
import type { ForumPost } from "@/types/discussion";

export const LESSON_QNA_EMPTY_MESSAGE = "Chưa có câu hỏi nào cho bài này. Hỏi ngay đi!";

/** Query key riêng — không trộn với danh sách discussion của diễn đàn. */
export const lessonQnaKeys = {
  all: ["lesson-qna"] as const,
  byLesson: (lessonId: string) => [...lessonQnaKeys.all, lessonId] as const,
};

interface LessonQnAProps {
  lessonId: string;
  lessonTitle?: string;
}

export function LessonQnA({ lessonId, lessonTitle }: LessonQnAProps) {
  const queryClient = useQueryClient();
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: lessonQnaKeys.byLesson(lessonId),
    queryFn: () => discussionService.listByLesson(lessonId),
    enabled: !!lessonId,
  });

  const askMutation = useMutation({
    mutationFn: () =>
      discussionService.createPost({
        title: title.trim() || `Hỏi về: ${lessonTitle ?? "bài học"}`,
        content: content.trim(),
        category: "qna",
        lesson_id: lessonId,
      }),
    onSuccess: () => {
      setTitle("");
      setContent("");
      void queryClient.invalidateQueries({ queryKey: lessonQnaKeys.byLesson(lessonId) });
    },
  });

  const voteMutation = useMutation({
    mutationFn: (postId: string) => discussionService.vote(postId, "upvote"),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: lessonQnaKeys.byLesson(lessonId) });
    },
  });

  const posts: ForumPost[] = data?.posts ?? [];
  const canSubmit = content.trim().length > 0 && !askMutation.isPending;

  return (
    <div className="flex h-full flex-col">
      <div className="border-b border-border p-4">
        <Input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Tiêu đề câu hỏi (không bắt buộc)"
          aria-label="Tiêu đề câu hỏi"
          className="text-sm"
        />
        <Textarea
          value={content}
          onChange={(e) => setContent(e.target.value)}
          rows={3}
          placeholder="Bạn chưa hiểu chỗ nào?"
          aria-label="Nội dung câu hỏi"
          className="mt-2 min-h-0 text-sm"
        />
        <div className="mt-2 flex justify-end">
          <Button
            type="button"
            onClick={() => askMutation.mutate()}
            disabled={!canSubmit}
            className="h-auto gap-1.5 px-3 py-1.5 text-xs"
          >
            <Send className="h-3.5 w-3.5" aria-hidden="true" />
            {askMutation.isPending ? "Đang gửi..." : "Gửi câu hỏi"}
          </Button>
        </div>
        {askMutation.isError && (
          <p className="mt-2 text-xs text-red-500">Chưa gửi được câu hỏi. Vui lòng thử lại.</p>
        )}
      </div>

      <div className="flex-1 overflow-y-auto p-4">
        {isLoading ? (
          <div className="flex justify-center py-6">
            <Loader2 className="h-5 w-5 animate-spin text-gray-300" />
          </div>
        ) : isError ? (
          // Review vòng 1 (#16): mất mạng/lỗi thật KHÔNG còn bị nuốt thành
          // "chưa có câu hỏi nào" — hiện đúng trạng thái + nút thử lại.
          <div className="flex flex-col items-center gap-2 py-10 text-center">
            <p className="text-sm text-muted-foreground">Không tải được câu hỏi. Vui lòng thử lại.</p>
            <Button
              type="button"
              variant="outline"
              onClick={() => refetch()}
              className="h-auto px-3 py-1.5 text-xs text-muted-foreground"
            >
              Thử lại
            </Button>
          </div>
        ) : posts.length === 0 ? (
          <div className="flex flex-col items-center gap-2 py-10 text-center">
            <MessageCircleQuestion className="h-8 w-8 text-gray-200" aria-hidden="true" />
            <p className="text-sm text-muted-foreground">{LESSON_QNA_EMPTY_MESSAGE}</p>
          </div>
        ) : (
          <ul className="space-y-3">
            {posts.map((post) => (
              <li key={post.id} className="rounded-xl border border-border bg-card p-3">
                <p className="text-sm font-medium text-foreground">{post.title}</p>
                <p className="mt-1 whitespace-pre-wrap text-sm text-muted-foreground">{post.content}</p>
                <div className="mt-2 flex items-center justify-between text-xs text-muted-foreground">
                  <span>{post.author_name}</span>
                  <div className="flex items-center gap-3">
                    <span>{post.reply_count} trả lời</span>
                    <Button
                      type="button"
                      variant="ghost"
                      onClick={() => voteMutation.mutate(post.id)}
                      className="h-auto gap-1 rounded px-1 py-0.5 text-xs font-normal text-muted-foreground hover:bg-transparent hover:text-primary-600 dark:hover:text-primary-400"
                      aria-label="Hữu ích"
                    >
                      <ThumbsUp className="h-3.5 w-3.5" aria-hidden="true" />
                      {post.upvote_count}
                    </Button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

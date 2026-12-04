"use client";

import { useState } from "react";
import { Loader2, Star } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/stores/auth.store";
import { useCreateReview } from "@/hooks/queries/use-reviews";
import type { ReviewListResponse } from "@/services/review.service";
import { formatVnDate } from "@/lib/vn-datetime";
import { getInitials } from "@/lib/initials";

function Stars({ value, size = "w-4 h-4" }: { value: number; size?: string }) {
  return (
    <div className="flex items-center gap-0.5" aria-label={`${value} trên 5 sao`}>
      {[1, 2, 3, 4, 5].map((star) => (
        <Star
          key={star}
          className={cn(size, star <= Math.round(value) ? "text-yellow-400 fill-yellow-400" : "text-gray-300")}
        />
      ))}
    </div>
  );
}

function formatReviewDate(iso?: string) {
  if (!iso) return "";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : formatVnDate(d);
}

interface LessonReviewsPanelProps {
  courseId: string;
  data: ReviewListResponse | undefined;
  isLoading: boolean;
  isError: boolean;
}

/**
 * Tab "Đánh giá" trong trang học — A5, QA vòng 2 (N7).
 *
 * Trước đây tab hiện `course.total_reviews` ghi cứng từ seed (vd "318 đánh
 * giá") với danh sách rỗng và không có chỗ viết. Nay đọc số liệu + danh sách
 * THẬT từ `GET /courses/:id/reviews` và cho học viên viết đánh giá qua
 * `POST /courses/:id/reviews`.
 */
export function LessonReviewsPanel({ courseId, data, isLoading, isError }: LessonReviewsPanelProps) {
  const userId = useAuthStore((s) => s.user?.id);
  const createReview = useCreateReview(courseId);
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");

  if (isLoading) {
    return (
      <div className="flex justify-center py-8">
        <Loader2 className="w-5 h-5 animate-spin text-primary-500" />
      </div>
    );
  }
  if (isError) {
    return <p className="text-sm text-red-500 py-4">Không tải được đánh giá. Vui lòng thử lại sau.</p>;
  }

  const reviews = data?.data ?? [];
  const total = data?.total ?? 0;
  const average = Number(data?.average_rating ?? 0);
  const alreadyReviewed = !!userId && reviews.some((r) => r.user_id === userId);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (rating < 1) return;
    createReview.mutate(
      { rating, comment: comment.trim() || undefined },
      {
        onSuccess: () => {
          setRating(0);
          setComment("");
        },
      }
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-4 p-4 bg-muted/50 rounded-lg">
        {total > 0 ? (
          <div className="text-center">
            <p className="text-4xl font-bold text-foreground">{average.toFixed(1)}</p>
            <Stars value={average} />
            <p className="text-xs text-muted-foreground mt-1">{total} đánh giá</p>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">Khoá học chưa có đánh giá nào.</p>
        )}
      </div>

      {alreadyReviewed ? (
        <p className="text-sm text-muted-foreground">Bạn đã đánh giá khoá học này. Cảm ơn bạn!</p>
      ) : (
        <form onSubmit={submit} className="space-y-3 border border-border rounded-lg p-4">
          <p className="text-sm font-medium text-foreground">Viết đánh giá của bạn</p>
          {/* Chọn một sao (radio): bấm lại đúng sao đang chọn không bỏ chọn. */}
          <ToggleGroup
            type="single"
            value={rating > 0 ? String(rating) : ""}
            onValueChange={(v) => v && setRating(Number(v))}
            aria-label="Chọn số sao"
            className="justify-start gap-1"
          >
            {[1, 2, 3, 4, 5].map((star) => (
              <ToggleGroupItem
                key={star}
                value={String(star)}
                aria-label={`${star} sao`}
                className="h-auto min-w-0 p-0.5 hover:bg-transparent data-[state=on]:bg-transparent [&_svg]:size-6"
              >
                <Star
                  className={cn("w-6 h-6", star <= rating ? "text-yellow-400 fill-yellow-400" : "text-gray-300")}
                />
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
          <Textarea
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            rows={3}
            maxLength={2000}
            placeholder="Chia sẻ cảm nhận của bạn về khoá học (không bắt buộc)"
            aria-label="Nội dung đánh giá"
            className="min-h-0"
          />
          <Button type="submit" disabled={rating < 1} isLoading={createReview.isPending} loadingText="Gửi đánh giá">
            Gửi đánh giá
          </Button>
        </form>
      )}

      {reviews.map((review) => (
        <div key={review.id} className="border-b border-border pb-4 last:border-0">
          <div className="flex items-center gap-2 mb-2">
            <div className="w-8 h-8 rounded-full bg-muted flex items-center justify-center text-xs font-medium text-muted-foreground shrink-0">
              {getInitials(review.user_name)}
            </div>
            <div>
              <p className="text-sm font-medium text-foreground">{review.user_name || "Học viên"}</p>
              <div className="flex items-center gap-2">
                <Stars value={review.rating} />
                <span className="text-xs text-muted-foreground">{formatReviewDate(review.created_at)}</span>
              </div>
            </div>
          </div>
          {review.comment ? <p className="text-sm text-muted-foreground leading-relaxed">{review.comment}</p> : null}
        </div>
      ))}
    </div>
  );
}

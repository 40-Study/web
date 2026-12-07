"use client";

import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { usePreviewLessonContents } from "@/hooks/queries/use-preview-lesson-contents";
import { VideoPreviewModal } from "@/components/course/video-preview-modal";

interface CourseFreePreviewDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  courseSlug: string;
  /** Bài đã đánh dấu "Xem thử" của khoá. */
  lessonId: string | null | undefined;
}

/**
 * Nút "Xem thử miễn phí" ở trang chi tiết khoá: phát video của bài xem thử ngay trên trang, qua endpoint
 * CÔNG KHAI (khách chưa đăng nhập cũng xem được). Không đưa sang trình phát /learn vì trình phát đó chỉ
 * dành cho người đã đăng nhập (middleware chuyển khách về /login).
 */
export function CourseFreePreviewDialog({ open, onOpenChange, courseSlug, lessonId }: CourseFreePreviewDialogProps) {
  const query = usePreviewLessonContents(courseSlug, lessonId ?? "", open && !!lessonId);
  const contents = Array.isArray(query.data) ? query.data : [];
  const video = contents.find((c) => c.type === "video" && (c.video_hls_url || c.video_url));

  if (video) {
    return (
      <VideoPreviewModal
        open={open}
        onOpenChange={onOpenChange}
        previewing={{
          content: video,
          refreshContent: async () => {
            const { data } = await query.refetch();
            return (Array.isArray(data) ? data : []).find((c) => c.id === video.id);
          },
        }}
      />
    );
  }

  const message = query.isLoading
    ? null
    : query.isError
      ? "Không tải được bài xem thử. Vui lòng thử lại sau."
      : "Bài xem thử này chưa có video.";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Xem thử miễn phí</DialogTitle>
          <DialogDescription>Xem trước một bài học của khoá.</DialogDescription>
        </DialogHeader>
        {message ? (
          <p role="alert" className="text-sm text-muted-foreground">
            {message}
          </p>
        ) : (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> Đang tải bài xem thử...
          </p>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Đóng
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

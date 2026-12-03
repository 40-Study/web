"use client";
import { useQuery } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { KIND_META, artifactSummary, type TeachingArtifact } from "@/lib/open-design/project";
import { openDesignService, type TeachingOutline } from "@/services/open-design.service";

export interface SaveDestination {
  lessonID: string;
  lessonTitle: string;
  courseTitle: string;
}

/** Khi nào học viên thấy nội dung vừa lưu: ngay lập tức nếu khoá học chứa bài giảng đã xuất bản. */
export function learnerVisibilityNote(courses: TeachingOutline[] | undefined, lessonID: string) {
  const course = courses?.find((c) => c.sections?.some((s) => s.lessons?.some((l) => l.id === lessonID)));
  if (!course) return "Học viên thấy nội dung ngay nếu khoá học đã xuất bản.";
  return course.status === "published"
    ? "Khoá học này đã xuất bản: học viên sẽ thấy nội dung ngay sau khi lưu."
    : "Khoá học này chưa xuất bản: học viên chỉ thấy nội dung khi khoá học được xuất bản.";
}

/**
 * Bước duyệt cuối trước khi ghi vào khoá học: nêu rõ nội dung nào được tạo và ở bài giảng nào.
 * Không có đường nào khác ghi bản nháp của AI vào bài giảng.
 */
export function SaveToLessonConfirmDialog({
  artifact,
  destination,
  saving,
  onCancel,
  onConfirm,
}: {
  artifact: TeachingArtifact | null;
  destination: SaveDestination | null;
  saving: boolean;
  onCancel: () => void;
  onConfirm: (destination: SaveDestination) => void;
}) {
  const open = !!artifact && !!destination;
  // Cùng khoá cache với hộp chọn bài giảng, nên thường đã có sẵn dữ liệu.
  const outline = useQuery({
    queryKey: ["open-design-context"],
    queryFn: ({ signal }) => openDesignService.context(signal),
    enabled: open,
    staleTime: 60_000,
  });
  return (
    <Dialog open={open} onOpenChange={(next) => !next && !saving && onCancel()}>
      <DialogContent className="max-w-md">
        <DialogTitle>Lưu vào bài giảng?</DialogTitle>
        {artifact && destination && (
          <>
            <DialogDescription>
              Bạn đã rà soát nội dung do AI soạn? Sau khi lưu, nội dung nằm trong khoá học.{" "}
              {learnerVisibilityNote(outline.data, destination.lessonID)}
            </DialogDescription>
            <dl className="mt-3 space-y-2 rounded-lg border bg-muted/40 p-3 text-sm">
              <div>
                <dt className="text-xs text-muted-foreground">Nội dung</dt>
                <dd className="font-medium">
                  {artifact.title} · {artifactSummary(artifact)}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Lưu thành</dt>
                <dd>{KIND_META[artifact.kind].savedAs}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Bài giảng</dt>
                <dd>
                  {destination.courseTitle
                    ? `${destination.courseTitle} › ${destination.lessonTitle}`
                    : destination.lessonTitle}
                </dd>
              </div>
            </dl>
            <div className="mt-5 flex justify-end gap-2">
              <Button variant="outline" disabled={saving} onClick={onCancel}>
                Xem lại
              </Button>
              <Button disabled={saving} onClick={() => onConfirm(destination)}>
                {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Xác nhận lưu
              </Button>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

"use client";

import { StaleDataNotice } from "@/components/common/stale-data-notice";
import { Label } from "@/components/ui/label";
import { Toggle } from "@/components/ui/toggle";
import { useTagOptions } from "@/hooks/queries/use-categories";

/**
 * Ô chọn nhiều tag của khoá học (GET /tags), dùng chung form tạo và form sửa.
 * Mỗi tag là một nút bật/tắt; giá trị là danh sách id gửi trong `tag_ids` (POST/PUT /courses).
 * Tag đang gắn với khoá nhưng không nằm trong trang tag tải về vẫn hiện (từ `selectedFallback`) để
 * không bị gỡ ngầm khi lưu.
 */
export function CourseTagsField({
  value,
  onChange,
  selectedFallback = [],
}: {
  value: string[];
  onChange: (ids: string[]) => void;
  selectedFallback?: { id: string; name: string }[];
}) {
  const { data, isLoading, isError, refetch } = useTagOptions();
  const loaded = Array.isArray(data) ? data : [];
  const missing = selectedFallback.filter((t) => value.includes(t.id) && !loaded.some((l) => l.id === t.id));
  const tags = [...loaded, ...missing];

  const toggle = (id: string, on: boolean) =>
    onChange(on ? (value.includes(id) ? value : [...value, id]) : value.filter((v) => v !== id));

  return (
    <div className="space-y-2" data-testid="course-tags-field">
      <Label id="course-tags-label">Thẻ (tag)</Label>
      {/* Làm mới lỗi nhưng vẫn còn tag đã tải: báo đang hiện danh sách cũ thay vì im lặng. */}
      {isError && tags.length > 0 && <StaleDataNotice resourceLabel="danh sách thẻ" onRetry={() => refetch()} />}
      {isLoading ? (
        <p className="text-sm text-muted-foreground">Đang tải danh sách thẻ...</p>
      ) : isError && tags.length === 0 ? (
        <p role="alert" className="text-sm text-red-600">Không tải được danh sách thẻ, vui lòng tải lại trang.</p>
      ) : tags.length === 0 ? (
        <p className="text-sm text-muted-foreground">Chưa có thẻ nào. Quản trị viên có thể thêm thẻ trong mục quản lý thẻ.</p>
      ) : (
        <div role="group" aria-labelledby="course-tags-label" className="flex flex-wrap gap-2">
          {tags.map((tag) => (
            <Toggle
              key={tag.id}
              variant="outline"
              size="sm"
              className="px-3"
              pressed={value.includes(tag.id)}
              onPressedChange={(on) => toggle(tag.id, on)}
            >
              {tag.name}
            </Toggle>
          ))}
        </div>
      )}
      <p className="text-xs text-muted-foreground">Chọn các thẻ mô tả chủ đề khoá học để học viên dễ tìm thấy.</p>
    </div>
  );
}

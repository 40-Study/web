"use client";

import { useId } from "react";
import { Switch } from "@/components/ui/switch";
import { useUpdateParentPermissions } from "@/hooks/queries/use-parent-link";
import type { LinkedParent, ParentViewPermissions } from "@/services/parent-link.service";
import { Label } from "@/components/ui/label";

/** Ba quyền xem học sinh tự quyết cho từng phụ huynh; thứ tự hiển thị cố định. */
export const PARENT_VIEW_PERMISSIONS: { key: keyof ParentViewPermissions; label: string; description: string }[] = [
  {
    key: "can_view_progress",
    label: "Xem tiến độ học",
    description: "Khoá học, bài tập và mức độ hoàn thành của bạn.",
  },
  {
    key: "can_view_grades",
    label: "Xem điểm số",
    description: "Điểm bài tập, bài kiểm tra và nhận xét sau buổi học.",
  },
  {
    key: "can_view_attendance",
    label: "Xem chuyên cần",
    description: "Điểm danh và chuyên cần của bạn. Khi tắt, phụ huynh cũng không xem được thời khoá biểu tuần; buổi học sắp tới vẫn hiện.",
  },
];

/**
 * Công tắc bật/tắt từng quyền xem của MỘT phụ huynh đang liên kết (trang /settings/family của học sinh).
 * Đổi ngay trên giao diện, backend từ chối thì tự trả về trạng thái cũ (xem useUpdateParentPermissions).
 * Học sinh dưới 18 tuổi (`managed_by_parent`): quyền đang bật thì khoá, không tắt được; quyền đang tắt (dữ liệu cũ)
 * vẫn bật lại được.
 */
export function LinkedParentViewPermissions({ parent }: { parent: LinkedParent }) {
  const update = useUpdateParentPermissions();
  const baseId = useId();
  const parentName = parent.full_name || parent.username;
  // Đang gửi một thay đổi của phụ huynh này: bỏ qua lần bấm tiếp theo để hai yêu cầu không về lệch thứ
  // tự, và làm mờ công tắc + aria-disabled để người dùng thấy/nghe được là đang chờ. Không dùng `disabled`
  // thật: công tắc đang được focus mà bị vô hiệu thì người dùng bàn phím mất chỗ đứng.
  const isSaving = update.isPending;
  const managed = !!parent.managed_by_parent;

  return (
    <fieldset className="mt-3 w-full rounded-xl border border-border bg-muted/40 px-3 py-1">
      <legend className="px-1 text-xs font-medium text-muted-foreground">Quyền xem của {parentName}</legend>
      <ul className="divide-y divide-border">
        {PARENT_VIEW_PERMISSIONS.map(({ key, label, description }) => {
          const switchId = `${baseId}-${key}`;
          const descriptionId = `${switchId}-description`;
          // Khoá thật (`disabled`) vì không bao giờ đổi được, khác với lúc đang lưu.
          const locked = managed && parent[key];
          return (
            <li key={key} className="flex items-center justify-between gap-3 py-2.5">
              <div className="min-w-0">
                <Label htmlFor={switchId} className="block leading-normal cursor-pointer text-sm font-medium text-foreground">
                  {label}
                </Label>
                <p id={descriptionId} className="text-xs text-muted-foreground">
                  {description}
                </p>
              </div>
              <Switch
                id={switchId}
                className={isSaving ? "cursor-wait opacity-60" : undefined}
                checked={parent[key]}
                disabled={locked}
                aria-busy={isSaving}
                aria-disabled={isSaving}
                aria-label={`${label} - ${parentName}`}
                aria-describedby={descriptionId}
                onCheckedChange={(checked) => {
                  if (!isSaving) update.mutate({ parentId: parent.id, permissions: { [key]: checked } });
                }}
              />
            </li>
          );
        })}
      </ul>
      {managed && (
        <p className="pb-2 pt-1 text-xs text-muted-foreground" data-testid="managed-by-parent-note">
          Bạn dưới 18 tuổi nên không thể tắt quyền xem của phụ huynh.
        </p>
      )}
    </fieldset>
  );
}

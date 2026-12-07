"use client";

import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import type { McpScope } from "@/services/mcp-access.service";

/**
 * Chọn phạm vi quyền cho token / ứng dụng. Chỉ có các phạm vi của vai trò hiện tại, chia hai nhóm: quyền đọc và quyền
 * thao tác (AI chỉ chuẩn bị, mỗi lần thực hiện đều phải được bạn đồng ý; quyền thao tác không bao giờ được chọn sẵn).
 */
export function McpScopePicker({
  scopes,
  selected,
  onChange,
  idPrefix,
}: {
  scopes: McpScope[];
  selected: string[];
  onChange: (next: string[]) => void;
  idPrefix: string;
}) {
  const toggle = (id: string, on: boolean) =>
    onChange(on ? [...selected.filter((s) => s !== id), id] : selected.filter((s) => s !== id));
  const groups = [
    { key: "read", legend: "Cho phép AI đọc", items: scopes.filter((s) => !s.write) },
    {
      key: "write",
      legend: "Cho phép AI thao tác thay bạn",
      hint: "AI chỉ chuẩn bị và cho bạn xem trước; thao tác chỉ được thực hiện khi bạn đồng ý từng lần.",
      items: scopes.filter((s) => s.write),
    },
  ].filter((g) => g.items.length > 0);
  return (
    <div className="space-y-4">
      {groups.map((group) => (
        <fieldset key={group.key} className="space-y-2">
          <legend className="mb-1 text-sm font-medium text-foreground">{group.legend}</legend>
          {group.hint && <p className="text-xs text-muted-foreground">{group.hint}</p>}
          {group.items.map((scope) => {
            const id = `${idPrefix}-${scope.id}`;
            const checked = selected.includes(scope.id);
            return (
              <Label
                key={scope.id}
                htmlFor={id}
                className="flex cursor-pointer font-normal leading-normal gap-3 rounded-xl border border-border p-3 transition-colors hover:bg-muted/50 has-[[data-state=checked]]:border-primary/60 has-[[data-state=checked]]:bg-primary/5"
              >
                <Checkbox id={id} checked={checked} onCheckedChange={(v) => toggle(scope.id, v === true)} className="mt-0.5" />
                <span className="min-w-0">
                  <span className="flex flex-wrap items-center gap-2 text-sm font-medium text-foreground">
                    {scope.label}
                    {scope.write && (
                      <Badge variant="destructive" className="font-normal">
                        Thao tác
                      </Badge>
                    )}
                    {scope.sensitive && !scope.write && (
                      <Badge variant="warning" className="font-normal">
                        Nhạy cảm
                      </Badge>
                    )}
                  </span>
                  <span className="mt-0.5 block text-sm text-muted-foreground">{scope.description}</span>
                </span>
              </Label>
            );
          })}
        </fieldset>
      ))}
    </div>
  );
}

// Nhãn cố định cho mọi phạm vi (token có thể được tạo ở vai trò khác vai trò đang xem). Trùng nhãn backend mcp_scopes.go.
const SCOPE_LABELS: Record<string, string> = {
  "courses:read": "Khoá học công khai",
  "learning:read": "Việc học của tôi",
  "children:read": "Việc học của con",
  "teaching:read": "Lớp tôi dạy",
  "tuition:read": "Học phí",
  "finance:read": "Ví và doanh thu",
  "messages:send": "Gửi tin nhắn",
  "calendar:write": "Thêm lịch cá nhân",
  "children:write": "Nhắn về đánh giá buổi học của con",
  "teaching:write": "Quản lý lớp dạy",
  "schedule:write": "Sửa lịch dạy",
};

/** Nhãn tiếng Việt cho mã phạm vi (dùng trong danh sách token/ứng dụng). */
export function scopeLabel(id: string): string {
  return SCOPE_LABELS[id] ?? id;
}

"use client";

import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import type { McpScope } from "@/services/mcp-access.service";

/** Chọn phạm vi quyền cho token / ứng dụng. Chỉ có các phạm vi của vai trò hiện tại; mọi phạm vi đều chỉ đọc. */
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
  return (
    <fieldset className="space-y-2">
      <legend className="mb-1 text-sm font-medium text-foreground">Cho phép AI đọc</legend>
      {scopes.map((scope) => {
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
                {scope.sensitive && (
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
};

/** Nhãn tiếng Việt cho mã phạm vi (dùng trong danh sách token/ứng dụng). */
export function scopeLabel(id: string): string {
  return SCOPE_LABELS[id] ?? id;
}

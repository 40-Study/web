"use client";

import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

export interface PermissionMatrixItem {
  id: string;
  name: string;
  description?: string;
}

export interface PermissionMatrixGroup {
  /** Tiêu đề nhóm (legend của fieldset). */
  label: string;
  /** Tên quyền thuộc nhóm, theo thứ tự hiển thị. Tên không có trong `permissions` bị bỏ qua. */
  names: readonly string[];
}

interface PermissionMatrixProps {
  permissions: readonly PermissionMatrixItem[];
  /** Tên (name) các quyền đang tick. */
  selected: readonly string[];
  onToggle: (name: string) => void;
  /**
   * Có `groups`: chia ô theo nhóm, nhãn mỗi ô là mô tả quyền (mã quyền in nhỏ bên dưới); quyền không thuộc nhóm nào rơi
   * vào nhóm "Khác". Không có: danh sách phẳng, nhãn là mã quyền (màn vai trò hệ thống /admin/roles).
   */
  groups?: readonly PermissionMatrixGroup[];
  /** Chỉ xem: mọi ô bị khoá. */
  disabled?: boolean;
  className?: string;
}

const OTHER_GROUP_LABEL = "Khác";

/** Ô chọn quyền cho một vai trò: dùng chung cho vai trò hệ thống (/admin/roles) và vai trò tổ chức (/org/roles). */
export function PermissionMatrix({
  permissions,
  selected,
  onToggle,
  groups,
  disabled,
  className,
}: PermissionMatrixProps) {
  if (!groups) {
    return (
      <div
        className={cn(
          "max-h-32 space-y-1 overflow-auto rounded border border-border p-2",
          className
        )}
      >
        {permissions.map((perm) => (
          <Label
            key={perm.id}
            className="flex items-center gap-2 text-sm leading-normal font-normal"
          >
            <Checkbox
              checked={selected.includes(perm.name)}
              disabled={disabled}
              onCheckedChange={() => onToggle(perm.name)}
            />
            <span>{perm.name}</span>
          </Label>
        ))}
      </div>
    );
  }

  const byName = new Map(permissions.map((perm) => [perm.name, perm]));
  const grouped = new Set(groups.flatMap((group) => group.names));
  const sections = [
    ...groups.map((group) => ({
      label: group.label,
      items: group.names.flatMap((name) => byName.get(name) ?? []),
    })),
    { label: OTHER_GROUP_LABEL, items: permissions.filter((perm) => !grouped.has(perm.name)) },
  ].filter((section) => section.items.length > 0);

  return (
    <div className={cn("space-y-4", className)}>
      {sections.map((section) => (
        <fieldset key={section.label} className="space-y-2">
          <legend className="text-sm font-semibold text-foreground">{section.label}</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {section.items.map((perm) => (
              <Label
                key={perm.id}
                className="flex items-start gap-2 text-sm leading-normal font-normal"
              >
                <Checkbox
                  className="mt-0.5"
                  checked={selected.includes(perm.name)}
                  disabled={disabled}
                  onCheckedChange={() => onToggle(perm.name)}
                />
                <span className="min-w-0">
                  <span className="block text-foreground">{perm.description || perm.name}</span>
                  {perm.description && (
                    <span className="block break-all font-mono text-[11px] text-muted-foreground">
                      {perm.name}
                    </span>
                  )}
                </span>
              </Label>
            ))}
          </div>
        </fieldset>
      ))}
    </div>
  );
}

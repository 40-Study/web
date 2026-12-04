"use client";

import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useOrgBranches } from "@/hooks/queries/use-org-branches";

/** Radix SelectItem không nhận value rỗng: "chưa xếp phòng" dùng giá trị này, đổi về "" ở ranh giới. */
const NONE = "__none__";

interface OrgRoomSelectProps {
  id: string;
  /** Tổ chức của lớp; rỗng thì không hiện gì (lớp cá nhân không xếp phòng). */
  orgId?: string | null;
  /** Id phòng đang chọn; rỗng = chưa xếp. */
  value: string;
  onChange: (roomId: string) => void;
  label?: string;
  emptyLabel?: string;
  hint?: string;
}

/**
 * Ô chọn phòng học của lớp / buổi học trong tổ chức (ORG-1.6): phòng nhóm theo chi nhánh. Chỉ liệt kê phòng đang hoạt động
 * (chi nhánh đang hoạt động), cộng phòng đang được chọn dù đã ngừng hoạt động để không mất giá trị khi sửa. Không tải được
 * danh sách (không có quyền đọc, lỗi mạng) thì ẩn ô: lớp vẫn lưu được không kèm phòng; backend mới là nơi kiểm phòng.
 */
export function OrgRoomSelect({ id, orgId, value, onChange, label = "Phòng học", emptyLabel = "Chưa xếp phòng", hint }: OrgRoomSelectProps) {
  const { data: branches } = useOrgBranches(orgId ?? "");
  if (!orgId || !branches) return null;

  const groups = branches
    .map((b) => ({ ...b, rooms: b.rooms.filter((r) => (b.is_active && r.is_active) || r.id === value) }))
    .filter((b) => b.rooms.length > 0);
  if (groups.length === 0 && !value) return null;

  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Select value={value || NONE} onValueChange={(v) => onChange(v === NONE ? "" : v)}>
        <SelectTrigger id={id}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={NONE}>{emptyLabel}</SelectItem>
          {groups.map((b) => (
            <SelectGroup key={b.id}>
              <SelectLabel>{b.name}</SelectLabel>
              {b.rooms.map((r) => (
                <SelectItem key={r.id} value={r.id}>
                  {r.name}
                  {r.capacity ? ` · ${r.capacity} chỗ` : ""}
                  {!r.is_active || !b.is_active ? " (ngừng hoạt động)" : ""}
                </SelectItem>
              ))}
            </SelectGroup>
          ))}
        </SelectContent>
      </Select>
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

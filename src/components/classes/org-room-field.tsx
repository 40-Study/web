"use client";

import Link from "next/link";
import { OptionSelect, type OptionSelectItem } from "@/components/common/option-select";
import { Label } from "@/components/ui/label";
import { useOrgBranches, useOrgRooms } from "@/hooks/queries/use-org-branches";
import { useActiveOrgRole, useOrgPermissions } from "@/hooks/queries/use-org-permissions";
import { roomLabel, shortSessionRef, ROOM_BUSY_MESSAGE, type RoomBusyInfo } from "@/lib/org-rooms";

interface OrgRoomFieldProps {
  id: string;
  /** Tổ chức của lớp. */
  organizationId: string;
  /** id phòng đang chọn; "" = lựa chọn rỗng (`emptyLabel`). */
  value: string;
  onChange: (roomId: string) => void;
  /** Nhãn của lựa chọn rỗng: "Không gắn phòng" (lớp) hoặc "Dùng phòng của lớp" (buổi). */
  emptyLabel: string;
  hint: string;
  error?: string | null;
  /** Lỗi nằm ngoài ô (vd. lời báo trùng phòng): đánh dấu ô sai và trỏ aria-describedby tới phần tử có id này. */
  externalErrorId?: string;
  disabled?: boolean;
}

/**
 * Ô chọn phòng học cho lớp / buổi của tổ chức (GD1 W1d). Danh sách phòng đọc từ GET /organizations/:id/rooms, chỉ gọi được
 * khi tổ chức của lớp là tổ chức đang chọn và người dùng có quyền xem phòng (quản lý chi nhánh, xem/quản lý lớp, xếp lịch).
 * Không đọc được thì ô bị khoá kèm lời giải thích, phòng hiện tại giữ nguyên. Phòng (hoặc chi nhánh) ngưng hoạt động không
 * chọn mới được; phòng hiện tại đã ngưng / đã xoá vẫn hiện để người dùng biết và đổi.
 */
export function OrgRoomField({ id, organizationId, value, onChange, emptyLabel, hint, error, externalErrorId, disabled }: OrgRoomFieldProps) {
  const role = useActiveOrgRole();
  const sameOrg = role.orgId === organizationId;
  const rooms = useOrgRooms(organizationId, {}, { enabled: sameOrg });
  const branches = useOrgBranches(organizationId, { enabled: sameOrg });

  const unavailable = !sameOrg || rooms.isError;
  const inactiveBranches = new Set((branches.data ?? []).filter((b) => b.status === "inactive").map((b) => b.id));
  const options: OptionSelectItem[] = [{ value: "", label: emptyLabel }];
  for (const r of rooms.data ?? []) {
    const usable = r.status === "active" && !inactiveBranches.has(r.branch_id);
    if (!usable && r.id !== value) continue;
    options.push({
      value: r.id,
      label: `${r.branch_name} · ${roomLabel(r)}${usable ? "" : " (ngưng hoạt động)"}`,
      disabled: !usable,
    });
  }
  // Phòng hiện tại không có trong danh sách (đã xoá) hoặc chưa đọc được danh sách: vẫn hiện để ô không trống.
  if (value && !options.some((o) => o.value === value)) {
    options.push({ value, label: rooms.data && !unavailable ? "Phòng hiện tại (đã xoá)" : "Phòng hiện tại", disabled: true });
  }

  const hintText = unavailable
    ? sameOrg
      ? "Không tải được danh sách phòng của tổ chức (cần quyền xem lớp, xếp lịch hoặc quản lý chi nhánh). Phòng hiện tại giữ nguyên."
      : "Chọn đúng tổ chức của lớp ở vai đang dùng để đổi phòng. Phòng hiện tại giữ nguyên."
    : hint;
  const describedBy = [`${id}-hint`, error ? `${id}-error` : null, externalErrorId ?? null].filter(Boolean).join(" ");

  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>Phòng học</Label>
      <OptionSelect
        id={id}
        value={value}
        options={options}
        onValueChange={onChange}
        disabled={disabled || unavailable || rooms.isLoading}
        aria-invalid={error || externalErrorId ? true : undefined}
        aria-describedby={describedBy}
      />
      {error && (
        <p id={`${id}-error`} role="alert" className="text-xs text-red-600 dark:text-red-400">
          {error}
        </p>
      )}
      <p id={`${id}-hint`} className="text-xs text-muted-foreground">
        {hintText}
      </p>
    </div>
  );
}

/**
 * Lời báo 409 ERR_ROOM_BUSY: câu tiếng Việt, mã buổi trùng (backend chỉ trả id, không kèm chi tiết) và, khi người dùng xem
 * được lịch tổng của đúng tổ chức của lớp, lối mở lịch tổng lọc theo phòng đó (quanh `date` nếu biết).
 */
export function RoomBusyMessage({ id, organizationId, info, date }: { id?: string; organizationId: string; info: RoomBusyInfo; date?: string }) {
  const role = useActiveOrgRole();
  const { hasAny } = useOrgPermissions();
  const canViewSchedule =
    role.orgId === organizationId && (role.isOwner || hasAny(["ORG_CLASSES_VIEW", "ORG_CLASSES_MANAGE", "ORG_SCHEDULE_MANAGE"]));
  const params = new URLSearchParams();
  if (info.roomId) params.set("room_id", info.roomId);
  if (date) {
    params.set("from", date);
    params.set("to", date);
  }
  return (
    <p id={id} role="alert" className="text-sm text-red-600 dark:text-red-400">
      {ROOM_BUSY_MESSAGE}
      {info.conflictSessionId && <> Mã buổi trùng: {shortSessionRef(info.conflictSessionId)}.</>}
      {canViewSchedule && (
        <>
          {" "}
          <Link href={`/org/schedule?${params.toString()}`} className="font-medium underline underline-offset-2">
            Xem lịch tổng của phòng
          </Link>
        </>
      )}
    </p>
  );
}

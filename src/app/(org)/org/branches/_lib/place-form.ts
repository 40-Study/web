/**
 * Luật form chi nhánh / phòng học (GD1 W1d). Backend: tên bắt buộc (sau khi cắt khoảng trắng) tối đa 255, địa chỉ tối đa 500,
 * sức chứa số nguyên 1..100000. Chỉ kiểm ở máy cho đỡ một vòng gọi; backend vẫn là nơi quyết định.
 */
import { parseClassCapacity } from "@/lib/class-capacity";
import type {
  OrgBranch,
  OrgPlaceStatus,
  OrgRoom,
  UpdateOrgBranchInput,
  UpdateOrgRoomInput,
} from "@/services/org-branch.service";

export const PLACE_NAME_MAX = 255;
export const BRANCH_ADDRESS_MAX = 500;
export const ROOM_CAPACITY_MAX = 100_000;

export function validatePlaceName(name: string, kind: "branch" | "room"): string | null {
  const trimmed = name.trim();
  if (!trimmed) return kind === "branch" ? "Hãy nhập tên chi nhánh." : "Hãy nhập tên phòng.";
  if (trimmed.length > PLACE_NAME_MAX) return `Tên tối đa ${PLACE_NAME_MAX} ký tự.`;
  return null;
}

export function validateBranchAddress(address: string): string | null {
  return address.trim().length > BRANCH_ADDRESS_MAX ? `Địa chỉ tối đa ${BRANCH_ADDRESS_MAX} ký tự.` : null;
}

export type CapacityParse = { kind: "empty" } | { kind: "valid"; value: number } | { kind: "invalid" };

export function parseRoomCapacity(text: string): CapacityParse {
  const parsed = parseClassCapacity(text);
  if (parsed.kind === "valid" && parsed.value > ROOM_CAPACITY_MAX) return { kind: "invalid" };
  return parsed;
}

export const ROOM_CAPACITY_ERROR = `Nhập số nguyên từ 1 đến ${ROOM_CAPACITY_MAX.toLocaleString("vi-VN")}, hoặc để trống.`;

export interface BranchFormValues {
  name: string;
  address: string;
  status: OrgPlaceStatus;
}

export function branchInitialValues(branch: OrgBranch | null): BranchFormValues {
  return { name: branch?.name ?? "", address: branch?.address ?? "", status: branch?.status ?? "active" };
}

/** Chỉ gửi trường đã đổi; địa chỉ xoá trắng gửi `""` (backend: xoá địa chỉ). */
export function buildBranchUpdate(branch: OrgBranch, values: BranchFormValues): UpdateOrgBranchInput {
  const out: UpdateOrgBranchInput = {};
  if (values.name.trim() !== branch.name) out.name = values.name.trim();
  if (values.address.trim() !== (branch.address ?? "")) out.address = values.address.trim();
  if (values.status !== branch.status) out.status = values.status;
  return out;
}

export interface RoomFormValues {
  branchId: string;
  name: string;
  capacity: string;
  status: OrgPlaceStatus;
}

export function roomInitialValues(room: OrgRoom | null, branchId = ""): RoomFormValues {
  return {
    branchId: room?.branch_id ?? branchId,
    name: room?.name ?? "",
    capacity: room?.capacity ? String(room.capacity) : "",
    status: room?.status ?? "active",
  };
}

/** Chỉ gửi trường đã đổi; sức chứa xoá trắng gửi `clear_capacity: true` (null không xoá được ở backend). */
export function buildRoomUpdate(room: OrgRoom, values: RoomFormValues): UpdateOrgRoomInput {
  const out: UpdateOrgRoomInput = {};
  if (values.branchId !== room.branch_id) out.branch_id = values.branchId;
  if (values.name.trim() !== room.name) out.name = values.name.trim();
  const capacity = parseRoomCapacity(values.capacity);
  if (capacity.kind === "valid" && capacity.value !== room.capacity) out.capacity = capacity.value;
  if (capacity.kind === "empty" && room.capacity) out.clear_capacity = true;
  if (values.status !== room.status) out.status = values.status;
  return out;
}

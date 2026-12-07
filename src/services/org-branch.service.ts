/**
 * Chi nhánh, phòng học và lịch tổng của tổ chức (GD1 W1d; backend GD1 B1d, API_DOCUMENTATION.md §3d). Mọi lời gọi qua
 * `businessRequest` để giữ `code` của 400/403/404/409 (ERR_BRANCH_NAME_TAKEN, ERR_ROOM_IN_USE, PLATFORM_FEE_EXPIRED...).
 */

import { businessRequest } from "./business-request";

export type OrgPlaceStatus = "active" | "inactive";

export interface OrgBranch {
  id: string;
  organization_id: string;
  name: string;
  address?: string;
  status: OrgPlaceStatus;
  room_count: number;
  created_at: string;
  updated_at: string;
}

export interface OrgRoom {
  id: string;
  organization_id: string;
  branch_id: string;
  branch_name: string;
  name: string;
  capacity?: number;
  status: OrgPlaceStatus;
  created_at: string;
  updated_at: string;
}

export interface CreateOrgBranchInput {
  name: string;
  address?: string;
  status?: OrgPlaceStatus;
}

/** `address: ""` = xoá địa chỉ. */
export type UpdateOrgBranchInput = Partial<CreateOrgBranchInput>;

export interface CreateOrgRoomInput {
  branch_id: string;
  name: string;
  capacity?: number;
  status?: OrgPlaceStatus;
}

/** `capacity: null` trong JSON không xoá được sức chứa: dùng `clear_capacity: true`. */
export interface UpdateOrgRoomInput {
  branch_id?: string;
  name?: string;
  capacity?: number;
  clear_capacity?: boolean;
  status?: OrgPlaceStatus;
}

export interface OrgRoomFilter {
  branch_id?: string;
  status?: OrgPlaceStatus | "";
  keyword?: string;
}

export interface OrgScheduleQuery {
  /** YYYY-MM-DD, `from` ≤ `to`, tối đa 62 ngày. */
  from: string;
  to: string;
  branch_id?: string;
  room_id?: string;
  teacher_id?: string;
}

export interface OrgScheduleRoom {
  id: string;
  name: string;
  capacity?: number;
  branch_id?: string;
  branch_name?: string;
  /** "session": phòng riêng của buổi; "class": phòng mặc định của lớp. */
  source: "session" | "class";
  deleted?: boolean;
}

export interface OrgScheduleTeacher {
  id: string;
  name: string;
  role: "primary" | "assistant" | "substitute" | string;
  /** Giảng viên đã được duyệt nghỉ buổi này và buổi chưa có người dạy thay. */
  absent?: boolean;
}

export interface OrgScheduleTeacherConflict {
  teacher_id: string;
  /** Buổi của chính tổ chức. */
  session_ids: string[];
  /** Buổi ở tổ chức khác hoặc lớp cá nhân: chỉ có id, không lộ chi tiết. */
  other_org_session_ids: string[];
}

export interface OrgScheduleEntry {
  session_id: string;
  class_id: string;
  class_name: string;
  course_name?: string;
  session_number: number;
  date: string;
  day_of_week: number;
  start_time: string;
  end_time: string;
  status: string;
  topic?: string;
  substitute_teacher_id?: string;
  room: OrgScheduleRoom | null;
  teachers: OrgScheduleTeacher[];
  /** Có giảng viên của buổi đã được duyệt nghỉ mà chưa có người dạy thay. */
  teacher_absent?: boolean;
  has_conflict: boolean;
  conflicts: { room: string[]; teacher: OrgScheduleTeacherConflict[] };
}

export interface OrgSchedule {
  from: string;
  to: string;
  conflict_count: number;
  entries: OrgScheduleEntry[];
}

function compact(params: Record<string, string | undefined>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(params)) if (value) out[key] = value;
  return out;
}

const base = (orgId: string) => `/organizations/${orgId}`;

export const orgBranchService = {
  listBranches: (orgId: string, filter: { status?: OrgPlaceStatus | ""; keyword?: string } = {}) =>
    businessRequest<OrgBranch[]>({ method: "GET", url: `${base(orgId)}/branches`, params: compact(filter) }).then((r) => r ?? []),

  createBranch: (orgId: string, input: CreateOrgBranchInput) =>
    businessRequest<OrgBranch>({ method: "POST", url: `${base(orgId)}/branches`, data: input }),

  updateBranch: (orgId: string, branchId: string, input: UpdateOrgBranchInput) =>
    businessRequest<OrgBranch>({ method: "PUT", url: `${base(orgId)}/branches/${branchId}`, data: input }),

  deleteBranch: (orgId: string, branchId: string) =>
    businessRequest<unknown>({ method: "DELETE", url: `${base(orgId)}/branches/${branchId}` }),

  listRooms: (orgId: string, filter: OrgRoomFilter = {}) =>
    businessRequest<OrgRoom[]>({
      method: "GET",
      url: `${base(orgId)}/rooms`,
      params: compact({ branch_id: filter.branch_id, status: filter.status || undefined, keyword: filter.keyword?.trim() }),
    }).then((r) => r ?? []),

  createRoom: (orgId: string, input: CreateOrgRoomInput) =>
    businessRequest<OrgRoom>({ method: "POST", url: `${base(orgId)}/rooms`, data: input }),

  updateRoom: (orgId: string, roomId: string, input: UpdateOrgRoomInput) =>
    businessRequest<OrgRoom>({ method: "PUT", url: `${base(orgId)}/rooms/${roomId}`, data: input }),

  deleteRoom: (orgId: string, roomId: string) =>
    businessRequest<unknown>({ method: "DELETE", url: `${base(orgId)}/rooms/${roomId}` }),

  getSchedule: (orgId: string, query: OrgScheduleQuery) =>
    businessRequest<OrgSchedule>({
      method: "GET",
      url: `${base(orgId)}/schedule`,
      params: compact({ ...query }),
    }).then((r) => ({ ...r, entries: r.entries ?? [] })),
};

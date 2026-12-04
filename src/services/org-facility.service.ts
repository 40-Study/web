/**
 * Chi nhánh, phòng học và lịch tổng của tổ chức (ORG-1.6, ORG-1.7).
 * Endpoints: /organizations/:orgId/branches, /organizations/:orgId/rooms/:roomId, /organizations/:orgId/schedule
 */

import { api } from "@/lib/api-client";
import type { TimetableEntry } from "@/types/class-schedule";

type R<T> = { message: string; data: T };

export interface OrgRoom {
  id: string;
  organization_id: string;
  branch_id: string;
  name: string;
  capacity?: number;
  is_active: boolean;
}

/** Chi nhánh kèm các phòng (GET trả cả cây một lần). */
export interface OrgBranch {
  id: string;
  organization_id: string;
  name: string;
  address?: string;
  is_active: boolean;
  rooms: OrgRoom[];
}

export interface OrgBranchInput {
  name: string;
  address?: string;
  is_active?: boolean;
}

export interface OrgRoomInput {
  name: string;
  /** 0 hoặc bỏ trống = không giới hạn sức chứa. */
  capacity?: number;
  is_active?: boolean;
}

/** Một buổi trong lịch tổng: cùng trường với mục buổi của /me/timetable (vẽ bằng cùng bộ dựng lịch) cộng người dạy / phòng. */
export interface OrgScheduleEntry extends TimetableEntry {
  session_id: string;
  date: string;
  teacher_id?: string;
  is_substitute: boolean;
  room_id?: string;
  branch_id?: string;
  branch_name?: string;
  /** Buổi nằm trong ít nhất một xung đột của `conflicts`. */
  has_conflict: boolean;
}

export interface OrgScheduleConflictSession {
  session_id: string;
  class_id: string;
  class_name: string;
  start_time: string;
  end_time: string;
}

/** Hai buổi chồng giờ cùng giảng viên (`teacher`) hoặc cùng phòng (`room`). Chỉ là cảnh báo. */
export interface OrgScheduleConflict {
  type: "teacher" | "room";
  date: string;
  resource_id: string;
  resource_name: string;
  sessions: [OrgScheduleConflictSession, OrgScheduleConflictSession];
}

export interface OrgSchedule {
  from: string;
  to: string;
  entries: OrgScheduleEntry[];
  conflicts: OrgScheduleConflict[];
}

export interface OrgScheduleParams {
  from: string;
  to: string;
  teacher_id?: string;
  room_id?: string;
  branch_id?: string;
  class_id?: string;
}

/** Giảng viên là thành viên active của tổ chức (không có email). */
export interface OrgTeacher {
  id: string;
  user_name: string;
  full_name?: string;
}

export const orgFacilityService = {
  /** GET /organizations/:orgId/branches */
  listBranches: (orgId: string) =>
    api.get<R<OrgBranch[]>>(`/organizations/${orgId}/branches`).then((r) => r.data.data ?? []),

  /** POST /organizations/:orgId/branches */
  createBranch: (orgId: string, data: OrgBranchInput) =>
    api.post<R<OrgBranch>>(`/organizations/${orgId}/branches`, data).then((r) => r.data.data),

  /** PUT /organizations/:orgId/branches/:branchId — address "" xoá địa chỉ. */
  updateBranch: (orgId: string, branchId: string, data: Partial<OrgBranchInput>) =>
    api.put<R<OrgBranch>>(`/organizations/${orgId}/branches/${branchId}`, data).then((r) => r.data.data),

  /** DELETE /organizations/:orgId/branches/:branchId — 409 BRANCH_HAS_ROOMS khi còn phòng. */
  deleteBranch: (orgId: string, branchId: string) =>
    api.delete<R<null>>(`/organizations/${orgId}/branches/${branchId}`).then((r) => r.data),

  /** POST /organizations/:orgId/branches/:branchId/rooms */
  createRoom: (orgId: string, branchId: string, data: OrgRoomInput) =>
    api.post<R<OrgRoom>>(`/organizations/${orgId}/branches/${branchId}/rooms`, data).then((r) => r.data.data),

  /** PUT /organizations/:orgId/rooms/:roomId */
  updateRoom: (orgId: string, roomId: string, data: Partial<OrgRoomInput>) =>
    api.put<R<OrgRoom>>(`/organizations/${orgId}/rooms/${roomId}`, data).then((r) => r.data.data),

  /** DELETE /organizations/:orgId/rooms/:roomId — 409 ROOM_IN_USE khi lớp hoặc buổi học đang dùng. */
  deleteRoom: (orgId: string, roomId: string) =>
    api.delete<R<null>>(`/organizations/${orgId}/rooms/${roomId}`).then((r) => r.data),

  /** GET /organizations/:orgId/schedule — buổi chưa huỷ của mọi lớp trong tổ chức (tối đa 120 ngày) kèm xung đột. */
  getSchedule: (orgId: string, params: OrgScheduleParams) =>
    api
      .get<R<OrgSchedule>>(`/organizations/${orgId}/schedule`, { params })
      .then((r) => ({ ...r.data.data, entries: r.data.data.entries ?? [], conflicts: r.data.data.conflicts ?? [] })),

  /** GET /organizations/:orgId/teachers?keyword= — giảng viên của tổ chức (bộ lọc lịch, ô chọn người dạy thay). */
  listTeachers: (orgId: string, keyword?: string) =>
    api
      .get<R<{ teachers: OrgTeacher[] }>>(`/organizations/${orgId}/teachers`, { params: keyword ? { keyword } : undefined })
      .then((r) => r.data.data.teachers ?? []),
};

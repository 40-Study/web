/**
 * Khoá query chi nhánh / phòng / lịch tổng của tổ chức (GD1 W1d). Tách riêng, không import gì, để hook buổi học / lớp làm mới
 * lịch tổng mà không kéo theo cả module chi nhánh.
 */
import type { OrgRoomFilter, OrgScheduleQuery } from "@/services/org-branch.service";

export const orgBranchKeys = {
  all: ["org-branches"] as const,
  branches: (orgId: string) => [...orgBranchKeys.all, "branches", orgId] as const,
  rooms: (orgId: string, filter: OrgRoomFilter = {}) => [...orgBranchKeys.all, "rooms", orgId, filter] as const,
  /** Mọi lịch tổng (mọi tổ chức, mọi bộ lọc): làm mới sau khi đổi phòng của lớp hay tạo/sửa/huỷ/sinh buổi. */
  scheduleAll: () => [...orgBranchKeys.all, "schedule"] as const,
  schedule: (orgId: string, query: OrgScheduleQuery) => [...orgBranchKeys.all, "schedule", orgId, query] as const,
};

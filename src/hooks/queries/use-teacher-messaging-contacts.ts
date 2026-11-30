import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { teacherContactsService, type TeacherContactsParams } from "@/services/teacher-contacts.service";

export const TEACHER_CONTACTS_LIMIT = 500;
const STALE_TIME_MS = 5 * 60 * 1000;

/**
 * Danh bạ nhắn tin của giáo viên. `enabled` phải là `false` khi vai đang dùng không phải TEACHER
 * (học viên/phụ huynh gọi sẽ nhận 403).
 */
export function useTeacherMessagingContacts(params: TeacherContactsParams, enabled = true) {
  return useQuery({
    queryKey: ["teacher-contacts", params] as const,
    queryFn: () => teacherContactsService.getContacts(params),
    staleTime: STALE_TIME_MS,
    enabled,
    placeholderData: keepPreviousData,
  });
}

/** Tham số dùng chung để hộp "Tin nhắn mới", nhãn vai trò và nút "Nhắn phụ huynh" cùng một cache. */
export const BASE_TEACHER_CONTACTS_PARAMS: TeacherContactsParams = { limit: TEACHER_CONTACTS_LIMIT };

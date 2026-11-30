"use client";

import { ChevronDown, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { parentsOfStudent } from "@/app/(app)/messages/teacher-contact-groups";
import {
  BASE_TEACHER_CONTACTS_PARAMS,
  useTeacherMessagingContacts,
} from "@/hooks/queries/use-teacher-messaging-contacts";
import { PARENT_FORBIDDEN_MESSAGE } from "@/lib/teacher-messaging-copy";
import { MessageUserButton } from "./message-user-button";

/**
 * "Nhắn phụ huynh" ở hồ sơ học viên (khu giáo viên). Phụ huynh lấy từ danh bạ `/teachers/me/contacts`
 * (đã chỉ gồm người liên kết còn hiệu lực và cho phép giáo viên liên hệ), bỏ người đã chặn.
 * Đang tải: chưa vẽ gì. Lỗi tải: nút vô hiệu kèm dòng báo, không ẩn lặng lẽ. Không có ai liên hệ được thì ẩn nút;
 * một người thì nhắn thẳng; nhiều người thì mở danh sách chọn.
 */
export function MessageParentButton({ studentUserId }: { studentUserId: string }) {
  const { data, isError } = useTeacherMessagingContacts(BASE_TEACHER_CONTACTS_PARAMS);

  if (!data) {
    return isError ? (
      <Button type="button" variant="outline" size="sm" disabled title="Không tải được danh bạ phụ huynh">
        <Users className="mr-1.5 h-4 w-4" aria-hidden="true" />
        Nhắn phụ huynh
        <span className="sr-only"> (không tải được danh bạ)</span>
      </Button>
    ) : null;
  }

  const parents = parentsOfStudent(data.contacts, studentUserId).filter((p) => !p.is_blocked);
  if (parents.length === 0) return null;
  if (parents.length === 1) {
    return (
      <MessageUserButton
        userId={parents[0].user_id}
        name={parents[0].name}
        variant="button"
        label="Nhắn phụ huynh"
        forbiddenMessage={PARENT_FORBIDDEN_MESSAGE}
      />
    );
  }
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button type="button" variant="outline" size="sm">
          <Users className="mr-1.5 h-4 w-4" aria-hidden="true" />
          Nhắn phụ huynh
          <ChevronDown className="ml-1.5 h-4 w-4" aria-hidden="true" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-60 space-y-1 p-2">
        {parents.map((p) => (
          <MessageUserButton
            key={p.user_id}
            userId={p.user_id}
            name={p.name}
            variant="button"
            label={p.name}
            forbiddenMessage={PARENT_FORBIDDEN_MESSAGE}
          />
        ))}
      </PopoverContent>
    </Popover>
  );
}

/**
 * Loại bài (code / trắc nghiệm / tự luận) của một bài đã tạo, và cấu hình cho bài về nhà / dự án không phải code.
 *
 * Backend `kind` suy từ `language` (`json` / `text`), còn bài tạo ở phòng live và ở trang Bài tập để `language` rỗng và khai loại
 * trong `starter_code` JSON (cùng quy ước với màn làm bài của học viên). Bản backend cũ chưa đọc `starter_code` sẽ trả `code` cho
 * các bài đó, nên màn sửa đề đối chiếu cả hai nguồn: chỉ coi là code khi không nơi nào khai trắc nghiệm / tự luận.
 */
import type { AssignmentKind } from "@/services/assignment-manage.service";
import { exerciseKindOf } from "@/app/(live)/rooms/[roomName]/tabs/exercise-panel-edit-helpers";

/**
 * Bài về nhà / dự án giao từ trang Bài tập không có máy chấm: học viên nộp bài viết, giảng viên chấm tay. Lưu như bài tự luận
 * của phòng live (`language` rỗng, loại nằm trong starter_code), để mọi màn nhận ra đây không phải bài code.
 */
export const NON_CODE_ASSIGNMENT_STARTER_CODE = JSON.stringify({ type: "essay" });

export function resolveAssignmentKind(kind: AssignmentKind, starterCode: string | undefined | null): AssignmentKind {
  if (kind !== "code") return kind;
  return exerciseKindOf(starterCode);
}

import { CLASS_PICKER_SECTION_ID } from "./course-class-section";

export const CLASS_PICK_REASON_ID = "class-pick-reason";
export const CLASS_LIST_PENDING_TEXT = "Đang tải danh sách lớp…";

/**
 * Lý do các nút mua đang khoá. Các nút trỏ `aria-describedby` tới đây.
 * `pending`: còn đang tải danh sách lớp (chưa biết có phải chọn lớp không); mặc định: chưa chọn lớp.
 */
export function ClassPickReason({ pending = false }: { pending?: boolean }) {
  return (
    <p id={CLASS_PICK_REASON_ID} className="mb-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
      {pending ? (
        CLASS_LIST_PENDING_TEXT
      ) : (
        <>
          Chọn một lớp ở mục{" "}
          <a href={`#${CLASS_PICKER_SECTION_ID}`} className="font-medium underline">
            Lớp học &amp; lịch học
          </a>{" "}
          để tiếp tục.
        </>
      )}
    </p>
  );
}

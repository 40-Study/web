import { CLASS_PICKER_SECTION_ID } from "./course-class-section";

export const CLASS_PICK_REASON_ID = "class-pick-reason";

/** Lý do các nút mua đang khoá: chưa chọn lớp. Các nút trỏ `aria-describedby` tới đây. */
export function ClassPickReason() {
  return (
    <p id={CLASS_PICK_REASON_ID} className="mb-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
      Chọn một lớp ở mục{" "}
      <a href={`#${CLASS_PICKER_SECTION_ID}`} className="font-medium underline">
        Lớp học &amp; lịch học
      </a>{" "}
      để tiếp tục.
    </p>
  );
}

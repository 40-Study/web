import { CLASS_PICKER_SECTION_ID } from "./course-class-section";

/**
 * Đưa người mua tới mục "Lớp học & lịch học": cuộn tới và đặt tiêu điểm vào radio đầu tiên còn chọn được
 * (không có thì vào chính mục). Dùng cho nút "Chọn lớp" ở thanh mua mobile, nơi lý do khoá nút nằm ngoài màn hình.
 */
export function focusClassPicker(): void {
  const section = document.getElementById(CLASS_PICKER_SECTION_ID);
  if (!section) return;
  section.scrollIntoView?.({ behavior: "smooth", block: "start" });
  const firstRadio = section.querySelector<HTMLInputElement>('input[type="radio"]:not(:disabled)');
  (firstRadio ?? section).focus({ preventScroll: true });
}

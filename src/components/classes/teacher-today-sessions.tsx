/**
 * Tên cũ của khối "Hôm nay" khu giảng viên. Component đã chuyển ra `@/components/common/today-sessions` để khu học viên
 * dùng chung; giữ file này để các trang giảng viên không phải đổi import.
 */
export {
  TodaySessions as TeacherTodaySessions,
  type TodaySessionItem,
  type TodaySessionsProps as TeacherTodaySessionsProps,
} from "@/components/common/today-sessions";

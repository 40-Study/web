/** AI Studio của giảng viên: trang không có Header chung, thanh trên nằm trong chính Studio. */
export function isTeacherStudioPath(pathname: string): boolean {
  return pathname === "/teacher/ai" || pathname.startsWith("/teacher/ai/");
}

import { TEACHER_MENU_ITEMS } from "@/components/layout/teacher-menu";
import { areaMetadata } from "@/lib/area-metadata";

export { default } from "@/components/layout/passthrough-layout";
export const metadata = areaMetadata(
  TEACHER_MENU_ITEMS,
  "/teacher/timesheets",
  "Bảng công của tôi"
);

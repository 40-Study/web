import type { Metadata } from "next";
import { sectionTitle } from "@/lib/page-metadata";

export { default } from "@/components/layout/passthrough-layout";

// Mục "Nhật ký hoạt động" chưa có trong orgMenu (menu thuộc nhánh W0a). Khi mục được mở, đổi sang
// areaMetadata(orgMenu, "/org/audit-logs") như các trang /org khác.
export const metadata: Metadata = { title: sectionTitle("Nhật ký hoạt động") };

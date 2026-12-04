import type { Metadata } from "next";
import { sectionTitle } from "@/lib/page-metadata";

export { default } from "@/components/layout/passthrough-layout";

// Mục "Vai trò" chưa có trong orgMenu (khai báo ẩn ở nhánh W0a). Khi mục được mở, đổi sang
// areaMetadata(orgMenu, "/org/roles") như các trang /org khác.
export const metadata: Metadata = { title: sectionTitle("Vai trò") };

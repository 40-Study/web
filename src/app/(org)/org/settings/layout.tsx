import type { Metadata } from "next";
import { sectionTitle } from "@/lib/page-metadata";

export { default } from "@/components/layout/passthrough-layout";

// Mục "Cài đặt tổ chức" chưa có trong orgMenu (nhánh W0a sở hữu lib/org-menu.ts). Khi mục được thêm, đổi sang
// areaMetadata(orgMenu, "/org/settings") như các trang /org khác.
export const metadata: Metadata = { title: sectionTitle("Cài đặt tổ chức") };

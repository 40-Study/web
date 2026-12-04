import { orgMenu } from "@/lib/org-menu";
import { areaMetadata } from "@/lib/area-metadata";

export { default } from "@/components/layout/passthrough-layout";

// Tiêu đề tab riêng, lấy từ mục menu (xem lib/area-metadata.ts).
export const metadata = areaMetadata(orgMenu, "/org/leave-requests");

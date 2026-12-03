import { adminMenu } from "@/lib/admin-menu";
import { areaMetadata } from "@/lib/area-metadata";

export { default } from "@/components/layout/passthrough-layout";

export const metadata = areaMetadata(adminMenu, "/admin/platform-fee");

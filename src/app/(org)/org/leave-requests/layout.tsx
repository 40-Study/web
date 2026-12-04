import { orgMenu } from "@/lib/org-menu";
import { areaMetadata } from "@/lib/area-metadata";

export { default } from "@/components/layout/passthrough-layout";

export const metadata = areaMetadata(orgMenu, "/org/leave-requests");

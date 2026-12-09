import { areaMetadata } from "@/lib/area-metadata";
import { orgMenu } from "@/lib/org-menu";

export { default } from "@/components/layout/passthrough-layout";
export const metadata = areaMetadata(orgMenu, "/org/timesheets");

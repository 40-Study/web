import type { Metadata } from "next";
import { sectionTitle } from "@/lib/page-metadata";

export { default } from "@/components/layout/passthrough-layout";

export const metadata: Metadata = { title: sectionTitle("Nhận quyền sở hữu tổ chức") };

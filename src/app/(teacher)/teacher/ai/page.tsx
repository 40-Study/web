import type { Metadata } from "next";
import { OpenDesignWorkspace } from "@/components/open-design/workspace";
import { StudioHeaderActions } from "@/components/layout/studio-header-actions";
import { PlatformFeeLockGuard } from "@/components/platform-fee/platform-fee-lock-guard";

export const metadata: Metadata = { title: "Trợ lý AI", robots: { index: false, follow: false } };
/** Khung giảng viên không vẽ Header chung ở trang này: Studio tự đặt hành động và banner phí sàn vào thanh trên. */
export default function AIStudioPage() {
  return <OpenDesignWorkspace topBarActions={<StudioHeaderActions />} banner={<PlatformFeeLockGuard feeHref="/teacher/platform-fee" />} />;
}

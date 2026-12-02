import type { Metadata } from "next";
import { OpenDesignWorkspace } from "@/components/open-design/workspace";

export const metadata: Metadata = { title: "Trợ lý AI", robots: { index: false, follow: false } };
export default function AIStudioPage() {
  return <OpenDesignWorkspace />;
}

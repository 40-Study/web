import type { Metadata } from "next";
import { sectionTitle } from "@/lib/page-metadata";

// Tiêu đề tab; `page.tsx` là client component nên metadata đặt ở layout passthrough (cùng mẫu với /my-grades).
export const metadata: Metadata = { title: sectionTitle("Nhận xét buổi học") };

export default function Layout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}

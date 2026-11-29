import type { Metadata } from "next";
import { sectionTitle } from "@/lib/page-metadata";

// `page.tsx` là client component nên metadata đặt ở layout passthrough (cùng cách /coins, /my-attendance).
export const metadata: Metadata = { title: sectionTitle("Ví chi tiêu") };

export default function Layout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}

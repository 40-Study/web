"use client";

import Link from "next/link";
import { Loader2 } from "lucide-react";
import type { Child } from "@/services/auth.service";

/** Chọn con khi phụ huynh mua khoá từ trang khoá học (danh sách con đã liên kết, GET /me/children). */
export function ChildPicker({
  id,
  loading,
  childList,
  value,
  onChange,
}: {
  id: string;
  loading: boolean;
  childList: Child[];
  value: string;
  onChange: (id: string) => void;
}) {
  if (loading) {
    return (
      <p className="flex items-center gap-2 text-sm text-muted-foreground" role="status">
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Đang tải danh sách con…
      </p>
    );
  }
  if (childList.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        Bạn chưa liên kết với tài khoản của con. Hãy liên kết trong mục{" "}
        <Link href="/settings/family" className="font-medium underline">
          Gia đình
        </Link>
        .
      </p>
    );
  }
  return (
    <label htmlFor={id} className="block space-y-1 text-sm font-medium text-foreground">
      Mua cho
      <select
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-md border bg-card px-3 py-2 text-sm font-normal dark:border-gray-700"
      >
        <option value="" disabled>
          Chọn con
        </option>
        {childList.map((c) => (
          <option key={c.id} value={c.id}>
            {c.full_name || c.username}
          </option>
        ))}
      </select>
    </label>
  );
}

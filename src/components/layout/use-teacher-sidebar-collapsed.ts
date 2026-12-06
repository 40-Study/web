"use client";

import { useCallback, useEffect, useState } from "react";
import { isTeacherStudioPath } from "./teacher-studio-route";

/**
 * Thu gọn / mở rộng sidebar giảng viên. Hai phạm vi nhớ riêng: AI Studio (`/teacher/ai`) mặc định thu gọn để chat và
 * panel kết quả chiếm gần hết chiều ngang; các trang giảng viên khác mặc định mở. Lựa chọn của người dùng được nhớ ở
 * localStorage (try/catch: chế độ riêng tư hoặc đầy bộ nhớ thì chỉ mất việc ghi nhớ, không lỗi).
 */
export type TeacherSidebarScope = "studio" | "default";

const STORAGE_KEY: Record<TeacherSidebarScope, string> = {
  studio: "teacher-sidebar-collapsed:studio",
  default: "teacher-sidebar-collapsed:default",
};
const DEFAULT_COLLAPSED: Record<TeacherSidebarScope, boolean> = { studio: true, default: false };
const SCOPES = Object.keys(STORAGE_KEY) as TeacherSidebarScope[];

export function teacherSidebarScope(pathname: string): TeacherSidebarScope {
  return isTeacherStudioPath(pathname) ? "studio" : "default";
}

function readStored(scope: TeacherSidebarScope): boolean {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY[scope]);
    return raw === null ? DEFAULT_COLLAPSED[scope] : raw === "1";
  } catch {
    return DEFAULT_COLLAPSED[scope];
  }
}

function writeStored(scope: TeacherSidebarScope, collapsed: boolean) {
  try {
    window.localStorage.setItem(STORAGE_KEY[scope], collapsed ? "1" : "0");
  } catch {
    // Không ghi nhớ được thì giữ trạng thái trong phiên hiện tại.
  }
}

export function useTeacherSidebarCollapsed(pathname: string): { collapsed: boolean; toggle: () => void; animate: boolean } {
  const scope = teacherSidebarScope(pathname);
  // Lần render đầu dùng giá trị mặc định (khớp HTML từ máy chủ); đọc localStorage sau khi gắn vào trang.
  const [prefs, setPrefs] = useState<Record<TeacherSidebarScope, boolean>>(DEFAULT_COLLAPSED);
  // Chuyển động chỉ bật sau khi đã áp dụng giá trị đã nhớ và vẽ xong, để tải lại trang không thấy thanh trượt từ mặc định.
  const [animate, setAnimate] = useState(false);
  useEffect(() => {
    setPrefs(Object.fromEntries(SCOPES.map((s) => [s, readStored(s)])) as Record<TeacherSidebarScope, boolean>);
    let inner = 0;
    const outer = requestAnimationFrame(() => {
      inner = requestAnimationFrame(() => setAnimate(true));
    });
    return () => {
      cancelAnimationFrame(outer);
      cancelAnimationFrame(inner);
    };
  }, []);
  const collapsed = prefs[scope];
  const toggle = useCallback(() => {
    writeStored(scope, !collapsed);
    setPrefs((current) => ({ ...current, [scope]: !collapsed }));
  }, [scope, collapsed]);
  return { collapsed, toggle, animate };
}

"use client";

import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { ToolItem } from "./room-tool-items";

/**
 * Thanh công cụ: mỗi nút có biểu tượng + nhãn ngắn luôn hiện, vùng chạm 44px, trạng thái mở thể hiện bằng
 * `aria-pressed` (kèm màu nhấn) và viền focus rõ khi điều hướng bằng bàn phím. Desktop xếp dọc bên phải,
 * mobile thành một dải cuộn ngang phía trên thanh hành động.
 */
export function RoomToolRail({ items, children }: { items: ToolItem[]; children?: ReactNode }) {
  return (
    <nav className="rl-rail" aria-label="Công cụ lớp học" data-testid="tool-rail">
      {items
        .filter((item) => item.show)
        .map((item) => (
          <Button
            key={item.id}
            type="button"
            variant="ghost"
            className="rl-tool h-auto"
            onClick={item.onClick}
            title={item.title}
            aria-label={item.title}
            aria-pressed={item.active}
            data-tool={item.id}
          >
            {item.icon}
            <span className="rl-tool__label">{item.label}</span>
            {item.badge !== undefined && <Badge variant="destructive" className="rl-badge">{item.badge}</Badge>}
          </Button>
        ))}
      <div className="rl-rail__divider" aria-hidden="true" />
      {children}
    </nav>
  );
}

"use client";

import { useState } from "react";
import { Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ParentBuyForChildDialog, type BuyForChildCourse } from "@/components/parent/parent-buy-for-child-dialog";
import { useSwitchRole } from "@/hooks/queries/use-auth";
import { normalizeRole } from "@/lib/routes";
import { isSelectableRole } from "@/lib/role-resolution";
import { useAuthStore } from "@/stores/auth.store";

/**
 * Thay các nút mua khi vai ĐANG CHỌN là Phụ huynh. Phụ huynh không tự học (backend vẫn 403 ERR_PARENT_CANNOT_PURCHASE ở
 * /orders, /cart) nhưng mua được cho con đã liên kết: "Mua cho con" mở hộp chọn con + lớp, đơn thuộc về con.
 * Người có cả vai Học viên vẫn được chỉ đường chuyển vai để tự mua.
 */
export function ParentBuyForChildPanel({ course }: { course: BuyForChildCourse }) {
  const studentRole = useAuthStore((s) =>
    (s.roles ?? []).find((r) => isSelectableRole(r) && normalizeRole(r.role_name) === "STUDENT")
  );
  const switchRole = useSwitchRole();
  const [open, setOpen] = useState(false);

  return (
    <div data-testid="parent-buy-for-child" className="space-y-2.5">
      <Button size="lg" className="w-full gap-2 bg-primary-600 text-white hover:bg-primary-700" onClick={() => setOpen(true)}>
        <Users className="h-4 w-4" aria-hidden />
        Mua cho con
      </Button>
      <p className="text-sm text-muted-foreground dark:text-slate-300">
        Khoá học được ghi danh vào tài khoản của con. Tài khoản Phụ huynh không tự đăng ký học.
      </p>
      {studentRole && (
        <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground dark:text-slate-300">
          Muốn tự học?
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="rounded-xl"
            disabled={switchRole.isPending}
            onClick={() =>
              switchRole.mutate({
                role_id: studentRole.id,
                role_type: studentRole.type,
                organization_id: studentRole.organization_id || undefined,
              })
            }
          >
            Chuyển vai trò
          </Button>
        </p>
      )}
      <ParentBuyForChildDialog open={open} onOpenChange={setOpen} course={course} />
    </div>
  );
}

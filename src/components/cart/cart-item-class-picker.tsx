"use client";

import Link from "next/link";
import { StaleDataNotice } from "@/components/common/stale-data-notice";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { pickableClasses, seatsLabel, type ClassPickStatus } from "@/lib/class-selection";
import type { OpenClass } from "@/services/open-class.service";

const NO_CLASS_VALUE = "__none__";

interface CartItemClassPickerProps {
  courseId: string;
  courseTitle: string;
  /** `undefined` = đang tải hoặc lỗi, `null` = backend không có endpoint (không hiện gì). */
  classes: OpenClass[] | null | undefined;
  /** Tải danh sách lớp lỗi (không có dữ liệu cũ): báo + "Thử lại", KHÔNG chặn thanh toán (backend vẫn nhận đơn không lớp). */
  loadFailed?: boolean;
  onRetry?: () => unknown;
  pickedClassId: string | null | undefined;
  pickedClassName: string | null | undefined;
  status: ClassPickStatus;
  /** Trang khoá học: đường về khi khoá theo lớp chưa mở lớp (đăng ký nhận thông báo khai giảng ở đó). */
  courseHref: string;
  disabled?: boolean;
  /** `null` = bỏ chọn. */
  onChange: (classId: string | null) => void;
}

/** Chọn/đổi lớp của một dòng giỏ hàng (PUT /cart/:courseId/class). Dùng <select> thật: bàn phím + trình đọc màn hình sẵn có. */
export function CartItemClassPicker({
  courseId,
  courseTitle,
  classes,
  loadFailed,
  onRetry,
  pickedClassId,
  pickedClassName,
  status,
  courseHref,
  disabled,
  onChange,
}: CartItemClassPickerProps) {
  if (loadFailed && !classes) return <StaleDataNotice resourceLabel="danh sách lớp" onRetry={onRetry} className="mb-0 mt-3" />;
  if (!classes) return null;
  if (status === "no-open-class") {
    // Khoá theo lớp hết lớp mở: không mua được (backend 409 COURSE_NO_OPEN_CLASS), dòng này chặn thanh toán.
    return (
      <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900 sm:ml-9 dark:bg-amber-500/10 dark:text-amber-200">
        Khoá học chưa mở lớp.{" "}
        <Link href={courseHref} className="font-medium underline">
          Xem khoá học
        </Link>{" "}
        để đăng ký nhận thông báo khai giảng, hoặc bỏ chọn khoá này để thanh toán.
      </p>
    );
  }
  // Không có lớp nào và chưa chọn: khoá tự học thì không nói gì về lớp (contract: bỏ câu "giáo viên sẽ xếp lớp").
  if (classes.length === 0 && !pickedClassId) return null;

  const selectId = `cart-class-${courseId}`;
  const warningId = `${selectId}-warning`;
  const blocking = status === "needs-pick" || status === "invalid";
  const hasAlternative = pickableClasses(classes).length > 0;
  // Lớp đã chọn nhưng không còn chọn được (hết chỗ/đóng) vẫn phải hiện trong ô để người dùng thấy mình đang chọn gì.
  const pickedMissing = Boolean(pickedClassId) && !classes.some((c) => c.id === pickedClassId);

  return (
    <div className="mt-3 sm:pl-9">
      <Label htmlFor={selectId} className="mb-1 block text-sm font-medium text-foreground/85">
        Lớp học
      </Label>
      <Select
        value={pickedClassId ?? ""}
        disabled={disabled}
        onValueChange={(value) => onChange(value === NO_CLASS_VALUE ? null : value)}
      >
        <SelectTrigger
          id={selectId}
          aria-label={`Lớp học của ${courseTitle}`}
          aria-invalid={blocking || undefined}
          aria-describedby={blocking ? warningId : undefined}
          className={cn("max-w-md", blocking && "border-amber-600")}
        >
          <SelectValue placeholder="Chọn lớp…" />
        </SelectTrigger>
        <SelectContent>
          {/* Radix không cho mục có value rỗng: dùng giá trị riêng để người dùng vẫn bỏ được lớp đã chọn. */}
          <SelectItem value={NO_CLASS_VALUE}>Chọn lớp…</SelectItem>
          {pickedMissing && pickedClassId && (
            <SelectItem value={pickedClassId} disabled>
              {pickedClassName ?? "Lớp đã chọn"} (không còn mở)
            </SelectItem>
          )}
          {classes.map((c) => (
            <SelectItem key={c.id} value={c.id} disabled={c.is_full && c.id !== pickedClassId}>
              {c.name} · {seatsLabel(c)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {blocking && (
        // Không role="status": mỗi dòng một vùng live làm trình đọc màn hình đọc dồn khi giỏ tải xong. Giỏ hàng có MỘT vùng live
        // chung (cart-class-hint) cho mọi dòng đang chặn; ở đây chỉ gắn với ô chọn qua aria-describedby.
        <p id={warningId} className="mt-1 text-sm text-amber-900">
          {status === "invalid"
            ? `Lớp ${pickedClassName ?? "đã chọn"} đã hết chỗ hoặc không còn mở. ${hasAlternative ? "Chọn lớp khác để thanh toán." : ""}`
            : "Chọn lớp để thanh toán."}
          {status === "invalid" && !hasAlternative && (
            <Button type="button" variant="link" className="ml-1 h-auto p-0 text-sm font-medium underline" onClick={() => onChange(null)}>
              Bỏ lớp đã chọn
            </Button>
          )}
        </p>
      )}
    </div>
  );
}

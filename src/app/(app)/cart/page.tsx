"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { SafeImage } from "@/components/ui/safe-image";
import { ShoppingCart, Trash2, ArrowLeft } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { useCart, useRemoveFromCart, useClearCart } from "@/hooks/queries/use-cart";
import { QueryState } from "@/components/common/query-state";
import { AuthError } from "@/lib/errors";
import { VoucherInput } from "@/components/checkout/voucher-input";
import type { VoucherValidateResponse } from "@/types/voucher";
import { cn } from "@/lib/utils";
import { sumCartItemPrices } from "@/lib/cart-pricing";
import { CartItemPrice } from "@/components/cart/cart-item-price";
import "@/components/commerce/commerce.css";
import { CourseThumbnailPlaceholder } from "@/components/course/course-thumbnail-placeholder";
import { useAuthStore } from "@/stores/auth.store";
import { readCartVoucher, saveCartVoucher } from "@/lib/cart-voucher-storage";
import { StaleDataNotice } from "@/components/common/stale-data-notice";
import { CartItemClassPicker } from "@/components/cart/cart-item-class-picker";
import { useOpenClassesByCourse, useSetCartItemClass } from "@/hooks/queries/use-class-selection";
import { isCohortCourse } from "@/lib/course-delivery-mode";
import { classPickStatus, isClassPickBlocking } from "@/lib/class-selection";
import { Label } from "@/components/ui/label";
import { PageSkeleton } from "@/components/ui/page-skeletons";

function formatPrice(price: number | string | null | undefined): string {
  // Phòng thủ: backend decimal có thể serialize thành number hoặc chuỗi tuỳ phiên bản.
  return new Intl.NumberFormat("vi-VN", {
    style: "currency",
    currency: "VND",
  }).format(Number(price ?? 0));
}

export default function CartPage() {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [voucherResult, setVoucherResult] = useState<VoucherValidateResponse | null>(null);
  const userId = useAuthStore((s) => s.user?.id);
  // QA-A-10: mã đã áp trước khi tải lại trang. Chỉ đọc một lần lúc mount; VoucherInput tự tra lại mã.
  const [restoredVoucherCode] = useState(() => readCartVoucher(userId));

  const handleVoucherApplied = (result: VoucherValidateResponse | null) => {
    setVoucherResult(result);
    saveCartVoucher(userId, result?.voucher?.code ?? null);
  };

  const { data: cartData, isLoading, isError, error, refetch } = useCart();
  const removeFromCart = useRemoveFromCart();
  const clearCart = useClearCart();

  const items = cartData?.items ?? [];
  // Khoá đã học không mua lại được (thanh toán sẽ bị 409): giữ trong giỏ để người dùng thấy và xoá, nhưng không chọn sẵn / không tính tiền.
  const buyableItems = items.filter((item) => !item.already_enrolled);
  // Lớp đang mở của từng khoá trong giỏ: dòng nào còn lớp chọn được mà chưa chọn thì chặn thanh toán.
  const { byCourse: openClasses, isLoading: classesLoading } = useOpenClassesByCourse(
    // Chỉ khoá học theo lớp mới có lớp để chọn; khoá tự học không hỏi danh sách lớp.
    items.filter((item) => isCohortCourse(item.course?.delivery_mode)).map((item) => item.course_id)
  );
  const setCartClass = useSetCartItemClass();
  // Number() phòng thủ: backend đã đổi decimal sang JSON number, nhưng vẫn cast
  // để chịu được trường hợp API cũ trả chuỗi.

  // S5: chọn SẴN mọi khoá khi giỏ có dữ liệu, để nút "Thanh toán" dùng được ngay
  // thay vì bắt người dùng tự tick từng khoá. Chỉ chạy một lần cho mỗi bộ khoá mới
  // (thêm/xoá khoá sẽ đồng bộ lại theo danh sách mới), và TÔN TRỌNG lựa chọn người
  // dùng đã bỏ tick — không ép chọn lại mọi lần render/refetch.
  const itemIdsKey = buyableItems.map((item) => item.course_id).join(",");
  useEffect(() => {
    setSelectedIds(itemIdsKey ? itemIdsKey.split(",") : []);
  }, [itemIdsKey]);

  // Tổng các dòng đã chọn theo GIÁ BÁN — cùng quy tắc backend dùng cho `total` và cho đơn hàng
  // (Course.EffectivePrice); cộng giá niêm yết sẽ hiện cao hơn số tiền thật sự bị tính.
  const selectedTotal = sumCartItemPrices(
    items.filter((item) => selectedIds.includes(item.course_id))
  );

  const effectiveSubtotal = selectedTotal;
  const discount = voucherResult?.discount_amount ?? 0;
  const finalTotal = Math.max(0, effectiveSubtotal - discount);

  const allSelected = buyableItems.length > 0 && selectedIds.length === buyableItems.length;

  const classStatusOf = (item: (typeof items)[number]) =>
    classPickStatus(item.class_id, openClasses[item.course_id]?.classes, item.course?.delivery_mode);
  const selectedItems = items.filter((item) => selectedIds.includes(item.course_id));
  const classBlocked = classesLoading || selectedItems.some((item) => isClassPickBlocking(classStatusOf(item)));
  const noOpenClassSelected = selectedItems.some((item) => classStatusOf(item) === "no-open-class");

  // Đổi lựa chọn KHÔNG xoá voucher ở đây: VoucherInput tự tính lại mức giảm theo `subtotal` mới
  // (hoặc gỡ voucher kèm lý do), nên chip voucher và dòng "Giảm giá" luôn khớp nhau (A-04).
  const toggleSelectAll = () => {
    if (allSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(buyableItems.map((item) => item.course_id));
    }
  };

  const toggleSelect = (courseId: string) => {
    if (items.find((item) => item.course_id === courseId)?.already_enrolled) return;
    setSelectedIds((prev) =>
      prev.includes(courseId) ? prev.filter((id) => id !== courseId) : [...prev, courseId]
    );
  };

  // Phase 0 fix: trước đây chỉ có `isLoading`, nên lỗi mạng/API 500 rơi xuống nhánh
  // "giỏ hàng trống" — người dùng tưởng mất hàng đã thêm.
  //
  // React Query v5 vẫn bật `isError` khi một refetch nền thất bại TRONG KHI `data`
  // cũ còn nguyên trong cache — nếu lấy `isError` trần thì cả giỏ hàng biến mất,
  // biến một lỗi hiển thị thành lỗi nặng hơn. Chỉ hiện màn lỗi khi thật sự không
  // có gì để hiển thị; có dữ liệu thì giữ danh sách + banner lỗi nhỏ.
  //
  // 401 (AuthError) là nhịp đăng xuất: interceptor bắn `fortex:auth-session-expired`
  // và app điều hướng đi — hiện khung đỏ lúc đó chỉ là một nhịp lỗi giả.
  const showErrorScreen = isError && !cartData && !(error instanceof AuthError);
  const showRefetchBanner = isError && !!cartData && !(error instanceof AuthError);

  // L-2: 401 khi CHƯA có dữ liệu trong cache. Nhánh lỗi bị loại ở trên, nên trước
  // đây trang rơi xuống "giỏ hàng trống" trong nhịp chờ điều hướng — người dùng
  // đọc thành "mất hàng đã thêm". Không render empty-state; để RoleGuard/redirect
  // lo phần điều hướng.
  const awaitingAuthRedirect = isError && !cartData && error instanceof AuthError;

  if (isLoading || awaitingAuthRedirect) {
    return (
      <PageSkeleton kind="list" label="Đang tải giỏ hàng" className="commerce-page" />
    );
  }

  if (showErrorScreen) {
    return (
      <QueryState isError error={error} onRetry={() => refetch()} className="page-container py-16">
        {null}
      </QueryState>
    );
  }

  return (
    <div className="commerce-page">
      {showRefetchBanner && (
        <StaleDataNotice resourceLabel="giỏ hàng" className="mb-6" onRetry={() => refetch()} />
      )}
      {/* Header */}
      <div className="flex items-center gap-4 mb-8">
        <Link href="/courses" aria-label="Quay lại danh sách khoá học" className="p-2 hover:bg-neutral-100 rounded-full transition-colors">
          <ArrowLeft className="w-5 h-5 text-neutral-600" />
        </Link>
        <div>
          <h1 className="text-[28px] font-semibold tracking-tight text-foreground">Giỏ hàng</h1>
          <p className="text-muted-foreground">{items.length} khoá học</p>
        </div>
      </div>

      {items.length === 0 ? (
        <Card className="p-12 text-center">
          <ShoppingCart className="w-16 h-16 mx-auto text-neutral-300 mb-4" />
          <h2 className="text-xl font-light text-foreground mb-2">Giỏ hàng trống</h2>
          <p className="text-muted-foreground mb-6">Hãy khám phá các khoá học và thêm vào giỏ hàng</p>
          <Link href="/courses">
            <Button>Khám phá khoá học</Button>
          </Link>
        </Card>
      ) : (
        <div className="flex flex-col lg:flex-row gap-6">
          {/* Cart items */}
          <div className="flex-1 space-y-4">
            {/* Select all header */}
            <Card>
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <Checkbox
                      aria-label="Chọn tất cả khoá học"
                      checked={allSelected}
                      disabled={buyableItems.length === 0}
                      onCheckedChange={toggleSelectAll}
                    />
                    <span className="text-sm font-medium text-foreground">
                      Chọn tất cả ({buyableItems.length} khoá học)
                    </span>
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-red-500 hover:text-red-600 hover:bg-red-50 dark:hover:text-red-400 dark:hover:bg-red-500/10"
                    onClick={() => clearCart.mutate()}
                    disabled={clearCart.isPending}
                  >
                    <Trash2 className="w-4 h-4 mr-1" />
                    Xoá tất cả
                  </Button>
                </div>
              </CardContent>
            </Card>

            {/* Cart items list */}
            {items.map((item) => (
              <Card
                key={item.id}
                className={cn(
                  "overflow-hidden transition-colors",
                  selectedIds.includes(item.course_id) && "border-primary ring-1 ring-primary"
                )}
              >
                <CardContent className="p-4">
                  <div className="flex items-start gap-4">
                    <Checkbox
                      aria-label={`Chọn ${item.course?.title ?? "khoá học"}`}
                      checked={selectedIds.includes(item.course_id)}
                      disabled={item.already_enrolled}
                      onCheckedChange={() => toggleSelect(item.course_id)}
                    />

                    {/* Thumbnail */}
                    <div className="relative w-32 h-20 rounded-xl overflow-hidden flex-shrink-0 bg-muted">
                      {item.course?.thumbnail ? (
                        <SafeImage
                          src={item.course.thumbnail}
                          alt={item.course.title || ""}
                          fill
                          sizes="128px"
                          className="object-cover"
                        />
                      ) : (
                        <CourseThumbnailPlaceholder iconClassName="h-7 w-7" />
                      )}
                    </div>

                    {/* Course info */}
                    <div className="flex-1 min-w-0">
                      <Link
                        href={`/courses/${item.course_id}`}
                        className="text-base font-semibold text-foreground hover:text-primary-600 transition-colors line-clamp-2 dark:hover:text-primary-400"
                      >
                        {item.course?.title || "Khoá học"}
                      </Link>
                      {item.course?.instructor && (
                        <p className="text-sm text-muted-foreground mt-1">
                          Giảng viên: {item.course.instructor.name}
                        </p>
                      )}
                      {item.already_enrolled && (
                        <p
                          className="mt-1 text-sm font-medium text-amber-700 dark:text-amber-400"
                          data-testid="cart-owned-note"
                        >
                          Bạn đã học khoá này, hãy xoá khỏi giỏ.
                        </p>
                      )}
                    </div>

                    {/* Price & remove */}
                    <div className="text-right flex-shrink-0">
                      <p className="text-lg font-bold text-primary-600 dark:text-primary-400">
                        <CartItemPrice item={item} />
                      </p>
                      <Button
                        variant="ghost"
                        className={cn(
                          "mt-2 h-auto p-0 text-sm font-normal text-muted-foreground hover:bg-transparent hover:text-red-500",
                          removeFromCart.isPending && "opacity-50 pointer-events-none"
                        )}
                        onClick={() => removeFromCart.mutate(item.course_id)}
                      >
                        Xoá
                      </Button>
                    </div>
                  </div>
                  {!item.already_enrolled && (
                    <CartItemClassPicker
                      courseId={item.course_id}
                      courseTitle={item.course?.title ?? "khoá học"}
                      classes={openClasses[item.course_id]?.classes}
                      loadFailed={openClasses[item.course_id]?.isError}
                      onRetry={openClasses[item.course_id]?.refetch}
                      pickedClassId={item.class_id}
                      pickedClassName={item.class_name}
                      status={classStatusOf(item)}
                      courseHref={`/courses/${item.course?.slug || item.course_id}`}
                      disabled={setCartClass.isPending}
                      onChange={(classId) => setCartClass.mutate({ courseId: item.course_id, classId })}
                    />
                  )}
                </CardContent>
              </Card>
            ))}
          </div>

          {/* Order summary */}
          <div className="lg:w-80 flex-shrink-0">
            <Card className="sticky top-24">
              <CardContent className="p-6">
                <h2 className="text-base font-semibold text-foreground mb-4">Tóm tắt đơn hàng</h2>

                {/* Voucher input */}
                <div className="mb-4">
                  <Label className="text-sm font-medium text-foreground mb-2 block leading-normal">
                    Mã giảm giá
                  </Label>
                  <VoucherInput
                    courseIds={selectedIds.length > 0 ? selectedIds : buyableItems.map((i) => i.course_id)}
                    subtotal={effectiveSubtotal}
                    onApplied={handleVoucherApplied}
                    initialCode={restoredVoucherCode ?? undefined}
                  />
                </div>

                <div className="pt-4 space-y-3" style={{ borderTop: "1px solid rgba(0,0,0,0.05)" }}>
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-muted-foreground">Tạm tính</span>
                    <span className="font-medium">{formatPrice(effectiveSubtotal)}</span>
                  </div>
                  {discount > 0 && (
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-muted-foreground">Giảm giá</span>
                      <span className="font-medium text-green-600 dark:text-green-400">-{formatPrice(discount)}</span>
                    </div>
                  )}
                  <div
                    className="pt-3 flex items-center justify-between"
                    style={{ borderTop: "1px solid rgba(0,0,0,0.05)" }}
                  >
                    <span className="font-medium text-foreground">Tổng cộng</span>
                    <span className="text-xl font-medium text-foreground">
                      {formatPrice(finalTotal)}
                    </span>
                  </div>
                </div>

                {/* Chưa chọn lớp / lớp hết chỗ: nút KHÔNG nằm trong <Link>, nếu không Enter trên liên kết vẫn đi tiếp. */}
                {classBlocked ? (
                  <Button className="w-full mt-6" size="lg" disabled aria-describedby="cart-class-hint">
                    Thanh toán {selectedIds.length > 0 && `(${selectedIds.length})`}
                  </Button>
                ) : (
                  <Link
                    href={`/checkout?${new URLSearchParams({
                      ...(selectedIds.length > 0 ? { items: selectedIds.join(",") } : {}),
                      ...(voucherResult?.voucher?.code
                        ? { voucher: voucherResult.voucher.code }
                        : {}),
                    }).toString()}`}
                  >
                    <Button
                      className="w-full mt-6"
                      size="lg"
                      disabled={selectedIds.length === 0 && items.length > 0}
                    >
                      Thanh toán {selectedIds.length > 0 && `(${selectedIds.length})`}
                    </Button>
                  </Link>
                )}

                {/* MỘT vùng live cho mọi dòng giỏ đang chặn thanh toán: từng dòng không có role="status" (nhiều dòng = đọc dồn). */}
                {classBlocked && (
                  <p
                    id="cart-class-hint"
                    role="status"
                    className="text-xs text-center text-amber-900 mt-2"
                    data-testid="cart-class-hint"
                  >
                    {classesLoading
                      ? "Đang tải danh sách lớp…"
                      : noOpenClassSelected
                        ? "Có khoá học chưa mở lớp: bỏ chọn khoá đó để thanh toán."
                        : "Chọn lớp cho các khoá học đã chọn để thanh toán."}
                  </p>
                )}

                {selectedIds.length === 0 && items.length > 0 && (
                  <p
                    className="text-xs text-center text-amber-600 mt-2 dark:text-amber-400"
                    data-testid="cart-select-hint"
                  >
                    Chọn ít nhất một khoá học để thanh toán.
                  </p>
                )}

                <p className="text-xs text-center text-muted-foreground mt-3">
                  Bằng việc thanh toán, bạn đồng ý với{" "}
                  <Link href="/terms" className="text-foreground hover:underline">
                    Điều khoản dịch vụ
                  </Link>
                </p>
              </CardContent>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}

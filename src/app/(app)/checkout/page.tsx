"use client";

import { useState, useMemo, useRef } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import Link from "next/link";
import { SafeImage } from "@/components/ui/safe-image";
import { toast } from "sonner";
import { Building2, ShieldCheck, ArrowLeft, Loader2, CheckCircle2 } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useCart } from "@/hooks/queries/use-cart";
import { useCreateOrder } from "@/hooks/queries/use-orders";
import { VoucherInput } from "@/components/checkout/voucher-input";
import { OrderPaymentDialog } from "@/components/checkout/order-payment-dialog";
import type { VoucherValidateResponse } from "@/types/voucher";
import type { CartItem } from "@/services/cart.service";
import type { Order } from "@/services/order.service";
import { useQueryClient } from "@tanstack/react-query";
import { QueryState } from "@/components/common/query-state";
import { getErrorMessage } from "@/lib/error-messages";
import type { ApiError } from "@/lib/errors";
import "@/components/commerce/commerce.css";
import { v4 as uuidv4 } from "uuid";
import { sumCartItemPrices } from "@/lib/cart-pricing";
import { CartItemPrice } from "@/components/cart/cart-item-price";
import { CourseThumbnailPlaceholder } from "@/components/course/course-thumbnail-placeholder";
import { useAuthStore } from "@/stores/auth.store";
import { saveCartVoucher } from "@/lib/cart-voucher-storage";
import { StaleDataNotice } from "@/components/common/stale-data-notice";
import { CheckoutItemClass } from "@/components/checkout/checkout-item-class";
import { refreshOpenClasses, useOpenClassesByCourse } from "@/hooks/queries/use-class-selection";
import {
  classConflictMessage,
  classPickStatus,
  conflictClassName,
  isClassConflictError,
  isClassPickBlocking,
  unavailablePickedClassNames,
} from "@/lib/class-selection";
import { isCohortCourse, isNoOpenClassError, noOpenClassCourseId, NO_OPEN_CLASS_MESSAGE } from "@/lib/course-delivery-mode";
import type { OpenClass } from "@/services/open-class.service";
import { Label } from "@/components/ui/label";
import { PageSkeleton } from "@/components/ui/page-skeletons";

function formatPrice(price: number | string | null | undefined): string {
  return new Intl.NumberFormat("vi-VN", {
    style: "currency",
    currency: "VND",
  }).format(Number(price ?? 0));
}

// Backend chỉ hỗ trợ payment_method="bank_transfer"|"qr_transfer" (xem
// dto.CreatePaymentIntentRequest) — thẻ/MoMo trước đây chỉ là UI chọn cho
// vui, không có gateway nào đứng sau. Bỏ để không hứa hẹn sai; chỉ còn
// chuyển khoản ngân hàng (mục 13).

export default function CheckoutPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const selectedItemsParam = searchParams.get("items");
  const voucherParam = searchParams.get("voucher"); // M-01: /cart truyền qua nhưng trước đây không đọc

  const [voucherResult, setVoucherResult] = useState<VoucherValidateResponse | null>(null);
  const [orderedItems, setOrderedItems] = useState<CartItem[] | null>(null);
  const [activeOrder, setActiveOrder] = useState<Order | null>(null);
  const [paymentDialogOpen, setPaymentDialogOpen] = useState(false);

  const { data: cartData, isLoading, isError, error, refetch } = useCart();
  const userId = useAuthStore((s) => s.user?.id);
  const qc = useQueryClient();
  const submitting = useRef(false);
  const redirecting = useRef(false);
  const requestKey = useRef<{ fingerprint: string; key: string } | null>(null);
  const [checkoutError, setCheckoutError] = useState("");
  // 409 COURSE_NO_OPEN_CLASS: đường về trang khoá học (hoặc giỏ hàng khi không biết khoá nào) đi kèm câu báo.
  const [noClassLink, setNoClassLink] = useState<{ href: string; label: string } | null>(null);
  const createOrderMutation = useCreateOrder();

  // Filter items based on URL params
  const items = useMemo(() => {
    const allItems = orderedItems ?? cartData?.items ?? [];
    const ids = selectedItemsParam ? selectedItemsParam.split(",") : [];
    if (ids.length === 0) return allItems;
    return allItems.filter((item) => ids.includes(item.course_id));
  }, [cartData?.items, selectedItemsParam, orderedItems]);

  // Lớp đang mở của từng khoá: khoá còn lớp chọn được mà dòng giỏ chưa chọn (hoặc lớp đã hết chỗ) thì chặn đặt đơn.
  const { byCourse: openClasses, isLoading: classesLoading } = useOpenClassesByCourse(
    // Chỉ khoá học theo lớp mới có lớp để chọn; khoá tự học không hỏi danh sách lớp.
    items.filter((item) => isCohortCourse(item.course?.delivery_mode)).map((item) => item.course_id)
  );
  const classStatusOf = (item: CartItem) =>
    classPickStatus(item.class_id, openClasses[item.course_id]?.classes, item.course?.delivery_mode);
  // Đơn đã tạo thì lớp đã chốt theo đơn, không chặn "Tiếp tục thanh toán" vì số chỗ đổi sau đó.
  const classBlocked = !activeOrder && (classesLoading || items.some((item) => isClassPickBlocking(classStatusOf(item))));
  const noOpenClassItem = items.some((item) => classStatusOf(item) === "no-open-class");

  // Theo GIÁ BÁN — order_service tính subtotal bằng Course.EffectivePrice, không phải giá niêm yết.
  const subtotal = sumCartItemPrices(items);
  const discount = voucherResult?.discount_amount ?? 0;
  const total = Math.max(0, subtotal - discount);

  const goToSuccess = async (orderId: string) => {
    if (redirecting.current) return;
    redirecting.current = true;
    // Mã đã dùng cho đơn này: bỏ mã giỏ hàng đã lưu để lần sau giỏ không tự áp lại (QA-A-10).
    saveCartVoucher(userId, null);
    // Backend đã gỡ các khoá của đơn khỏi giỏ và useCreateOrder / hộp thanh toán tải lại giỏ (invalidateAfterEnrollment) để
    // icon giỏ ở header cập nhật ngay. Chốt danh sách đang hiện để trang này không nháy "Không có khoá học" trước khi chuyển trang.
    setOrderedItems((prev) => prev ?? items);
    toast.success("Thanh toán thành công!");
    router.push(`/checkout/success?order_id=${orderId}`);
  };

  const handleCheckout = async () => {
    if (submitting.current || !items.length) return;
    if (activeOrder) {
      setPaymentDialogOpen(true);
      return;
    }
    submitting.current = true;
    setCheckoutError("");
    setNoClassLink(null);
    try {
      const courseIds = items.map((item) => item.course_id);
      // Đổi lớp là đổi nội dung đơn: phải ra idempotency_key mới, nếu không backend trả lại đơn cũ với lớp cũ.
      const classSelections = items
        .filter((item) => item.class_id && isCohortCourse(item.course?.delivery_mode))
        .map((item) => ({ course_id: item.course_id, class_id: item.class_id as string }));
      const fingerprint = JSON.stringify([
        courseIds.slice().sort(),
        voucherResult?.voucher?.code ?? "",
        classSelections.map((s) => `${s.course_id}:${s.class_id}`).sort(),
      ]);
      if (requestKey.current?.fingerprint !== fingerprint)
        requestKey.current = { fingerprint, key: uuidv4() };
      const order = await createOrderMutation.mutateAsync({
        source: "cart",
        course_ids: courseIds,
        coupon_code: voucherResult?.voucher?.code || undefined,
        ...(classSelections.length > 0 ? { class_selections: classSelections } : {}),
        idempotency_key: requestKey.current.key,
      });

      if (order.status === "completed") {
        await goToSuccess(order.id);
        return;
      }

      setOrderedItems(items);
      setActiveOrder(order);
      setPaymentDialogOpen(true);
    } catch (failure) {
      if (isNoOpenClassError(failure)) {
        const courseId = noOpenClassCourseId(failure, items);
        setNoClassLink(courseId ? { href: `/courses/${courseId}`, label: "Xem khoá học" } : { href: "/cart", label: "Về giỏ hàng" });
        setCheckoutError(NO_OPEN_CLASS_MESSAGE);
        return;
      }
      setCheckoutError(
        isClassConflictError(failure)
          ? await describeClassConflict(failure)
          : getErrorMessage(failure, "Chưa tạo được đơn. Kiểm tra kết nối rồi thử lại.")
      );
    } finally {
      submitting.current = false;
    }
  };

  /**
   * 409 CLASS_FULL / 400 CLASS_NOT_OPEN: tải lại giỏ + lớp, nêu TÊN lớp vừa hết chỗ. Body lỗi của backend (#172) đã nêu đúng lớp bị từ
   * chối (`class_name`) nên dùng nó trước; chỉ khi body không có tên mới tải lại từng danh sách lớp để suy ra lớp nào không còn chọn được.
   */
  const describeClassConflict = async (failure: ApiError) => {
    void refetch();
    // Chỉ dòng khoá học theo lớp mới có lớp: dòng tự học còn lớp cũ không được nêu tên.
    const withClass = items.filter((item) => item.class_id && isCohortCourse(item.course?.delivery_mode));
    const rejectedName = conflictClassName(failure, withClass);
    if (rejectedName) return classConflictMessage([rejectedName], failure);
    const fresh: Record<string, OpenClass[] | null | undefined> = {};
    await Promise.all(
      withClass.map(async (item) => {
        try {
          fresh[item.course_id] = await refreshOpenClasses(qc, item.course_id);
        } catch {
          // Không tải lại được: bỏ qua khoá này, câu báo dùng dạng chung thay vì đoán tên lớp.
        }
      })
    );
    return classConflictMessage(unavailablePickedClassNames(withClass, fresh), failure);
  };

  const handleRetryExpiredOrder = async () => {
    if (!activeOrder) return;
    // A closed order can still have received money. Resume from Orders, which checks it first.
    router.push("/orders");
  };

  const isProcessing = createOrderMutation.isPending;
  if (isError && !cartData)
    return (
      <QueryState isError error={error} onRetry={() => refetch()} className="commerce-page">
        {null}
      </QueryState>
    );

  if (isLoading) {
    return (
      <PageSkeleton kind="list" label="Đang tải đơn hàng" className="commerce-page" />
    );
  }

  if (items.length === 0) {
    return (
      <div className="container max-w-2xl mx-auto px-4 py-16 text-center">
        <h1 className="text-2xl font-bold text-foreground mb-4">Không có khoá học nào</h1>
        <p className="text-muted-foreground mb-6">
          Giỏ hàng không có khoá học được chọn. Nếu đã tạo đơn, bạn có thể tiếp tục trong Đơn hàng
          của tôi.
        </p>
        <Link href="/orders" className="mr-3">
          <Button variant="outline">Đơn hàng của tôi</Button>
        </Link>
        <Link href="/courses">
          <Button className="bg-primary-600 hover:bg-primary-700">Khám phá khoá học</Button>
        </Link>
      </div>
    );
  }

  return (
    <div className="commerce-page">
      <nav className="commerce-stepper" aria-label="Tiến trình mua khoá học">
        <span>
          <b>1</b>Giỏ hàng
        </span>
        <span className="active">
          <b>2</b>Thanh toán
        </span>
        <span>
          <b>3</b>Vào học
        </span>
      </nav>
      {/* Header */}
      <div className="flex items-center gap-4 mb-8">
        <Link href="/cart" className="p-2 hover:bg-muted rounded-full transition-colors">
          <ArrowLeft className="w-5 h-5 text-muted-foreground" />
        </Link>
        <div>
          <h1 className="text-[28px] font-semibold tracking-tight text-foreground">Thanh toán</h1>
          <p className="text-muted-foreground">{items.length} khoá học</p>
        </div>
      </div>

      <div className="flex flex-col lg:flex-row gap-8">
        {/* Left column - Payment method & courses */}
        <div className="flex-1 space-y-6">
          {/* Payment method — hiện chỉ hỗ trợ chuyển khoản ngân hàng (backend
              chưa có gateway thẻ/MoMo, xem ghi chú ở trên) */}
          <Card>
            <CardContent className="p-6">
              <h2 className="text-base font-semibold text-foreground mb-4">
                Phương thức thanh toán
              </h2>
              <div
                className="w-full flex items-center gap-4 rounded-xl px-4 py-3 bg-muted/50"
                style={{ boxShadow: "rgba(0,0,0,0.1) 0px 0px 0px 1px inset" }}
              >
                <div className="p-2 rounded-lg bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10 dark:text-indigo-400">
                  <Building2 className="h-5 w-5" />
                </div>
                <div className="flex-1">
                  <p className="font-medium text-foreground">
                    {total === 0 ? "Đăng ký miễn phí" : "Chuyển khoản ngân hàng"}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {total === 0
                      ? "Khoá học sẽ được thêm vào tài khoản sau khi xác nhận đăng ký."
                      : "Sau khi đặt hàng, bạn sẽ nhận thông tin chuyển khoản và mã đơn hàng"}
                  </p>
                </div>
                <CheckCircle2 className="w-5 h-5 text-foreground" />
              </div>
            </CardContent>
          </Card>

          {/* Order items */}
          <Card>
            <CardContent className="p-6">
              <h2 className="text-base font-semibold text-foreground mb-4">
                Khoá học ({items.length})
              </h2>
              <div className="space-y-4">
                {items.map((item) => (
                  <div key={item.id} className="flex items-start gap-4">
                    <div className="relative w-24 h-16 rounded-xl overflow-hidden flex-shrink-0 bg-muted">
                      {item.course?.thumbnail ? (
                        <SafeImage
                          src={item.course.thumbnail}
                          alt={item.course.title || ""}
                          fill
                          sizes="96px"
                          className="object-cover"
                        />
                      ) : (
                        <CourseThumbnailPlaceholder iconClassName="h-6 w-6" />
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-medium text-foreground line-clamp-2">
                        {item.course?.title || "Khoá học"}
                      </p>
                      {item.course?.instructor && (
                        <p className="text-sm text-muted-foreground mt-0.5">
                          {item.course.instructor.name}
                        </p>
                      )}
                      <CheckoutItemClass
                        item={item}
                        status={classStatusOf(item)}
                        openClass={openClasses[item.course_id]?.classes?.find((c) => c.id === item.class_id)}
                      />
                    </div>
                    <p className="font-medium text-foreground flex-shrink-0">
                      <CartItemPrice item={item} />
                    </p>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Right column - Order summary */}
        <div className="lg:w-80 flex-shrink-0">
          <Card className="sticky top-24 commerce-panel">
            <CardContent className="p-6">
              <h2 className="text-base font-semibold text-foreground mb-4">Tóm tắt đơn hàng</h2>

              {/* Voucher */}
              <fieldset disabled={!!activeOrder} className="mb-4 disabled:opacity-60">
                <Label className="text-sm font-medium text-foreground mb-2 block leading-normal">
                  Mã giảm giá
                </Label>
                <VoucherInput
                  courseIds={items.map((item) => item.course_id)}
                  subtotal={subtotal}
                  onApplied={setVoucherResult}
                  initialCode={voucherParam || undefined}
                />
              </fieldset>

              {/* Price breakdown */}
              <div className="space-y-3 text-sm">
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Tạm tính ({items.length} khoá học)</span>
                  <span className="font-medium">{formatPrice(subtotal)}</span>
                </div>
                {discount > 0 && (
                  <div className="flex items-center justify-between text-green-600 dark:text-green-400">
                    <span>Giảm giá</span>
                    <span>-{formatPrice(discount)}</span>
                  </div>
                )}
                <div
                  className="pt-3 flex items-center justify-between"
                  style={{ borderTop: "1px solid rgba(0,0,0,0.05)" }}
                >
                  <span className="font-medium text-foreground">Tổng cộng</span>
                  <span className="text-xl font-medium text-foreground">
                    {formatPrice(activeOrder ? Number(activeOrder.total_amount) : total)}
                  </span>
                </div>
              </div>

              {/* Q10 #148 H1: cart refetch lỗi mà còn giỏ cache thì giá có thể đã cũ nên nút thanh toán bị khoá; nói rõ vì sao. */}
              {isError && (
                <StaleDataNotice
                  id="checkout-stale-notice"
                  className="mt-6 mb-0"
                  message="Không làm mới được giỏ hàng nên giá có thể đã cũ. Nút thanh toán tạm khoá cho đến khi tải lại thành công."
                  onRetry={() => refetch()}
                />
              )}
              {classBlocked && (
                <p id="checkout-class-notice" role="status" className="mt-6 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
                  {classesLoading ? (
                    "Đang tải danh sách lớp…"
                  ) : (
                    <>
                      {noOpenClassItem
                        ? "Có khoá học chưa mở lớp nên chưa thanh toán được."
                        : "Chọn lớp cho các khoá học trước khi thanh toán."}{" "}
                      <Link href="/cart" className="font-medium underline">
                        {noOpenClassItem ? "Về giỏ hàng" : "Chọn lớp trong giỏ hàng"}
                      </Link>
                    </>
                  )}
                </p>
              )}
              <Button
                className={isError || classBlocked ? "w-full mt-3" : "w-full mt-6"}
                size="lg"
                onClick={handleCheckout}
                disabled={isProcessing || isError || classBlocked}
                aria-describedby={isError ? "checkout-stale-notice" : classBlocked ? "checkout-class-notice" : undefined}
              >
                {isProcessing ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    Đang xử lý...
                  </>
                ) : activeOrder ? (
                  "Tiếp tục thanh toán"
                ) : total === 0 ? (
                  "Đăng ký miễn phí"
                ) : (
                  `Thanh toán ${formatPrice(total)}`
                )}
              </Button>

              {checkoutError && (
                <p role="alert" className="mt-3 text-xs text-red-600 dark:text-red-400">
                  {checkoutError}
                  {noClassLink && (
                    <>
                      {" "}
                      <Link href={noClassLink.href} className="font-medium underline">
                        {noClassLink.label}
                      </Link>
                    </>
                  )}
                </p>
              )}
              {activeOrder && (
                <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
                  Đơn {activeOrder.order_number} đã được lưu. Đóng cửa sổ vẫn có thể thanh toán lại
                  tại{" "}
                  <Link href="/orders" className="text-indigo-600 underline dark:text-indigo-400">
                    Đơn hàng của tôi
                  </Link>
                  .
                </p>
              )}
              {/* Security note */}
              <div className="flex items-center gap-2 mt-4 text-xs text-muted-foreground">
                <ShieldCheck className="w-4 h-4 text-green-600 dark:text-green-400" />
                <span>
                  {total === 0
                    ? "Xác nhận để thêm khoá học vào tài khoản"
                    : "Khoá học mở sau khi thanh toán được xác nhận"}
                </span>
              </div>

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

      <OrderPaymentDialog
        orderId={activeOrder?.id ?? null}
        amount={activeOrder ? Number(activeOrder.total_amount) : total}
        open={paymentDialogOpen}
        onOpenChange={setPaymentDialogOpen}
        onPaid={() => {
          setPaymentDialogOpen(false);
          if (activeOrder) goToSuccess(activeOrder.id);
        }}
        onRetryExpired={handleRetryExpiredOrder}
      />
    </div>
  );
}

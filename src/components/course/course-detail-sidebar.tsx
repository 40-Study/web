"use client";

/**
 * CourseDetailSidebar - sticky right sidebar for course detail page
 * Handles 4 course states: free, paid+trial, paid+no-trial, enrolled
 * Contains video preview, price, CTAs, course includes, voucher input
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { v4 as uuidv4 } from "uuid";
import { Play, ShoppingCart, Clock, BookOpen, Award, Infinity, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { VoucherInput } from "@/components/checkout/voucher-input";
import { CheckoutModal } from "@/components/checkout/checkout-modal";
import { OrderPaymentDialog } from "@/components/checkout/order-payment-dialog";
import { ParentBuyForChildPanel } from "./parent-buy-for-child-panel";
import { CourseIntakePanel } from "./course-intake-panel";
import { CourseIntakeMobileBar } from "./course-intake-mobile-bar";
import { ClassPickReason, CLASS_LIST_PENDING_TEXT, CLASS_PICK_REASON_ID } from "./class-picker/class-pick-reason";
import { focusClassPicker } from "./class-picker/focus-class-picker";
import { CLASS_PICKER_SECTION_ID } from "./class-picker/course-class-section";
import { classConflictReason, conflictClassName, isClassConflictError } from "@/lib/class-selection";
import { isNoOpenClassError, normalizeDeliveryMode, NO_OPEN_CLASS_MESSAGE } from "@/lib/course-delivery-mode";
import { cn, formatCurrency } from "@/lib/utils";
import { useAuthStore } from "@/stores/auth.store";
import { normalizeRole } from "@/lib/routes";
import { useAddToCart, useRemoveFromCart, useIsInCart } from "@/hooks/queries/use-cart";
import { useResumePendingCartIntent } from "@/hooks/use-resume-pending-cart-intent";
import { savePendingCartIntent } from "@/lib/pending-cart-intent";
import { useCreateOrder } from "@/hooks/queries/use-orders";
import { useSetCartItemClass } from "@/hooks/queries/use-class-selection";
import { CourseDetail } from "@/types/course";
import type { Order } from "@/services/order.service";
import type { OpenClass } from "@/services/open-class.service";
import type { VoucherValidateResponse } from "@/types/voucher";
import { Skeleton } from "@/components/ui/skeleton";

interface CourseDetailSidebarProps {
  course: CourseDetail;
  isEnrolled: boolean;
  /**
   * Đang kiểm tra học viên đã ghi danh khoá này chưa (danh sách khoá đã ghi danh chưa tải xong). Lúc này chưa biết nên
   * hiện "Mua ngay" hay "Vào học": thay cụm nút bằng khung chờ thay vì hiện nút mua rồi đổi.
   */
  enrollmentPending?: boolean;
  progress: number;
  onEnroll: () => void;
  onStartLearning: () => void;
  onTrial: () => void;
  /**
   * Lớp đang chọn ở mục "Lớp học & lịch học" (trang khoá giữ trạng thái này). `required` = khoá có lớp còn chỗ và người
   * mua chưa ghi danh: chưa chọn thì khoá các nút mua. `pending` = còn đang tải danh sách lớp: chưa biết có phải chọn lớp
   * không nên cũng khoá. Vắng = không có chọn lớp (cách dùng cũ, backend không có endpoint). `intakeOnly` = khoá học theo lớp chưa có
   * lớp mở còn chỗ: ẩn mọi nút mua/giỏ/đăng ký miễn phí, thay bằng "đăng ký nhận thông báo khai giảng".
   */
  classSelection?: { classId: string | null; className?: string; openClass?: OpenClass | null; required: boolean; pending?: boolean; intakeOnly?: boolean };
}

function formatDuration(minutes: number) {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m} phút`;
  if (m === 0) return `${h} giờ`;
  return `${h} giờ ${m} phút`;
}

const SESSION_PENDING_LABEL = "Đang kiểm tra đăng nhập…";

/** Determine if course has any free-preview lesson */
function hasTrial(course: CourseDetail): boolean {
  return course.sections.some((s) => s.lessons.some((l) => l.isFreePreview));
}

export function CourseDetailSidebar({
  course,
  isEnrolled,
  enrollmentPending = false,
  progress,
  onEnroll,
  onStartLearning,
  onTrial,
  classSelection,
}: CourseDetailSidebarProps) {
  const router = useRouter();
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  // Q6-PG-01: phụ huynh không học và không có giỏ/"Khoá học của tôi"/khu học, nên đăng ký hay mua khoá cho
  // chính mình chỉ đẻ ra thứ không trang nào của họ mở được (backend cũng từ chối: ERR_PARENT_CANNOT_PURCHASE).
  // Thay vào đó phụ huynh "Mua cho con" (ParentBuyForChildPanel): đơn thuộc về con.
  const isParent = useAuthStore((s) => normalizeRole(s.activeRole) === "PARENT");
  // UX-A-02: lúc còn kiểm phiên chưa biết là khách hay học viên. Trước đây bấm "Thêm vào giỏ" lúc này
  // bị nuốt im lặng (hoặc đẩy người đã đăng nhập sang /login), nên các nút mua tạm khoá kèm spinner.
  const isSessionPending = useAuthStore((s) => !s.isAuthenticated && s.sessionStatus === "checking");

  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [activeOrder, setActiveOrder] = useState<Order | null>(null);
  const [paymentDialogOpen, setPaymentDialogOpen] = useState(false);
  const [voucherResult, setVoucherResult] = useState<VoucherValidateResponse | null>(null);

  // Review PR #25 (BLOCKER #1): idempotency_key phải CỐ ĐỊNH theo 1 phiên
  // checkout, không sinh mới mỗi lần handleCheckoutConfirm chạy — trước đây
  // `uuidv4()` gọi inline trong hàm khiến 2 lần bấm "Thanh toán" liên tiếp
  // (double-click, hoặc click trước khi Dialog kịp unmount) tạo 2 key khác
  // nhau -> backend không nhận ra là cùng 1 yêu cầu -> tạo 2 đơn hàng thật
  // độc lập. Key chỉ đổi khi đóng modal (huỷ, hoặc đơn đã tạo xong) — xem
  // resetIdempotencyKey() + handleCheckoutOpenChange().
  const idempotencyKeyRef = useRef<string>(uuidv4());

  // B8: theo dõi thẻ giá chính để ẩn thanh mua mobile khi thẻ đang hiện (tránh 2 nút mua cùng lúc).
  const purchaseCardRef = useRef<HTMLDivElement>(null);
  const [isPurchaseCardVisible, setIsPurchaseCardVisible] = useState(false);
  useEffect(() => {
    const el = purchaseCardRef.current;
    if (!el || typeof window === "undefined") return;
    // Thanh mua chỉ hiện khi thẻ giá còn nằm HẲN phía dưới màn hình. Thẻ đang hiện, hoặc đã cuộn qua
    // phía trên (trên mobile thẻ nằm ngay trên footer, review #34 MINOR: thanh từng che ~70px cuối
    // footer) thì ẩn. Re-review vòng 2 (MINOR): tính lại theo vị trí thật ở mỗi lần scroll/resize
    // thay vì IntersectionObserver, vì IO không báo khi thẻ nhảy thẳng từ "trên" xuống "dưới"
    // viewport (chạm thanh trạng thái iOS, phím Home) nên thanh bị kẹt ẩn.
    let frame = 0;
    const update = () => {
      frame = 0;
      setIsPurchaseCardVisible(el.getBoundingClientRect().top < window.innerHeight);
    };
    const schedule = () => {
      if (!frame) frame = window.requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, []);

  const courseId = String(course.id);
  const addToCartMutation = useAddToCart();
  const removeFromCartMutation = useRemoveFromCart();
  const { data: inCartServer } = useIsInCart(courseId);
  const createOrderMutation = useCreateOrder();
  const { mutate: addToCart } = addToCartMutation;
  // Khách bấm "Thêm vào giỏ" rồi đăng nhập bằng vai Phụ huynh: ý định bị xoá nhưng không được tự thêm (Q6-PG-01).
  const resumeAddToCart = useCallback(
    (id: string, classId?: string | null) => {
      if (isParent) return;
      if (!classId) {
        addToCart(id);
        return;
      }
      addToCart(
        { courseId: id, classId },
        {
          // Lớp khách chọn đã đầy/đóng trong lúc đăng nhập: useAddToCart đã báo lỗi lớp. Vẫn thêm khoá vào giỏ (đúng ý định) không kèm lớp,
          // giỏ hàng sẽ yêu cầu chọn lại lớp trước khi thanh toán; không để khách mất khoá mà không biết.
          onError: (error) => {
            if (!isClassConflictError(error)) return;
            addToCart(id);
            toast.info("Đã thêm khoá học vào giỏ hàng nhưng chưa có lớp. Hãy chọn lại lớp trong giỏ hàng trước khi thanh toán.");
          },
        }
      );
    },
    [isParent, addToCart]
  );
  const { mutate: setCartClass } = useSetCartItemClass();
  const resumeSetCartClass = useCallback(
    (id: string, classId: string) => {
      if (isParent) return;
      setCartClass(
        { courseId: id, classId },
        { onSuccess: () => toast.info("Khoá học đã có trong giỏ hàng. Đã áp dụng lớp bạn chọn.") }
      );
    },
    [isParent, setCartClass]
  );
  useResumePendingCartIntent({ courseId, isEnrolled, addToCart: resumeAddToCart, setCartClass: resumeSetCartClass });

  // Server là nguồn duy nhất cho trạng thái giỏ hàng — khách chưa đăng nhập
  // không có giỏ nào để đọc nên luôn coi là chưa thêm (S-P0-1).
  const inCart = isAuthenticated ? Boolean(inCartServer) : false;
  const isFree = course.price === 0;
  const courseHasTrial = hasTrial(course);
  const pickedClassId = classSelection?.classId ?? null;
  // Có lớp còn chỗ mà chưa chọn: khoá thêm giỏ / mua ngay / đăng ký (contract class-selection, Web mục 1).
  const classNeedsPick = Boolean(classSelection?.required && !pickedClassId);
  // Còn đang tải danh sách lớp: chưa biết khoá có lớp hay không, nên khoá luôn (không để đăng ký miễn phí lọt không lớp).
  const classPending = Boolean(classSelection?.pending);
  const classBlocked = classNeedsPick || classPending;
  const intakeOnly = Boolean(classSelection?.intakeOnly);
  const classDescribedBy = classBlocked ? CLASS_PICK_REASON_ID : undefined;

  const discountPct =
    course.originalPrice && course.originalPrice > course.price
      ? Math.round((1 - course.price / course.originalPrice) * 100)
      : 0;

  /** Khách chưa đăng nhập bấm mua/thêm giỏ → sang login, quay lại đúng khoá học sau khi đăng nhập. */
  function goToLoginWithReturn() {
    router.push(`/login?redirect=${encodeURIComponent(`/courses/${course.slug}`)}`);
  }

  function handleCartToggle() {
    if (isSessionPending || isParent) return;
    if (!isAuthenticated) {
      // UX-A-03: giữ ý định thêm giỏ qua bước đăng nhập (xem lib/pending-cart-intent.ts).
      savePendingCartIntent(courseId, course.slug, Date.now(), pickedClassId);
      toast.info("Đăng nhập để thêm vào giỏ");
      goToLoginWithReturn();
      return;
    }
    if (inCart) {
      removeFromCartMutation.mutate(courseId);
    } else if (!classBlocked) {
      addToCartMutation.mutate(pickedClassId ? { courseId, classId: pickedClassId } : courseId);
    }
  }

  function handleBuyNowClick() {
    if (isSessionPending || isParent || classBlocked) return;
    if (!isAuthenticated) {
      goToLoginWithReturn();
      return;
    }
    setCheckoutOpen(true);
  }

  /**
   * Đóng/mở CheckoutModal. Khi ĐÓNG (huỷ, hoặc do handleCheckoutConfirm tự
   * đóng sau khi tạo đơn xong) -> sinh idempotency_key MỚI cho phiên checkout
   * tiếp theo, để lần mua sau không vô tình tái dùng key của lần mua trước.
   */
  function handleCheckoutOpenChange(nextOpen: boolean) {
    if (!nextOpen) {
      idempotencyKeyRef.current = uuidv4();
    }
    setCheckoutOpen(nextOpen);
  }

  /** onConfirm thật của CheckoutModal — tạo đơn qua API order (source=buy_now). */
  async function handleCheckoutConfirm(_paymentMethod: string, voucherCode?: string) {
    // Lớp vừa hết chỗ trong lúc modal mở (danh sách tải lại, lựa chọn bị bỏ): không cho tạo đơn thiếu lớp, và nói rõ vì sao đóng.
    if (classBlocked) {
      handleCheckoutOpenChange(false);
      toast.info(
        classPending ? CLASS_LIST_PENDING_TEXT : "Lớp bạn chọn vừa hết chỗ hoặc không còn mở, vui lòng chọn lớp khác."
      );
      return;
    }
    try {
      const order = await createOrderMutation.mutateAsync({
        source: "buy_now",
        course_ids: [courseId],
        coupon_code: voucherCode,
        ...(pickedClassId ? { class_selections: [{ course_id: courseId, class_id: pickedClassId }] } : {}),
        idempotency_key: idempotencyKeyRef.current,
      });

      // Đơn tạo THÀNH CÔNG -> đóng modal (đồng thời sinh key mới cho lần
      // mua tiếp theo qua handleCheckoutOpenChange). Lỗi thì KHÔNG đóng — xem
      // catch bên dưới, giữ nguyên key để bấm lại (retry) không tạo đơn trùng.
      handleCheckoutOpenChange(false);

      if (Number(order.total_amount) <= 0) {
        // Đơn 0đ (voucher giảm 100%) — cùng cơ chế với app/(app)/checkout/page.tsx:
        // backend hiện chưa tự hoàn tất đơn 0đ, điều hướng thẳng sang trang thành công.
        toast.success("Đặt hàng thành công!");
        router.push(`/checkout/success?order_id=${order.id}`);
        return;
      }

      setActiveOrder(order);
      setPaymentDialogOpen(true);
    } catch (error) {
      if (isNoOpenClassError(error)) {
        // Lớp cuối vừa đóng/đầy trong lúc modal mở: useCreateOrder đã tải lại danh sách lớp, trang đổi sang "đăng ký nhận thông báo".
        handleCheckoutOpenChange(false);
        toast.error(NO_OPEN_CLASS_MESSAGE);
        return;
      }
      if (isClassConflictError(error)) {
        // Đóng modal (sinh key mới): danh sách lớp đã được tải lại, trang khoá bỏ lựa chọn cũ và khoá nút mua tới khi chọn lại.
        handleCheckoutOpenChange(false);
        // Tên lớp lấy từ body lỗi của backend trước (đúng lớp bị từ chối), rồi mới đến lớp đang chọn trên trang.
        toast.error(
          `Lớp ${conflictClassName(error) ?? classSelection?.className ?? "đã chọn"} ${classConflictReason(error)}, chọn lớp khác.`
        );
        return;
      }
      // Lỗi tạo đơn đã có toast riêng trong useCreateOrder.onError. Modal vẫn
      // MỞ, idempotency_key GIỮ NGUYÊN — bấm lại (retry) dùng đúng key cũ,
      // backend coi là cùng 1 yêu cầu trong TTL, không tạo đơn thứ 2.
      console.error("Buy now checkout error:", error);
    }
  }

  function handleRetryExpiredOrder() {
    setPaymentDialogOpen(false);
    setActiveOrder(null);
    // Đơn cũ đã hết hạn (khác hẳn lỗi tạo đơn ở trên) — idempotency_key hiện
    // tại ĐÃ được đổi mới ngay sau khi đơn cũ tạo thành công (xem
    // handleCheckoutOpenChange trong handleCheckoutConfirm), nên mở lại modal
    // ở đây chắc chắn dùng key mới, tránh backend trả lại đúng đơn cũ đã hết hạn.
    setCheckoutOpen(true);
  }

  const courseIncludes = [
    { icon: Clock, label: `${formatDuration(course.duration)} video` },
    { icon: BookOpen, label: `${course.lessonCount} bài học` },
    { icon: Infinity, label: "Truy cập trọn đời" },
    { icon: Award, label: "Chứng chỉ hoàn thành" },
    { icon: RefreshCw, label: "Cập nhật thường xuyên" },
  ];

  return (
    <>
      <CheckoutModal
        open={checkoutOpen}
        onOpenChange={handleCheckoutOpenChange}
        course={course}
        initialVoucherCode={voucherResult?.voucher?.code}
        onConfirm={handleCheckoutConfirm}
        isConfirming={createOrderMutation.isPending}
        selectedClass={pickedClassId ? { name: classSelection?.className ?? "Lớp đã chọn", openClass: classSelection?.openClass } : null}
      />

      <OrderPaymentDialog
        orderId={activeOrder?.id ?? null}
        amount={activeOrder ? Number(activeOrder.total_amount) : course.price}
        open={paymentDialogOpen}
        onOpenChange={setPaymentDialogOpen}
        onPaid={() => {
          setPaymentDialogOpen(false);
          if (activeOrder) {
            toast.success("Thanh toán thành công!");
            router.push(`/checkout/success?order_id=${activeOrder.id}`);
          }
        }}
        onRetryExpired={handleRetryExpiredOrder}
      />

      {/* B8 (QA vòng 2, mobile): trên màn hẹp sidebar xếp xuống cuối trang (giá + "Mua ngay" ở
          y≈2358px) nên thêm thanh mua cố định ở đáy; ẩn khi thẻ giá chính đang trong màn hình.
          Nằm TRÊN thanh điều hướng nổi của mobile (layout/bottom-nav.tsx: fixed bottom-4, cao ~68px, tức
          mép trên cách đáy ~84px), đặt bottom-0 thì bị nó đè mất nút mua.
          QA-A-18: bản cũ (bottom-24, 2 dòng giá, py-3) cao 72px, cộng thanh điều hướng thành khối ~170px che
          nội dung ở 390px. Nay một dòng (giá + giá gốc cạnh nhau, nút size sm), sát ngay trên thanh điều hướng
          và cùng lề với nó để hai thanh đọc như một khối: tổng còn ~140px. */}
      {!isParent && !enrollmentPending && !isEnrolled && !isFree && !intakeOnly && !isPurchaseCardVisible && (
        <div
          data-testid="mobile-buy-bar"
          className="fixed bottom-[5.5rem] left-2 right-2 z-40 flex items-center justify-between gap-3 rounded-2xl border border-border bg-card px-4 py-2 shadow-md sm:left-4 sm:right-4 lg:hidden"
        >
          <p className="flex min-w-0 items-baseline gap-2">
            <span className="text-base font-bold text-foreground">{formatCurrency(course.price)}</span>
            {discountPct > 0 && course.originalPrice && (
              <span className="truncate text-xs text-muted-foreground line-through">{formatCurrency(course.originalPrice)}</span>
            )}
          </p>
          {/* Thẻ giá (và lý do khoá nút) nằm ngoài màn hình khi thanh này hiện, nên khoá im lặng là ngõ cụt: cần chọn lớp thì nút
              thành "Chọn lớp" (luôn bấm được) và đưa người mua tới mục chọn lớp; đang tải danh sách thì nói thẳng lý do. */}
          {classNeedsPick ? (
            <Button
              size="sm"
              className="shrink-0 bg-primary-600 text-white hover:bg-primary-700"
              onClick={focusClassPicker}
              aria-controls={CLASS_PICKER_SECTION_ID}
            >
              Chọn lớp
            </Button>
          ) : (
            <Button
              size="sm"
              className="shrink-0 bg-primary-600 text-white hover:bg-primary-700"
              onClick={handleBuyNowClick}
              isLoading={isSessionPending}
              disabled={classBlocked}
            >
              {/* Cùng một động từ với nút ở thẻ giá ("Mua ngay"), không phải "Mua khoá học" (QA4 S19). */}
              {classPending ? "Đang tải lớp…" : "Mua ngay"}
            </Button>
          )}
        </div>
      )}

      {/* Khoá theo lớp chưa mở lớp: thanh mua bị ẩn nên thay bằng thanh "Nhận thông báo khai giảng" (cùng quy tắc ẩn khi thẻ giá đang hiện). */}
      {!isParent && !isEnrolled && intakeOnly && !isPurchaseCardVisible && (
        <CourseIntakeMobileBar courseId={courseId} courseSlug={course.slug} />
      )}

      <div className="sticky top-28 space-y-4">
        <div ref={purchaseCardRef} className="overflow-hidden rounded-2xl border border-border bg-card shadow-md">
          {/* Video preview thumbnail */}
          <div className="relative aspect-video cursor-pointer overflow-hidden bg-gray-900">
            <img
              src={course.thumbnail}
              alt={course.title}
              className="h-full w-full object-cover opacity-80"
            />
            <div className="absolute inset-0 flex items-center justify-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-full bg-white/90 shadow-lg transition-transform hover:scale-110">
                <Play className="h-6 w-6 text-primary-600 ml-0.5" />
              </div>
            </div>
            {courseHasTrial && !isEnrolled && !isParent && (
              <Button
                type="button"
                variant="ghost"
                onClick={onTrial}
                className="absolute bottom-3 left-1/2 h-auto -translate-x-1/2 rounded-full bg-black/60 px-4 py-1.5 text-xs text-white backdrop-blur-sm hover:bg-black/75 hover:text-white"
              >
                Xem thử miễn phí
              </Button>
            )}
          </div>

          <div className="p-5">
            {/* Price section - hidden when enrolled */}
            {!isEnrolled && !isFree && (
              <div className="mb-4">
                <div className="flex items-end gap-2">
                  <span className="text-3xl font-bold text-foreground">
                    {formatCurrency(course.price)}
                  </span>
                  {discountPct > 0 && course.originalPrice && (
                    <>
                      <span className="text-base text-muted-foreground line-through">
                        {formatCurrency(course.originalPrice)}
                      </span>
                      <Badge className="rounded-full bg-red-100 px-2 py-0.5 text-xs font-bold text-red-600 dark:bg-red-500/15 dark:text-red-400">
                        -{discountPct}%
                      </Badge>
                    </>
                  )}
                </div>
              </div>
            )}

            {classBlocked && <ClassPickReason pending={classPending} />}

            {/* CTA buttons */}
            <div className="space-y-2.5">
              {isParent ? (
                <ParentBuyForChildPanel
                  course={{ id: courseId, title: course.title, price: course.price, deliveryMode: normalizeDeliveryMode(course.deliveryMode) }}
                />
              ) : enrollmentPending ? (
                <div role="status" aria-busy="true">
                  <span className="sr-only">Đang kiểm tra trạng thái ghi danh…</span>
                  <Skeleton className="h-11 w-full rounded-lg" aria-hidden="true" />
                </div>
              ) : isEnrolled ? (
                /* State 4: Already enrolled */
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-sm text-muted-foreground">
                    <span>Tiến độ</span>
                    <span className="font-medium">{progress}%</span>
                  </div>
                  <div className="mb-3 h-2 overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full bg-primary-500 transition-all"
                      style={{ width: `${progress}%` }}
                    />
                  </div>
                  <Button
                    className="w-full bg-primary-600 hover:bg-primary-700 text-white"
                    size="lg"
                    onClick={onStartLearning}
                  >
                    {/* Vừa đăng ký (0%) là "Bắt đầu học", chỉ khi đã có tiến độ mới là "Tiếp tục học" (QA3 Q17) */}
                    {progress > 0 ? "Tiếp tục học" : "Bắt đầu học"}
                  </Button>
                </div>
              ) : intakeOnly ? (
                /* Khoá học theo lớp chưa mở lớp: không có nút mua, chỉ đăng ký nhận thông báo khai giảng */
                <CourseIntakePanel courseId={courseId} courseSlug={course.slug} />
              ) : isFree ? (
                /* State 1: Free course */
                <Button
                  className="w-full bg-primary-600 hover:bg-primary-700 text-white"
                  size="lg"
                  onClick={onEnroll}
                  isLoading={isSessionPending}
                  loadingText={SESSION_PENDING_LABEL}
                  disabled={classBlocked}
                  aria-describedby={classDescribedBy}
                >
                  Đăng ký miễn phí
                </Button>
              ) : (
                /* State 2 & 3: Paid course */
                <>
                  <Button
                    className={cn(
                      "w-full gap-2",
                      inCart
                        ? "bg-muted text-foreground hover:bg-muted-foreground/20"
                        : "bg-primary-600 hover:bg-primary-700 text-white"
                    )}
                    size="lg"
                    onClick={handleCartToggle}
                    disabled={
                      addToCartMutation.isPending || removeFromCartMutation.isPending || (!inCart && classBlocked)
                    }
                    aria-describedby={inCart ? undefined : classDescribedBy}
                    isLoading={isSessionPending}
                    loadingText={SESSION_PENDING_LABEL}
                  >
                    <ShoppingCart className="h-4 w-4" />
                    {inCart ? "Đã thêm vào giỏ hàng" : "Thêm vào giỏ hàng"}
                  </Button>
                  <Button
                    variant="outline"
                    className="w-full border-primary-300 text-primary-700 hover:bg-primary-50 dark:border-primary-500/30 dark:text-primary-300 dark:hover:bg-primary-500/10"
                    size="lg"
                    onClick={handleBuyNowClick}
                    disabled={isSessionPending || classBlocked}
                    aria-describedby={classDescribedBy}
                  >
                    Mua ngay
                  </Button>
                </>
              )}
            </div>

            {/* B5 (QA vòng 2 N4, chủ dự án chốt Q9): bỏ cam kết "hoàn tiền trong 7 ngày" vì
                không có chính sách/nút nào thực hiện nó; hoàn tiền là admin xử lý thủ công. */}
            {!isParent && !enrollmentPending && !isEnrolled && !isFree && !intakeOnly && (
              <p className="mt-3 text-center text-xs text-muted-foreground">
                Cần hỗ trợ hoặc hoàn tiền? Vui lòng liên hệ bộ phận hỗ trợ.
              </p>
            )}
          </div>
        </div>

        {/* Course includes box */}
        <div className="rounded-2xl border border-border bg-card p-5 shadow-sm">
          <h3 className="mb-3 font-semibold text-foreground">Khoá học này bao gồm:</h3>
          <ul className="space-y-2">
            {courseIncludes.map(({ icon: Icon, label }) => (
              <li key={label} className="flex items-center gap-2.5 text-sm text-muted-foreground">
                <Icon className="h-4 w-4 flex-shrink-0 text-muted-foreground" />
                {label}
              </li>
            ))}
          </ul>
        </div>

        {/* Voucher - only for unenrolled paid courses */}
        {!isParent && !enrollmentPending && !isEnrolled && !isFree && !intakeOnly && (
          <div className="rounded-2xl border border-border/70 bg-card p-5 shadow-sm">
            <h3 className="mb-3 font-semibold text-foreground">Mã giảm giá</h3>
            {/* subtotal = giá khoá: thiếu thì mặc định 0 và voucher có đơn tối thiểu luôn bị từ chối (cùng lỗi A-05 ở
                dialog Mua ngay). Kết quả được giữ lại để "Mua ngay" mở dialog với voucher đã áp, không bắt nhập lại. */}
            <VoucherInput courseIds={[String(course.id)]} subtotal={course.price} onApplied={setVoucherResult} />
          </div>
        )}
      </div>
    </>
  );
}

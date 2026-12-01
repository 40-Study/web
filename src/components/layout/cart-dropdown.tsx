"use client";

import { useState, useRef, useEffect } from "react";
import Link from "next/link";
import { SafeImage } from "@/components/ui/safe-image";
import { ShoppingCart, Trash2, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useCart, useRemoveFromCart } from "@/hooks/queries/use-cart";
import { useCartStore } from "@/stores/cart.store";
import { CartItemPrice } from "@/components/cart/cart-item-price";
import { CourseThumbnailPlaceholder } from "@/components/course/course-thumbnail-placeholder";
import { cn } from "@/lib/utils";

function formatPrice(price: number): string {
  return new Intl.NumberFormat("vi-VN", {
    style: "currency",
    currency: "VND",
  }).format(price);
}

export function CartDropdown() {
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const { data: cartData, isLoading } = useCart();
  const removeFromCart = useRemoveFromCart();
  const { syncFromApi } = useCartStore();

  // Sync cart data to store
  useEffect(() => {
    if (cartData) {
      syncFromApi(cartData);
    }
  }, [cartData, syncFromApi]);

  const items = cartData?.items ?? [];
  const total = cartData?.total ?? 0;
  const itemCount = cartData?.total_item ?? 0;

  // Close dropdown when clicking outside
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  return (
    <div className="relative" ref={dropdownRef}>
      {/* Cart button */}
      <button
        className="relative p-2 text-muted-foreground hover:bg-muted rounded-full transition-colors"
        onClick={() => setIsOpen((v) => !v)}
        aria-label="Giỏ hàng"
      >
        <ShoppingCart className="w-5 h-5" />
        {itemCount > 0 && (
          <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 bg-primary-500 text-white text-[10px] font-bold rounded-full flex items-center justify-center leading-none">
            {itemCount > 99 ? "99+" : itemCount}
          </span>
        )}
      </button>

      {/* Dropdown */}
      {isOpen && (
        <div className="absolute right-0 top-12 w-80 bg-popover rounded-2xl shadow-raised border border-border z-50 overflow-hidden">
          {/* Header */}
          <div className="px-4 py-3 border-b border-border">
            <div className="flex items-center justify-between">
              <p className="font-semibold text-foreground">
                Giỏ hàng ({itemCount})
              </p>
              {itemCount > 0 && (
                <Link
                  href="/cart"
                  className="text-xs text-primary-600 hover:underline font-medium dark:text-primary-400"
                  onClick={() => setIsOpen(false)}
                >
                  Xem tất cả
                </Link>
              )}
            </div>
          </div>

          {/* Content */}
          <div className="max-h-80 overflow-y-auto">
            {isLoading ? (
              <div className="flex items-center justify-center py-8">
                <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
              </div>
            ) : items.length === 0 ? (
              <div className="py-8 text-center">
                <ShoppingCart className="w-12 h-12 mx-auto text-muted-foreground mb-3" />
                <p className="text-sm text-muted-foreground">Giỏ hàng trống</p>
                <Link href="/courses" onClick={() => setIsOpen(false)}>
                  <Button variant="link" className="mt-2 text-primary-600 dark:text-primary-400">
                    Khám phá khoá học
                  </Button>
                </Link>
              </div>
            ) : (
              <div className="divide-y divide-border">
                {items.slice(0, 5).map((item) => (
                  <div
                    key={item.id}
                    className="flex items-start gap-3 p-3 hover:bg-muted transition-colors"
                  >
                    {/* Thumbnail */}
                    <div className="relative w-16 h-12 rounded-lg overflow-hidden flex-shrink-0 bg-muted">
                      {item.course?.thumbnail ? (
                        <SafeImage
                          src={item.course.thumbnail}
                          alt={item.course.title || ""}
                          fill
                          sizes="64px"
                          className="object-cover"
                        />
                      ) : (
                        <CourseThumbnailPlaceholder iconClassName="h-5 w-5" />
                      )}
                    </div>

                    {/* Info */}
                    <div className="flex-1 min-w-0">
                      <Link
                        href={`/courses/${item.course_id}`}
                        className="text-sm font-medium text-foreground line-clamp-2 hover:text-primary-600 transition-colors dark:hover:text-primary-400"
                        onClick={() => setIsOpen(false)}
                      >
                        {item.course?.title || "Khoá học"}
                      </Link>
                      <p className="text-sm font-semibold text-primary-600 mt-0.5 dark:text-primary-400">
                        <CartItemPrice item={item} />
                      </p>
                    </div>

                    {/* Remove button */}
                    <button
                      className={cn(
                        "p-1.5 text-muted-foreground hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-lg transition-colors dark:hover:text-red-400",
                        removeFromCart.isPending && "opacity-50 pointer-events-none"
                      )}
                      onClick={() => removeFromCart.mutate(item.course_id)}
                      aria-label="Xoá khỏi giỏ hàng"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}

                {items.length > 5 && (
                  <div className="px-4 py-2 text-center">
                    <p className="text-xs text-muted-foreground">
                      +{items.length - 5} khoá học khác
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Footer */}
          {items.length > 0 && (
            <div className="p-4 border-t border-border bg-muted">
              <div className="flex items-center justify-between mb-3">
                <span className="text-sm text-muted-foreground">Tổng cộng:</span>
                <span className="text-lg font-bold text-foreground">
                  {formatPrice(total)}
                </span>
              </div>
              <Link href="/checkout" onClick={() => setIsOpen(false)}>
                <Button className="w-full bg-primary-600 hover:bg-primary-700">
                  Thanh toán
                </Button>
              </Link>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

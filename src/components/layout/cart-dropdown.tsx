"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { SafeImage } from "@/components/ui/safe-image";
import { ShoppingCart, Trash2, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useCart, useRemoveFromCart } from "@/hooks/queries/use-cart";
import { useCartStore } from "@/stores/cart.store";
import { CartItemPrice } from "@/components/cart/cart-item-price";
import { CourseThumbnailPlaceholder } from "@/components/course/course-thumbnail-placeholder";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";

function formatPrice(price: number): string {
  return new Intl.NumberFormat("vi-VN", {
    style: "currency",
    currency: "VND",
  }).format(price);
}

export function CartDropdown() {
  const [isOpen, setIsOpen] = useState(false);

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

  return (
    <Popover open={isOpen} onOpenChange={setIsOpen}>
      {/* Cart button */}
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="relative h-9 w-9 rounded-full text-muted-foreground hover:bg-muted"
          aria-label="Giỏ hàng"
        >
          <ShoppingCart className="w-5 h-5" />
          {itemCount > 0 && (
            <Badge className="absolute -top-0.5 -right-0.5 flex h-[18px] min-w-[18px] items-center justify-center bg-primary-500 px-1 py-0 text-[10px] font-bold leading-none text-white">
              {itemCount > 99 ? "99+" : itemCount}
            </Badge>
          )}
        </Button>
      </PopoverTrigger>

      {/* Dropdown */}
      <PopoverContent align="end" sideOffset={8} className="w-80 overflow-hidden rounded-2xl p-0">
        <div>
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
                <Button asChild variant="link" className="mt-2 text-primary-600 dark:text-primary-400">
                  <Link href="/courses" onClick={() => setIsOpen(false)}>
                    Khám phá khoá học
                  </Link>
                </Button>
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
                    <Button
                      type="button"
                      variant="destructiveGhost"
                      size="icon"
                      className={cn(
                        "h-8 w-8 text-muted-foreground",
                        removeFromCart.isPending && "opacity-50 pointer-events-none"
                      )}
                      onClick={() => removeFromCart.mutate(item.course_id)}
                      aria-label="Xoá khỏi giỏ hàng"
                    >
                      <Trash2 className="w-4 h-4" />
                    </Button>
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
              <Button asChild className="w-full bg-primary-600 hover:bg-primary-700">
                <Link href="/checkout" onClick={() => setIsOpen(false)}>
                  Thanh toán
                </Link>
              </Button>
            </div>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}

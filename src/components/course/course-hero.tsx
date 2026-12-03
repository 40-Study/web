"use client";

import { useState } from "react";
import { Star, Play, Heart, Clock, Users, BookOpen } from "lucide-react";
import { cn, formatCurrency } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { CheckoutModal } from "@/components/checkout/checkout-modal";
import { CourseDetail } from "@/types/course";

interface CourseHeroProps {
  course: CourseDetail;
  isEnrolled?: boolean;
  progress?: number;
  onEnroll?: () => void;
  onPreview?: () => void;
  onStartLearning?: () => void;
  onTrial?: () => void;
  onBuyNow?: () => void;
  className?: string;
}

function formatDuration(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  if (hours === 0) return `${mins} phút`;
  if (mins === 0) return `${hours} giờ`;
  return `${hours} giờ ${mins} phút`;
}

export function CourseHero({
  course,
  isEnrolled = false,
  progress = 0,
  onEnroll,
  onPreview,
  onStartLearning,
  onTrial,
  onBuyNow,
  className,
}: CourseHeroProps) {
  const [checkoutOpen, setCheckoutOpen] = useState(false);

  function handleBuyNow() {
    setCheckoutOpen(true);
    onBuyNow?.();
  }

  return (
    <>
    <CheckoutModal
      open={checkoutOpen}
      onOpenChange={setCheckoutOpen}
      course={course}
    />
    <div
      className={cn(
        "bg-gradient-to-br from-primary-800 via-primary-900 to-primary-950 text-white",
        className
      )}
    >
      <div className="container mx-auto px-4 py-10 md:py-14">
        <div className="grid md:grid-cols-2 gap-10 items-center">
          {/* Thumbnail with play button */}
          <div className="relative aspect-video rounded-2xl overflow-hidden shadow-2xl ring-1 ring-white/10">
            <img
              src={course.thumbnail}
              alt={course.title}
              className="w-full h-full object-cover"
            />
            <Button
              type="button"
              variant="ghost"
              onClick={onPreview}
              aria-label="Xem trước khoá học"
              className="group absolute inset-0 h-full w-full rounded-none bg-black/30 p-0 hover:bg-black/40 active:scale-100"
            >
              <div className="w-16 h-16 rounded-full bg-white/90 flex items-center justify-center group-hover:scale-110 transition-transform">
                <Play className="h-8 w-8 text-primary-600 ml-1" />
              </div>
            </Button>
          </div>

          {/* Course info */}
          <div>
            {/* Category Badge */}
            <span className="inline-block bg-white/15 backdrop-blur-sm text-white text-sm font-medium px-4 py-1.5 rounded-full mb-4">
              {course.category.name}
            </span>

            {/* Title */}
            <h1 className="text-3xl md:text-4xl font-bold mb-3">
              {course.title}
            </h1>

            {/* Description */}
            <p className="text-lg opacity-90 mb-4 line-clamp-2">
              {course.description}
            </p>

            {/* Stats */}
            <div className="flex flex-wrap items-center gap-4 mb-4">
              <div className="flex items-center gap-1">
                <Star className="h-5 w-5 fill-yellow-400 text-yellow-400" />
                <span className="font-bold">{course.rating.toFixed(1)}</span>
                <span className="opacity-75">({course.reviewCount} đánh giá)</span>
              </div>
              <span className="opacity-75">•</span>
              <div className="flex items-center gap-1 opacity-75">
                <Users className="h-4 w-4" />
                <span>{course.studentCount.toLocaleString()} học viên</span>
              </div>
            </div>

            {/* Course Meta */}
            <div className="flex flex-wrap gap-4 mb-4 text-sm opacity-90">
              <div className="flex items-center gap-1">
                <Clock className="h-4 w-4" />
                <span>{formatDuration(course.duration)}</span>
              </div>
              <div className="flex items-center gap-1">
                <BookOpen className="h-4 w-4" />
                <span>{course.lessonCount} bài học</span>
              </div>
              <span className="capitalize">
                {course.level === "beginner"
                  ? "Cơ bản"
                  : course.level === "intermediate"
                  ? "Trung cấp"
                  : "Nâng cao"}
              </span>
            </div>

            {/* Instructor */}
            <div className="flex items-center gap-3 mb-6">
              <img
                src={course.instructor.avatar}
                alt={course.instructor.name}
                className="w-10 h-10 rounded-full"
              />
              <span>
                Giảng viên:{" "}
                <strong className="text-white">{course.instructor.name}</strong>
              </span>
            </div>

            {/* CTA */}
            {isEnrolled ? (
              <div className="space-y-3">
                <div>
                  <div className="mb-1 flex justify-between text-sm">
                    <span>Tiến độ học tập</span>
                    <span>{progress}%</span>
                  </div>
                  <div className="h-2.5 overflow-hidden rounded-full bg-white/20">
                    <div
                      className="h-full bg-xp transition-all duration-300"
                      style={{ width: `${progress}%` }}
                    />
                  </div>
                </div>
                <Button
                  size="lg"
                  className="w-full bg-white text-primary-900 hover:bg-white/90 md:w-auto"
                  onClick={onStartLearning}
                >
                  Vào học
                </Button>
              </div>
            ) : course.price === 0 ? (
              <div className="flex flex-wrap items-center gap-3">
                <Button
                  size="lg"
                  className="flex-1 bg-white text-primary-900 hover:bg-white/90 md:flex-none"
                  onClick={onEnroll}
                >
                  Đăng ký miễn phí
                </Button>
                <Button
                  size="lg"
                  variant="outline"
                  className="border-white text-white hover:bg-white/10"
                  aria-label="Lưu vào danh sách yêu thích"
                >
                  <Heart className="h-5 w-5" />
                </Button>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-3">
                <Button
                  size="lg"
                  className="bg-white text-primary-900 hover:bg-white/90"
                  onClick={onTrial}
                >
                  Học thử
                </Button>
                <Button
                  size="lg"
                  className="bg-yellow-400 text-gray-900 hover:bg-yellow-300"
                  onClick={handleBuyNow}
                >
                  Mua ngay - {formatCurrency(course.price)}
                </Button>
                <Button
                  size="lg"
                  variant="outline"
                  className="border-white text-white hover:bg-white/10"
                  aria-label="Lưu vào danh sách yêu thích"
                >
                  <Heart className="h-5 w-5" />
                </Button>
              </div>
            )}

            {/* Original Price */}
            {!isEnrolled &&
              course.originalPrice &&
              course.originalPrice > course.price && (
                <p className="mt-2 text-sm opacity-75">
                  <span className="line-through">
                    {formatCurrency(course.originalPrice)}
                  </span>
                  <span className="ml-2 text-xp-light font-medium">
                    Tiết kiệm{" "}
                    {Math.round(
                      (1 - course.price / course.originalPrice) * 100
                    )}
                    %
                  </span>
                </p>
              )}
          </div>
        </div>
      </div>
    </div>
    </>
  );
}

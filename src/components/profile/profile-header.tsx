"use client";

import Link from "next/link";
import { Camera, Pencil } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ProfileFriendAction } from "@/components/friends/profile-friend-action";
import { cn, formatDate } from "@/lib/utils";
import { formatVnDateOnly } from "@/lib/vn-datetime";

export interface User {
  id: string;
  fullName: string;
  username: string;
  email?: string;
  avatar?: string;
  bio?: string;
  level: number;
  totalXP: number;
  streak: number;
  createdAt: Date | string;
}

export interface UserStats {
  streak: number;
  coursesCompleted: number;
  achievements: number;
  lessonsCompleted: number;
  totalStudyTime: number; // in minutes
}

interface ProfileHeaderProps {
  user: User;
  isOwnProfile: boolean;
  stats: UserStats;
  /**
   * false: ẩn level/XP/streak và dải thống kê học tập. Phụ huynh không học nên các số 0 này vô nghĩa
   * (P-05, QA3 261104).
   */
  showLearningStats?: boolean;
  /** Thông tin liên hệ lấy từ /auth/me; chỉ hiện khi xem hồ sơ của chính mình. */
  contact?: { email?: string; phone?: string; dateOfBirth?: string };
  className?: string;
}

/** Số đầy đủ theo vi-VN ("1.850"), cùng cách viết với bảng xếp hạng và banner XP; không rút gọn "1.9K" làm lệch số. */
function formatNumber(num: number): string {
  return Math.round(num).toLocaleString("vi-VN");
}

/** Hồ sơ của chính mình: sửa thông tin và ảnh đại diện đều ở Cài đặt > Hồ sơ (QA5 Q5-T01). */
export const EDIT_PROFILE_HREF = "/settings?section=profile";

export function ProfileHeader({
  user,
  isOwnProfile,
  stats,
  showLearningStats = true,
  contact,
  className,
}: ProfileHeaderProps) {
  const contactItems = isOwnProfile
    ? [
        contact?.email,
        contact?.phone,
        contact?.dateOfBirth ? `Sinh ngày ${formatVnDateOnly(contact.dateOfBirth)}` : undefined,
      ].filter((item): item is string => Boolean(item))
    : [];
  return (
    <div
      className={cn(
        "bg-primary-600 text-white",
        className
      )}
    >
      <div className="container mx-auto px-4 py-8">
        <div className="flex flex-col md:flex-row items-center gap-6">
          {/* Avatar */}
          <div className="relative">
            <Avatar
              size="xl"
              src={user.avatar}
              fallback={user.fullName}
              className="w-28 h-28 rounded-full border-4 border-white shadow-xl [&>div:first-child]:h-full [&>div:first-child]:w-full"
            />
            {showLearningStats && user.streak > 0 && (
              <div className="absolute -bottom-2 -right-2 bg-orange-500 rounded-full p-2 shadow-lg">
                <span className="text-xl">🔥</span>
              </div>
            )}
            {isOwnProfile && (
              <Link
                href={EDIT_PROFILE_HREF}
                className="absolute bottom-0 right-0 bg-card rounded-full p-1.5 shadow-lg hover:bg-muted transition-colors"
                aria-label="Đổi ảnh đại diện trong Cài đặt"
              >
                <Camera className="h-4 w-4 text-muted-foreground" />
              </Link>
            )}
          </div>

          {/* Info */}
          <div className="flex-1 text-center md:text-left">
            <div className="flex items-center justify-center md:justify-start gap-3 mb-1 flex-wrap">
              <h1 className="text-2xl font-bold">{user.fullName}</h1>
              {showLearningStats && <Badge variant="level">Cấp {user.level}</Badge>}
            </div>
            <p className="text-white mb-2">@{user.username}</p>
            {user.bio && <p className="mb-3 max-w-lg">{user.bio}</p>}
            {contactItems.length > 0 && (
              <p data-testid="profile-contact" className="mb-3 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-sm md:justify-start">
                {contactItems.map((item) => (
                  <span key={item}>{item}</span>
                ))}
              </p>
            )}
            <div className="flex items-center justify-center md:justify-start gap-4 text-sm text-white">
              {showLearningStats && (
                <>
                  <span>{formatNumber(user.totalXP)} XP</span>
                  <span>•</span>
                </>
              )}
              <span>Tham gia {formatDate(user.createdAt)}</span>
            </div>
          </div>

          {/* Actions */}
          {isOwnProfile ? (
            <Button
              variant="outline"
              className="bg-transparent text-white border-white hover:bg-white/20 hover:text-white dark:bg-transparent dark:text-white dark:hover:bg-white/20"
              asChild
            >
              <Link href={EDIT_PROFILE_HREF}>
                <Pencil className="h-4 w-4 mr-2" />
                Chỉnh sửa hồ sơ
              </Link>
            </Button>
          ) : (
            // Nút "Theo dõi" cũ không có hành vi nào (không có backend) nên đã thay bằng kết bạn thật.
            // Chỉ STUDENT thấy; logic theo vai nằm trong ProfileFriendAction.
            <ProfileFriendAction userId={user.id} name={user.fullName} />
          )}
        </div>

        {/* Stats */}
        {showLearningStats && (
          <div className="flex justify-center md:justify-start gap-8 mt-8">
            <div className="text-center">
              <p className="text-3xl font-bold">{stats.streak}</p>
              <p className="text-sm text-white">Ngày streak</p>
            </div>
            <div className="text-center">
              <p className="text-3xl font-bold">{stats.coursesCompleted}</p>
              {/* QA-A-04: số này là khoá ĐÃ HOÀN THÀNH; nhãn "Khoá học" đọc thành "0 khoá" khi đang học 2 khoá. */}
              <p className="text-sm text-white">Khoá hoàn thành</p>
            </div>
            <div className="text-center">
              <p className="text-3xl font-bold">{stats.achievements}</p>
              <p className="text-sm text-white">Thành tích</p>
            </div>
            <div className="text-center hidden sm:block">
              <p className="text-3xl font-bold">{stats.lessonsCompleted}</p>
              <p className="text-sm text-white">Bài học</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

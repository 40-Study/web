"use client";

import { useMemo, useState } from "react";
import { useParams } from "next/navigation";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  ProfileHeader,
  ActivityHeatmap,
  FeaturedAchievements,
  TeacherProfileSummary,
} from "@/components/profile";
import { AchievementGlyph } from "@/components/profile/achievement-glyph";
import type { User, UserStats, FeaturedAchievement } from "@/components/profile";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { useMe, usePublicProfile } from "@/hooks/queries/use-auth";
import { mergeOwnProfile, type OwnProfileContact } from "./own-profile-merge";
import { useAuthStore } from "@/stores/auth.store";
import { normalizeRole } from "@/lib/routes";
import { formatCompletedMonth } from "@/lib/format-completed-month";
import { getInitials } from "@/lib/initials";
import { QueryState } from "@/components/common/query-state";
import { isMissingResourceError } from "@/components/admin/admin-not-found";
import { StaleDataNotice } from "@/components/common/stale-data-notice";

interface CompletedCourse {
  id: string;
  title: string;
  thumbnailUrl?: string;
  completedAt: Date;
}

function getAchievementRarity(category: string): FeaturedAchievement["rarity"] {
  switch (category) {
    case "special":
      return "legendary";
    case "social":
      return "epic";
    case "milestone":
      return "rare";
    default:
      return "common";
  }
}

function PublicProfilePageSkeleton() {
  return (
    <div className="min-h-screen bg-muted/50">
      <div className="bg-primary-600">
        <div className="container mx-auto px-4 py-8">
          <div className="flex flex-col md:flex-row items-center gap-6">
            <Skeleton variant="circular" className="h-28 w-28 bg-white/20" />
            <div className="flex-1 space-y-3 w-full max-w-xl">
              <Skeleton className="h-8 w-48 bg-white/20" />
              <Skeleton className="h-4 w-32 bg-white/20" />
              <Skeleton className="h-4 w-full bg-white/20" />
              <Skeleton className="h-4 w-56 bg-white/20" />
            </div>
          </div>
        </div>
      </div>

      <div className="container max-w-6xl mx-auto px-4 py-8 space-y-6">
        <Skeleton className="h-10 w-72" />
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-6">
            <Skeleton className="h-64 w-full" />
            <Skeleton className="h-72 w-full" />
          </div>
          <div className="space-y-6">
            <Skeleton className="h-56 w-full" />
            <Skeleton className="h-48 w-full" />
          </div>
        </div>
      </div>
    </div>
  );
}

export default function PublicProfilePage() {
  const params = useParams();
  const rawUserId = params.userId as string;
  const [activeTab, setActiveTab] = useState("overview");
  const { user: authUser, hasHydrated, activeRole } = useAuthStore();
  // QA 260927 S-P2: `/profile/me` gọi API public-profile với đúng chuỗi "me"
  // làm userId (400 "Hồ sơ không tồn tại") thay vì map sang id thật của người
  // đang đăng nhập. `usePublicProfile("")` tự vô hiệu hoá (enabled: Boolean),
  // nên trước khi store hydrate xong ta chỉ hiện skeleton, không gọi API sai.
  const userId = rawUserId === "me" ? (authUser?.id ?? "") : rawUserId;
  const { data, isLoading, error, refetch } = usePublicProfile(userId);
  const isOwnProfile = authUser?.id === userId;
  // Hồ sơ của chính mình: ghép thêm /auth/me để đủ và mới hơn bản công khai (xem own-profile-merge.ts).
  const { data: me } = useMe(isOwnProfile);

  const { user, contact } = useMemo<{ user: User | null; contact: OwnProfileContact | undefined }>(() => {
    if (!data) return { user: null, contact: undefined };

    const publicUser: User = {
      id: data.user_id,
      fullName: data.full_name || data.user_name,
      username: data.user_name,
      avatar: data.avatar_url,
      bio: data.bio,
      level: data.stats.level,
      totalXP: data.stats.total_points,
      streak: data.stats.current_streak,
      createdAt: data.joined_at,
    };
    return isOwnProfile ? mergeOwnProfile(publicUser, me) : { user: publicUser, contact: undefined };
  }, [data, isOwnProfile, me]);

  const stats = useMemo<UserStats | null>(() => {
    if (!data) return null;

    return {
      streak: data.stats.current_streak,
      coursesCompleted: data.stats.courses_completed,
      achievements: data.stats.achievement_count,
      lessonsCompleted: data.stats.lessons_completed,
      totalStudyTime: data.stats.total_study_time_minutes,
    };
  }, [data]);

  const achievements = useMemo<FeaturedAchievement[]>(() => {
    if (!data) return [];

    return data.featured_achievements.map((achievement) => ({
      id: achievement.id,
      name: achievement.name,
      iconUrl: achievement.icon_url,
      badgeUrl: achievement.badge_url,
      rarity: getAchievementRarity(achievement.category),
      unlockedAt: achievement.earned_at,
    }));
  }, [data]);

  const completedCourses = useMemo<CompletedCourse[]>(() => {
    if (!data) return [];

    return data.completed_courses.map((course) => ({
      id: course.id,
      title: course.title,
      thumbnailUrl: course.thumbnail_url,
      completedAt: new Date(course.completed_at),
    }));
  }, [data]);

  // "me" chưa resolve được (store chưa hydrate xong) -> query "" đang tắt, đợi
  // thay vì rơi xuống nhánh lỗi "Hồ sơ không tồn tại".
  if (rawUserId === "me" && !hasHydrated) {
    return <PublicProfilePageSkeleton />;
  }

  if (isLoading) {
    return <PublicProfilePageSkeleton />;
  }

  // Q10-STU-02: chỉ 404 (hoặc id sai định dạng) mới là "không tồn tại"; 5xx / mất mạng là lỗi tải → "Thử lại".
  const missing = !!error && isMissingResourceError(error);
  if (error && !missing && !data) {
    return (
      <div className="min-h-screen bg-muted/50 dark:bg-gray-900 flex items-center justify-center px-4">
        <div className="w-full max-w-md">
          <QueryState isError error={error} onRetry={() => refetch()}>
            {null}
          </QueryState>
        </div>
      </div>
    );
  }

  if (missing || !data || !user || !stats) {
    return (
      <div className="min-h-screen bg-muted/50 flex items-center justify-center px-4">
        <Card className="p-8 max-w-md w-full text-center">
          <h1 className="text-xl font-semibold text-foreground mb-2">
            Không tải được hồ sơ công khai
          </h1>
          <p className="text-muted-foreground">
            Hồ sơ này không tồn tại hoặc dữ liệu hiện chưa khả dụng.
          </p>
        </Card>
      </div>
    );
  }

  // Q10 #148 H1: refetch nền lỗi (không phải 404) mà còn hồ sơ cache thì giữ hồ sơ + báo "Thử lại", không nuốt lỗi.
  const staleNotice = error ? (
    <StaleDataNotice resourceLabel="hồ sơ" onRetry={() => refetch()} className="mt-4" />
  ) : null;

  // S6: hồ sơ riêng tư chỉ có tên + ảnh; không hiện số liệu 0 như thể người đó chưa học gì.
  if (data.is_private && !isOwnProfile) {
    return (
      <div className="min-h-screen bg-muted/50 dark:bg-gray-900 flex items-center justify-center px-4">
        <div className="w-full max-w-md">
        {staleNotice}
        <Card className="p-8 w-full text-center">
          <div className="mx-auto mb-4 h-20 w-20 rounded-full bg-primary-100 overflow-hidden flex items-center justify-center text-2xl font-semibold text-primary-700">
            {user.avatar ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={user.avatar} alt="" className="h-full w-full object-cover" />
            ) : (
              getInitials(user.fullName)
            )}
          </div>
          <h1 className="text-xl font-semibold text-foreground">{user.fullName}</h1>
          <p className="mt-2 text-muted-foreground">Người dùng này đã đặt hồ sơ ở chế độ riêng tư.</p>
        </Card>
        </div>
      </div>
    );
  }

  // P-05 (QA3 261104): phụ huynh không học nên hồ sơ của chính họ chỉ có phần danh tính, không có
  // level/XP/streak, thống kê, thành tích hay lịch sử hoạt động.
  if (isOwnProfile && normalizeRole(activeRole) === "PARENT") {
    return (
      <div className="min-h-screen bg-muted/50">
        <ProfileHeader user={user} isOwnProfile stats={stats} showLearningStats={false} contact={contact} />
        {staleNotice && <div className="container max-w-6xl mx-auto px-4">{staleNotice}</div>}
      </div>
    );
  }

  // Q4-T10: giảng viên xem hồ sơ của chính mình: thông tin giảng dạy thay cho cấp/XP/chuỗi ngày/huy hiệu học viên.
  if (isOwnProfile && normalizeRole(activeRole) === "TEACHER") {
    return (
      <div className="min-h-screen bg-muted/50 dark:bg-gray-900">
        <ProfileHeader user={user} isOwnProfile stats={stats} showLearningStats={false} contact={contact} />
        <div className="container max-w-6xl mx-auto px-4 py-8">
          {staleNotice}
          <TeacherProfileSummary />
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-muted/50">
      <ProfileHeader user={user} isOwnProfile={isOwnProfile} stats={stats} contact={contact} />

      <div className="container max-w-6xl mx-auto px-4 py-8">
        {staleNotice}
        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <TabsList className="mb-6">
            <TabsTrigger value="overview">Tổng quan</TabsTrigger>
            <TabsTrigger value="achievements">Thành tích</TabsTrigger>
            <TabsTrigger value="activity">Hoạt động</TabsTrigger>
          </TabsList>

          <TabsContent value="overview">
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <div className="lg:col-span-2 space-y-6">
                <FeaturedAchievements achievements={achievements} />

                <Card className="p-6">
                  <div className="flex items-center justify-between mb-4">
                    <h2 className="font-semibold text-foreground">
                      Hoạt động học tập
                    </h2>
                    <span className="text-sm text-muted-foreground">20 tuần gần nhất</span>
                  </div>
                  <ActivityHeatmap data={data.activity} weeks={20} />
                </Card>

                <Card className="p-6">
                  <h2 className="font-semibold mb-4 text-foreground">
                    Khoá học đã hoàn thành
                  </h2>
                  {completedCourses.length === 0 ? (
                    <p className="text-sm text-muted-foreground">Chưa hoàn thành khoá học nào.</p>
                  ) : (
                    <div className="space-y-3">
                      {completedCourses.map((course) => (
                        <div
                          key={course.id}
                          className="flex items-center justify-between gap-3 p-3 rounded-xl bg-muted/50 dark:bg-gray-800"
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            <div className="w-10 h-10 rounded-xl bg-green-500 flex items-center justify-center">
                              <span className="text-white text-lg">✓</span>
                            </div>
                            <div>
                              <p className="font-medium text-foreground">
                                {course.title}
                              </p>
                              <p className="text-xs text-muted-foreground">
                                {formatCompletedMonth(course.completedAt)}
                              </p>
                            </div>
                          </div>
                          <Badge variant="success" className="shrink-0 whitespace-nowrap">
                            Đã hoàn thành
                          </Badge>
                        </div>
                      ))}
                    </div>
                  )}
                </Card>
              </div>

              <div className="space-y-6">
                <Card className="p-6">
                  <h3 className="font-semibold mb-4 text-foreground">
                    Thống kê
                  </h3>
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <span className="text-muted-foreground">Tổng XP</span>
                      <Badge variant="xp">{user.totalXP.toLocaleString("vi-VN")} XP</Badge>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-muted-foreground">Cấp độ</span>
                      <Badge variant="level">Cấp {user.level}</Badge>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-muted-foreground">Chuỗi ngày học</span>
                      <Badge variant="streak">{stats.streak} ngày</Badge>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-muted-foreground">Khoá hoàn thành</span>
                      <span className="text-sm font-medium">{stats.coursesCompleted}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-muted-foreground">Thành tích</span>
                      <span className="text-sm font-medium">{stats.achievements}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-muted-foreground">Thời gian học</span>
                      <span className="text-sm font-medium">{stats.totalStudyTime} phút</span>
                    </div>
                  </div>
                </Card>

                <Card className="p-6">
                  <h3 className="font-semibold mb-4 text-foreground">
                    Huy hiệu nổi bật
                  </h3>
                  {achievements.length === 0 ? (
                    <p className="text-sm text-muted-foreground">Chưa mở khoá huy hiệu nào.</p>
                  ) : (
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                      {achievements.slice(0, 6).map((achievement) => (
                        <div
                          key={achievement.id}
                          className="aspect-square rounded-xl bg-yellow-500 flex items-center justify-center text-2xl text-white"
                          title={achievement.name}
                        >
                          <AchievementGlyph achievement={achievement} />
                        </div>
                      ))}
                    </div>
                  )}
                </Card>
              </div>
            </div>
          </TabsContent>

          <TabsContent value="achievements">
            <Card className="p-6">
              <h2 className="font-semibold mb-6 text-foreground">
                Toàn bộ thành tích ({stats.achievements})
              </h2>
              {achievements.length === 0 ? (
                <p className="text-sm text-muted-foreground">Chưa mở khoá thành tích nào.</p>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
                  {achievements.map((achievement) => (
                    <div
                      key={achievement.id}
                      className="text-center p-4 rounded-2xl bg-muted/50"
                    >
                      <div className="w-14 h-14 mx-auto rounded-xl bg-yellow-500 flex items-center justify-center text-2xl mb-2 shadow-lg text-white">
                        <AchievementGlyph achievement={achievement} />
                      </div>
                      <p className="text-sm font-medium text-foreground">
                        {achievement.name}
                      </p>
                      <Badge variant="outline" size="sm" className="mt-1 capitalize">
                        {achievement.rarity}
                      </Badge>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </TabsContent>

          <TabsContent value="activity">
            <Card className="p-6">
              <h2 className="font-semibold mb-4 text-foreground">
                Lịch sử hoạt động
              </h2>
              <ActivityHeatmap data={data.activity} weeks={52} />
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}

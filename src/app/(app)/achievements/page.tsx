"use client";

import { useMemo } from "react";
import {
  Award, Trophy, Flame, Shield, Zap, CheckCircle,
  ChevronRight, Star, Cloud, Monitor, Settings
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { QueryState } from "@/components/common/query-state";
import { cn } from "@/lib/utils";
import { useMyAchievements } from "@/hooks/queries/use-achievements";
import { useMe } from "@/hooks/queries/use-auth";
import { useAuthStore } from "@/stores/auth.store";
import { usePublicProfile } from "@/hooks/queries/use-user-stats";
import { useMyCertificates } from "@/hooks/queries/use-certificates";
import type { AchievementWithStatusDTO } from "@/services/achievement.service";
import type { PublicProfileActivity } from "@/services/user-stats.service";
import { getInitials } from "@/lib/initials";
import { StaleDataNotice } from "@/components/common/stale-data-notice";
import { staleQueries } from "@/components/common/stale-queries";

// ─── Types ─────────────────────────────────────────────────────────────────

type AchievementRarity = "common" | "rare" | "epic" | "legendary";

interface SkillData {
  name: string;
  value: number;
}

// ─── Helpers ───────────────────────────────────────────────────────────────

function deriveRarity(points: number): AchievementRarity {
  if (points >= 1000) return "legendary";
  if (points >= 200) return "epic";
  if (points >= 100) return "rare";
  return "common";
}

function getRarityConfig(rarity: AchievementRarity) {
  const configs = {
    common: { label: "PHỔ THÔNG", color: "bg-orange-700", textColor: "text-orange-600" },
    rare: { label: "HIẾM", color: "bg-gray-600", textColor: "text-muted-foreground" },
    epic: { label: "SỬ THI", color: "bg-purple-600", textColor: "text-purple-600" },
    legendary: { label: "HUYỀN THOẠI", color: "bg-yellow-700", textColor: "text-yellow-600" },
  };
  return configs[rarity];
}

// ─── Derive skill data from achievement categories ─────────────────────────

const CATEGORY_LABELS: Record<string, string> = {
  learning: "HỌC TẬP",
  streak: "KIÊN TRÌ",
  social: "CỘNG ĐỒNG",
  milestone: "CỘT MỐC",
  special: "ĐẶC BIỆT",
};

function deriveSkillsFromAchievements(achievements: AchievementWithStatusDTO[]): SkillData[] {
  const categoryMap = new Map<string, { total: number; sum: number }>();
  for (const a of achievements) {
    const cat = a.category || "learning";
    const entry = categoryMap.get(cat) || { total: 0, sum: 0 };
    entry.total += 1;
    entry.sum += a.progress ?? (a.unlocked ? 100 : 0);
    categoryMap.set(cat, entry);
  }

  const categories = Object.keys(CATEGORY_LABELS);
  return categories.map((cat) => {
    const entry = categoryMap.get(cat);
    const value = entry && entry.total > 0 ? Math.round(entry.sum / entry.total) : 0;
    return { name: CATEGORY_LABELS[cat], value };
  });
}

// ─── Helpers for heatmap ────────────────────────────────────────────────────

function buildHeatmapFromActivity(activity: PublicProfileActivity[]): number[] {
  // Build a map from date -> count
  const activityMap = new Map<string, number>();
  activity.forEach((item) => {
    activityMap.set(item.date, item.count);
  });

  // Generate last 365 days
  const result: number[] = [];
  const today = new Date();
  for (let i = 364; i >= 0; i--) {
    const date = new Date(today);
    date.setDate(date.getDate() - i);
    const dateStr = date.toISOString().split("T")[0];
    const count = activityMap.get(dateStr) || 0;
    // Normalize to 0-4 scale for colors
    result.push(Math.min(count, 4));
  }
  return result;
}

// ─── Components ────────────────────────────────────────────────────────────

function ProfileBanner({
  user,
  totalXp,
  streakDays,
  badgeCount,
  level = 1,
  levelProgress = 0
}: {
  user: { name?: string; avatar?: string; email?: string };
  totalXp: number;
  streakDays: number;
  badgeCount: number;
  level?: number;
  levelProgress?: number;
}) {
  // Cấp và % tiến độ do backend trả (user_points.level / level_progress) — nguồn DUY NHẤT, cùng nguồn với
  // Trang chủ và hồ sơ. Trước đây trang này tự suy mốc "XP cấp kế" = cấp x 300 (backend dùng ngưỡng khác) nên hiện
  // "1.850 / 1.200 XP" (vượt mốc) và cấp lệch giữa các trang (A-16). Không hiện mẫu số XP tự bịa.
  const displayLevel = level;
  const progressPercent = Math.min(100, Math.max(0, levelProgress));

  return (
    <div className="relative bg-gradient-to-r from-slate-800 via-slate-900 to-indigo-900 rounded-3xl p-5 sm:p-8 overflow-hidden">
      {/* Background decoration */}
      <div className="absolute top-0 right-0 w-64 h-64 bg-indigo-500/10 rounded-full blur-3xl" />
      <div className="absolute bottom-0 left-1/2 w-96 h-32 bg-cyan-500/10 rounded-full blur-3xl" />

      {/* Dưới sm xếp dọc: hàng ngang cố định đẩy "HUY HIỆU" và cột Cấp/XP ra ngoài màn 390px (QA4 S6). */}
      <div data-testid="achievements-hero-row" className="relative flex flex-col items-start gap-5 sm:flex-row sm:items-center sm:gap-8">
        {/* Avatar */}
        <div className="relative">
          <div className="w-20 h-20 sm:w-32 sm:h-32 rounded-2xl bg-gradient-to-br from-cyan-400 to-blue-500 p-1 rotate-3">
            <div className="w-full h-full rounded-xl bg-slate-800 flex items-center justify-center overflow-hidden -rotate-3">
              {user.avatar ? (
                <img src={user.avatar} alt="" className="w-full h-full object-cover" />
              ) : (
                <span className="text-2xl sm:text-4xl font-bold text-white">
                  {getInitials(user.name || user.email)}
                </span>
              )}
            </div>
          </div>
          <div className="absolute -bottom-2 -right-2 w-8 h-8 bg-blue-500 rounded-full flex items-center justify-center border-4 border-slate-900">
            <CheckCircle className="w-4 h-4 text-white" />
          </div>
        </div>

        {/* User Info */}
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl sm:text-3xl font-bold text-white mb-1 break-words">
            {user.name || "Học viên"}
          </h1>
          <div className="flex items-center gap-2 mb-4">
            <span className="text-cyan-400">—</span>
            <span className="text-cyan-400 text-sm font-medium tracking-wider">
              THÀNH TÍCH CỦA BẠN
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
            <div className="flex items-center gap-2">
              <Flame className="w-5 h-5 text-orange-400" />
              <span className="text-white font-semibold">{streakDays}</span>
              <span className="text-gray-400 text-sm">NGÀY LIÊN TIẾP</span>
            </div>
            <div className="flex items-center gap-2">
              <Trophy className="w-5 h-5 text-yellow-400" />
              <span className="text-white font-semibold">{badgeCount}</span>
              <span className="text-gray-400 text-sm">HUY HIỆU</span>
            </div>
          </div>
        </div>

        {/* Level & XP */}
        <div data-testid="achievements-hero-level" className="w-full text-left sm:w-auto sm:text-right">
          <div className="mb-2">
            <span className="text-cyan-400 text-sm font-medium tracking-wider">CẤP</span>
          </div>
          <div className="text-5xl sm:text-7xl font-black text-transparent bg-clip-text bg-gradient-to-r from-cyan-400 to-blue-400 leading-none mb-4">
            {displayLevel}
          </div>

          <div className="mb-2 sm:text-right">
            <span className="text-gray-400 text-xs">ĐIỂM KINH NGHIỆM</span>
            <span className="text-white ml-2 font-semibold">{totalXp.toLocaleString("vi-VN")} XP</span>
          </div>
          <div
            className="w-full sm:w-64 h-2 bg-slate-700 rounded-full overflow-hidden"
            role="progressbar"
            aria-label={`Tiến độ cấp ${displayLevel}`}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={progressPercent}
          >
            <div
              className="h-full bg-gradient-to-r from-cyan-400 to-blue-500 rounded-full transition-all"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
          <p className="mt-1 text-xs text-gray-400 sm:text-right">Đã đạt {progressPercent}% để lên cấp {displayLevel + 1}</p>
        </div>
      </div>
    </div>
  );
}

function BadgeCard({
  name,
  icon,
  rarity,
  description
}: {
  name: string;
  icon: React.ReactNode;
  rarity: AchievementRarity;
  description: string;
}) {
  const config = getRarityConfig(rarity);

  return (
    <div className="bg-card rounded-2xl border border-border p-6 text-center hover:shadow-lg transition-shadow">
      <div className="w-20 h-20 mx-auto mb-4 rounded-2xl bg-gradient-to-br from-muted to-muted flex items-center justify-center">
        {icon}
      </div>
      <h3 className="font-bold text-foreground mb-2">{name}</h3>
      <Badge className={cn("text-xs", config.color, "text-white")}>
        {config.label}
      </Badge>
      <p className="text-sm text-muted-foreground mt-3 line-clamp-2">{description}</p>
    </div>
  );
}

function RadarChart({ skills }: { skills: SkillData[] }) {
  const centerX = 120;
  const centerY = 120;
  const maxRadius = 80;
  const levels = 5;

  // Calculate points for each skill
  const points = skills.map((skill, i) => {
    const angle = (Math.PI * 2 * i) / skills.length - Math.PI / 2;
    const radius = (skill.value / 100) * maxRadius;
    return {
      x: centerX + Math.cos(angle) * radius,
      y: centerY + Math.sin(angle) * radius,
      labelX: centerX + Math.cos(angle) * (maxRadius + 30),
      labelY: centerY + Math.sin(angle) * (maxRadius + 30),
      name: skill.name,
      value: skill.value,
    };
  });

  const pathD = points.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x} ${p.y}`).join(" ") + " Z";

  return (
    <div className="relative">
      <svg viewBox="0 0 240 240" className="w-full max-w-[280px] mx-auto">
        {/* Background circles */}
        {Array.from({ length: levels }).map((_, i) => (
          <polygon
            key={i}
            points={skills.map((_, j) => {
              const angle = (Math.PI * 2 * j) / skills.length - Math.PI / 2;
              const radius = ((i + 1) / levels) * maxRadius;
              return `${centerX + Math.cos(angle) * radius},${centerY + Math.sin(angle) * radius}`;
            }).join(" ")}
            fill="none"
            stroke="#e5e7eb"
            strokeWidth="1"
          />
        ))}

        {/* Axes */}
        {skills.map((_, i) => {
          const angle = (Math.PI * 2 * i) / skills.length - Math.PI / 2;
          return (
            <line
              key={i}
              x1={centerX}
              y1={centerY}
              x2={centerX + Math.cos(angle) * maxRadius}
              y2={centerY + Math.sin(angle) * maxRadius}
              stroke="#e5e7eb"
              strokeWidth="1"
            />
          );
        })}

        {/* Data polygon */}
        <path
          d={pathD}
          fill="rgba(99, 102, 241, 0.2)"
          stroke="#6366f1"
          strokeWidth="2"
        />

        {/* Data points */}
        {points.map((p, i) => (
          <circle
            key={i}
            cx={p.x}
            cy={p.y}
            r="4"
            fill="#6366f1"
          />
        ))}
      </svg>

      {/* Labels */}
      {points.map((p, i) => (
        <div
          key={i}
          className="absolute text-xs font-medium text-foreground bg-card px-2 py-1 rounded-full border border-border"
          style={{
            left: `${(p.labelX / 240) * 100}%`,
            top: `${(p.labelY / 240) * 100}%`,
            transform: "translate(-50%, -50%)",
          }}
        >
          {p.name}
        </div>
      ))}
    </div>
  );
}

function HeatmapCalendar({ data }: { data: number[] }) {
  const months = ["T1", "T2", "T3", "T4", "T5", "T6", "T7", "T8", "T9", "T10", "T11", "T12"];
  const weeksPerMonth = 4;
  const daysPerWeek = 7;

  const getColor = (value: number) => {
    if (value === 0) return "bg-blue-100 dark:bg-blue-500/15";
    if (value === 1) return "bg-blue-200";
    if (value === 2) return "bg-blue-300";
    if (value === 3) return "bg-blue-400";
    return "bg-blue-500";
  };

  return (
    <div>
      <div className="flex gap-1 mb-4">
        {months.map((month, monthIndex) => (
          <div key={month} className="flex-1">
            <div className="grid grid-cols-4 gap-0.5">
              {Array.from({ length: weeksPerMonth * daysPerWeek }).map((_, dayIndex) => {
                const dataIndex = monthIndex * 30 + dayIndex;
                const value = data[dataIndex] || 0;
                return (
                  <div
                    key={dayIndex}
                    className={cn("w-2 h-2 rounded-sm", getColor(value))}
                  />
                );
              })}
            </div>
          </div>
        ))}
      </div>
      <div className="flex justify-between text-xs text-muted-foreground">
        {months.map(month => (
          <span key={month}>{month}</span>
        ))}
      </div>
    </div>
  );
}

function StatCard({
  icon,
  iconBg,
  label,
  value
}: {
  icon: React.ReactNode;
  iconBg: string;
  label: string;
  value: string;
}) {
  return (
    <div className="bg-card rounded-2xl border border-border p-5 flex items-center gap-4">
      <div className={cn("w-12 h-12 rounded-xl flex items-center justify-center", iconBg)}>
        {icon}
      </div>
      <div>
        <p className="text-xs text-muted-foreground uppercase tracking-wider">{label}</p>
        <p className="text-xl font-bold text-foreground">{value}</p>
      </div>
    </div>
  );
}

// ─── Main Page ─────────────────────────────────────────────────────────────

export default function AchievementsPage() {
  const { data: meData, isLoading: meLoading } = useMe();
  const {
    data: achievementsData,
    isLoading: achievementsLoading,
    isError: achievementsError,
    error: achievementsFetchError,
    refetch: refetchAchievements,
  } = useMyAchievements();
  const rawAchievements = useMemo(() => achievementsData ?? [], [achievementsData]);
  const { user } = useAuthStore();

  // Get user ID for public profile
  const userId = meData?.id || user?.id;

  // Fetch public profile (contains stats and activity heatmap)
  const {
    data: profileData,
    isLoading: profileLoading,
    isError: profileError,
    error: profileFetchError,
    refetch: refetchProfile,
  } = usePublicProfile(userId || "");

  // Fetch certificates
  const {
    data: certificatesData,
    isError: certificatesError,
    refetch: refetchCertificates,
  } = useMyCertificates({ page: 1, page_size: 100 });

  const isLoading = meLoading || achievementsLoading || profileLoading;

  // Stats from public profile API
  const stats = profileData?.stats;
  const totalXp = stats?.total_points || 0;
  const currentStreak = stats?.current_streak || 0;
  const longestStreak = stats?.longest_streak || 0;
  const level = stats?.level || 1;
  const levelProgress = stats?.level_progress || 0;

  // Certificate count
  const certificateCount = certificatesData?.total || 0;
  // Q9-STU-01: lỗi API không được đọc thành "0 huy hiệu / 0 XP / Chưa có huy hiệu nào". Chỉ coi là lỗi khi chưa có dữ liệu cache.
  const loadFailed = (achievementsError && !achievementsData) || (profileError && !profileData);
  // Q10 #148 H1/M3: nguồn nào refetch lỗi mà còn dữ liệu cache thì giữ trang + MỘT thông báo "Thử lại" cho cả ba nguồn.
  const stale = staleQueries([
    { isError: achievementsError, data: achievementsData, refetch: refetchAchievements },
    { isError: profileError, data: profileData, refetch: refetchProfile },
    { isError: certificatesError, data: certificatesData, refetch: refetchCertificates },
  ]);

  // Calculate badge count from achievements
  const unlockedAchievements = rawAchievements.filter((a) => a.unlocked);
  const badgeCount = stats?.achievement_count || unlockedAchievements.length;

  // Build heatmap data from activity
  const heatmapData = useMemo(() => {
    if (profileData?.activity && profileData.activity.length > 0) {
      return buildHeatmapFromActivity(profileData.activity);
    }
    return Array.from({ length: 365 }, () => 0);
  }, [profileData?.activity]);

  // Derive skills from achievement categories
  const skills = useMemo(
    () => deriveSkillsFromAchievements(rawAchievements),
    [rawAchievements]
  );

  // Get top 3 achievements for display
  const topAchievements = unlockedAchievements
    .sort((a, b) => b.points - a.points)
    .slice(0, 3);

  // Find top skill
  const topSkill = skills.length > 0
    ? skills.reduce((max, s) => s.value > max.value ? s : max, skills[0])
    : null;

  const userData = {
    name: meData?.full_name || user?.name || "Learner",
    avatar: meData?.avatar_url || user?.avatar,
    email: meData?.email || user?.email,
  };

  if (isLoading) {
    return (
      <div className="flex justify-center items-center min-h-[400px]">
        <div className="w-8 h-8 border-4 border-indigo-200 border-t-indigo-600 rounded-full animate-spin dark:border-indigo-500/30" />
      </div>
    );
  }

  if (loadFailed) {
    return (
      <div className="page-container py-6">
        <QueryState
          isError
          error={achievementsError && !achievementsData ? achievementsFetchError : profileFetchError}
          onRetry={() =>
            Promise.all([
              achievementsError && !achievementsData && refetchAchievements(),
              // refetch() ignores `enabled`, so never fire the profile query without a user id.
              profileError && !profileData && userId && refetchProfile(),
            ])
          }
        >
          {null}
        </QueryState>
      </div>
    );
  }

  return (
    <div className="page-container py-6 space-y-6">
      {stale.isStale && <StaleDataNotice resourceLabel="thành tích" onRetry={stale.retry} />}
      {/* Profile Banner */}
      <ProfileBanner
        user={userData}
        totalXp={totalXp}
        streakDays={currentStreak}
        badgeCount={badgeCount}
        level={level}
        levelProgress={levelProgress}
      />

      {/* Main Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column - Badges */}
        <div className="lg:col-span-2 space-y-6">
          {/* Badge Collection */}
          <div className="bg-card rounded-2xl border border-border p-6">
            <div className="flex items-center justify-between mb-6">
              <div className="flex items-center gap-3">
                <Trophy className="w-6 h-6 text-yellow-500" />
                <h2 className="text-xl font-bold text-foreground">Bộ sưu tập Huy hiệu</h2>
              </div>
              <Button variant="outline" className="rounded-full gap-1">
                Xem tất cả
                <ChevronRight className="w-4 h-4" />
              </Button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {topAchievements.length > 0 ? (
                topAchievements.map((achievement) => (
                  <BadgeCard
                    key={achievement.id}
                    name={achievement.name}
                    icon={<Star className="w-10 h-10 text-yellow-400" />}
                    rarity={deriveRarity(achievement.points)}
                    description={achievement.description}
                  />
                ))
              ) : (
                // QA 260927 P2: trước đây hardcode 3 huy hiệu mẫu ở đây, hiện
                // ra như thể người dùng đã đạt được dù `GET /api/achievements`
                // trả rỗng — empty state thật thay vì dữ liệu giả.
                <div className="sm:col-span-3 text-center py-8">
                  <Star className="w-10 h-10 mx-auto mb-3 text-gray-200" />
                  <p className="text-sm font-medium text-muted-foreground">Chưa có huy hiệu nào</p>
                  <p className="text-xs text-muted-foreground mt-1">
                    Hoàn thành khoá học và thử thách để mở khoá huy hiệu đầu tiên.
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Learning Frequency */}
          <div className="bg-card rounded-2xl border border-border p-6">
            <div className="flex items-center justify-between mb-6">
              <div className="flex items-center gap-3">
                <Flame className="w-6 h-6 text-orange-500" />
                <h2 className="text-xl font-bold text-foreground">Tần suất học tập</h2>
              </div>
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <span>ÍT</span>
                <div className="flex gap-1">
                  <div className="w-3 h-3 bg-blue-100 rounded-sm dark:bg-blue-500/15" />
                  <div className="w-3 h-3 bg-blue-200 rounded-sm" />
                  <div className="w-3 h-3 bg-blue-300 rounded-sm" />
                  <div className="w-3 h-3 bg-blue-400 rounded-sm" />
                  <div className="w-3 h-3 bg-blue-500 rounded-sm" />
                </div>
                <span>NHIỀU</span>
              </div>
            </div>

            <HeatmapCalendar data={heatmapData} />
          </div>
        </div>

        {/* Right Column - Stats & Radar */}
        <div className="space-y-6">
          {/* Skill Analysis */}
          <div className="bg-card rounded-2xl border border-border p-6">
            <div className="flex items-center gap-3 mb-6">
              <Zap className="w-6 h-6 text-indigo-500" />
              <h2 className="text-xl font-bold text-foreground">Phân tích Năng lực</h2>
            </div>

            <div className="relative h-64">
              <RadarChart skills={skills} />
            </div>

            {topSkill && (
              <div className="text-center mt-4">
                <span className="text-sm text-muted-foreground">NĂNG LỰC NỔI BẬT: </span>
                <span className="text-sm font-bold text-indigo-600 dark:text-indigo-400">
                  {topSkill.name} ({topSkill.value}%)
                </span>
              </div>
            )}
          </div>

          {/* Quick Stats */}
          <StatCard
            icon={<Zap className="w-6 h-6 text-blue-500" />}
            iconBg="bg-blue-100 dark:bg-blue-500/15"
            label="TỔNG XP"
            value={totalXp.toLocaleString("vi-VN")}
          />

          <StatCard
            icon={<Flame className="w-6 h-6 text-orange-500" />}
            iconBg="bg-orange-100 dark:bg-orange-500/15"
            label="CHUỖI DÀI NHẤT"
            value={`${longestStreak} ngày`}
          />

          <StatCard
            icon={<CheckCircle className="w-6 h-6 text-green-500" />}
            iconBg="bg-green-100 dark:bg-green-500/15"
            label="CHỨNG CHỈ"
            value={certificatesError && !certificatesData ? "—" : String(certificateCount)}
          />
        </div>
      </div>
    </div>
  );
}

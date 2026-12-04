"use client";

import { useMemo, useState } from "react";
import {
  Users,
  TrendingUp,
  MessageSquare,
  Zap,
  BarChart3,
  Loader2,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { RetryButton } from "@/components/common/retry-button";
import { EmptyState } from "@/components/ui/empty-state";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  useLivestreamAnalytics,
  useParticipantAnalytics,
} from "@/hooks/queries/use-analytics";
import { useLiveSessions } from "@/hooks/queries/use-live-sessions";
import { useAuthStore } from "@/stores/auth.store";
import { toAnalyticsSessionOptions } from "@/lib/analytics-session-options";
import { formatDurationVi } from "@/lib/format-duration-vi";
import { StaleDataNotice } from "@/components/common/stale-data-notice";
import { QuizAnalyticsSection } from "./quiz-analytics-section";
import { RewindHeatmapSection } from "./rewind-heatmap-section";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

// ─── Helpers ──────────────────────────────────────────────────────────────────

// Nhãn vai trò theo `model.ParticipantRole` ở backend; vai lạ hiện nguyên giá trị thay vì mất dòng.
const ROLE_LABELS: Record<string, string> = {
  teacher: "Giảng viên",
  assistant: "Trợ giảng",
  student: "Học viên",
  viewer: "Người xem",
};

type AnalyticsView = "live" | "quiz" | "video";

const VIEWS: { id: AnalyticsView; label: string; description: string }[] = [
  { id: "live", label: "Buổi học trực tiếp", description: "Chọn một buổi học trực tiếp của bạn để xem phân tích chi tiết." },
  { id: "quiz", label: "Bài kiểm tra", description: "Câu sai nhiều nhất, tỷ lệ đúng lần đầu và thời gian suy nghĩ theo từng câu." },
  { id: "video", label: "Video bài học", description: "Những đoạn video học viên tua lại nhiều." },
];

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function TeacherAnalyticsPage() {
  const { user } = useAuthStore();
  const [view, setView] = useState<AnalyticsView>("live");
  const [sessionId, setSessionId] = useState("");

  // Q3-24: chọn buổi của chính mình thay vì gõ Session ID (cùng nguồn dữ liệu với trang Lịch giảng dạy).
  const {
    data: sessionsData,
    isLoading: isSessionListLoading,
    isError: isSessionListError,
    refetch: refetchSessionList,
  } = useLiveSessions(
    user?.id ? { host_id: user.id, page_size: 100 } : undefined
  );
  const sessionOptions = useMemo(() => toAnalyticsSessionOptions(sessionsData?.sessions ?? []), [sessionsData]);
  // Q9-T-03: hộp lỗi chỉ khi KHÔNG có dữ liệu cũ; refetch nền lỗi mà đã có danh sách thì giữ nguyên danh sách.
  const sessionListLoadFailed = isSessionListError && !sessionsData;
  const selectedLabel = sessionOptions.find((o) => o.value === sessionId)?.label ?? sessionId;

  const {
    data: sessionAnalytics,
    isLoading: isSessionLoading,
    isError: isSessionError,
  } = useLivestreamAnalytics(sessionId);

  const { data: participantData, isLoading: isParticipantsLoading } =
    useParticipantAnalytics(sessionId);

  const isLoading = isSessionLoading || isParticipantsLoading;

  // QA hồi quy B-01: trước đây trang đọc join_timeline / participants[] mà backend không trả nên
  // crash với Session ID hợp lệ. Số liệu dưới đây khớp đúng dto.AnalyticsResponseDTO và
  // dto.ParticipantAnalyticsDTO; biểu đồ theo thời gian và bảng từng người đã bỏ vì không có nguồn dữ liệu.
  const roleRows = Object.entries(participantData?.by_role ?? {}).sort(([a], [b]) =>
    a.localeCompare(b)
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold">Thống kê</h1>
          <p className="text-sm text-muted-foreground">{VIEWS.find((v) => v.id === view)?.description}</p>
        </div>
        {/* B-07: đã gỡ nút "Tải báo cáo PDF" — backend không có API/thư viện sinh PDF (xem certificate.service.ts),
            nút không làm gì là nút chết. Thêm lại khi có báo cáo thật. */}
      </div>

      {/* G9: ba góc nhìn. Mục quiz/video chỉ gắn (và chỉ tải dữ liệu) khi được chọn. */}
      <Tabs value={view} onValueChange={(v) => setView(v as typeof view)}>
        <TabsList aria-label="Loại thống kê" className="h-auto w-full flex-wrap justify-start gap-2 rounded-none border-b bg-transparent p-0 pb-2 dark:border-gray-800">
          {VIEWS.map((v) => (
            <TabsTrigger
              key={v.id}
              value={v.id}
              className="rounded-md px-3 py-1.5 data-[state=active]:bg-primary-600 data-[state=active]:text-white data-[state=active]:shadow-none"
            >
              {v.label}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      {view === "quiz" && <QuizAnalyticsSection />}
      {view === "video" && <RewindHeatmapSection />}

      {view === "live" && (
      <>
      {/* Chọn buổi học */}
      <div className="max-w-md space-y-2">
        <Select value={sessionId} onValueChange={setSessionId}>
          <SelectTrigger aria-label="Chọn buổi học" disabled={sessionOptions.length === 0}>
            <SelectValue
              placeholder={
                isSessionListLoading
                  ? "Đang tải danh sách buổi học..."
                  : sessionListLoadFailed
                    ? "Không tải được danh sách buổi học"
                    : sessionOptions.length === 0
                    ? "Chưa có buổi học nào để xem thống kê"
                    : "Chọn buổi học..."
              }
            />
          </SelectTrigger>
          <SelectContent className="max-w-[calc(100vw-1.5rem)] max-h-64 overflow-y-auto">
            {sessionOptions.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {/* Q10 #148 H1: refetch nền lỗi mà còn danh sách buổi học cache thì giữ danh sách + báo "Thử lại". */}
        {isSessionListError && !sessionListLoadFailed && (
          <StaleDataNotice className="mb-0" resourceLabel="danh sách buổi học" onRetry={() => refetchSessionList()} />
        )}
        {sessionListLoadFailed && (
          // Q9-T-03: một câu lỗi + "Thử lại"; không đi kèm câu "Chưa có buổi học nào" của trạng thái rỗng.
          <div role="alert" className="flex flex-wrap items-center gap-3 text-sm text-destructive">
            <span>Không tải được danh sách buổi học.</span>
            <RetryButton onRetry={() => refetchSessionList()} />
          </div>
        )}
      </div>

      {/* Empty state */}
      {!sessionId && !sessionListLoadFailed && (
        <Card>
          <EmptyState
            icon={BarChart3}
            title="Chưa có dữ liệu thống kê"
            description="Chọn một buổi học ở trên để tải thống kê."
          />
        </Card>
      )}

      {/* Loading */}
      {sessionId && isLoading && (
        <div className="flex justify-center p-12">
          <Loader2 className="animate-spin h-8 w-8 text-muted-foreground" />
        </div>
      )}

      {/* Session KPI cards */}
      {sessionId && !isLoading && sessionAnalytics && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm text-muted-foreground">Tổng lượt xem</span>
                <Users className="w-5 h-5 text-muted-foreground" />
              </div>
              <span className="text-2xl font-bold">{sessionAnalytics.total_viewers ?? 0}</span>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-4">
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm text-muted-foreground">Đỉnh người xem</span>
                <TrendingUp className="w-5 h-5 text-muted-foreground" />
              </div>
              <span className="text-2xl font-bold">{sessionAnalytics.peak_viewers ?? 0}</span>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-4">
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm text-muted-foreground">Thời gian xem trung bình</span>
                <Zap className="w-5 h-5 text-muted-foreground" />
              </div>
              <span className="text-2xl font-bold">
                {formatDurationVi(sessionAnalytics.avg_watch_time_secs ?? 0)}
              </span>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-4">
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm text-muted-foreground">Tin nhắn</span>
                <MessageSquare className="w-5 h-5 text-muted-foreground" />
              </div>
              <span className="text-2xl font-bold">{sessionAnalytics.total_messages ?? 0}</span>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Participant summary by role */}
      {sessionId && !isLoading && participantData && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Người tham gia</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap gap-6 text-sm">
              <p>
                Đang trong phòng:{" "}
                <span className="font-bold">{participantData.active_count ?? 0}</span>
              </p>
              <p>
                Tổng lượt vào phòng:{" "}
                <span className="font-bold">{participantData.total_joined ?? 0}</span>
              </p>
            </div>
            {roleRows.length > 0 ? (
              <Table className="w-full text-sm">
                <TableHeader className="bg-muted/50">
                  <TableRow className="border-b text-left">
                    <TableHead className="p-3 text-xs font-medium text-muted-foreground">VAI TRÒ</TableHead>
                    <TableHead className="p-3 text-xs font-medium text-muted-foreground">SỐ NGƯỜI</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {roleRows.map(([role, count]) => (
                    <TableRow key={role} className="border-b last:border-0">
                      <TableCell className="p-3">{ROLE_LABELS[role] ?? role}</TableCell>
                      <TableCell className="p-3">{count}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            ) : (
              <p className="text-sm text-muted-foreground">Chưa có ai tham gia buổi học này.</p>
            )}
          </CardContent>
        </Card>
      )}

      {/* No data for given session (không tồn tại, không có quyền, hoặc lỗi tải) */}
      {sessionId && !isLoading && !sessionAnalytics && (
        <Card>
          <EmptyState
            icon={BarChart3}
            title={isSessionError ? "Không thể tải thống kê" : "Không tìm thấy dữ liệu"}
            description={
              <>
                Không có dữ liệu cho buổi <strong>{selectedLabel}</strong>. Thử chọn lại hoặc chọn buổi học khác.
              </>
            }
          />
        </Card>
      )}
      </>
      )}
    </div>
  );
}

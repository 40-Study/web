"use client";

import { useState, useCallback, useMemo } from "react";
import {
  CheckCircle2,
  XCircle,
  Clock,
  Bell,
  Send,
  Users,
  Filter,
  Search,
  ChevronDown,
  ChevronRight,
  Eye,
  MessageSquare,
  AlertTriangle,
  Loader2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge, BadgeRemoveButton } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { formatVnDateTime } from "@/lib/vn-datetime";
import { formatScoreOutOf } from "@/lib/format-score-vi";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

// ─── Types ─────────────────────────────────────────────────────────────────

export type SubmissionStatus = "submitted" | "not_submitted" | "late" | "graded";

export interface StudentSubmission {
  studentId: string;
  studentName: string;
  studentAvatar?: string;
  parentId?: string;
  parentName?: string;
  parentEmail?: string;
  parentPhone?: string;
  status: SubmissionStatus;
  submittedAt?: string;
  score?: number;
  maxScore?: number;
}

export interface AssignmentDetails {
  id: string;
  title: string;
  type: "quiz" | "code" | "essay";
  dueDate?: string;
  maxScore: number;
  totalStudents: number;
  submissions: StudentSubmission[];
}

interface AssignmentManagementProps {
  assignment: AssignmentDetails;
  onViewSubmission?: (studentId: string) => void;
  onSendReminder?: (studentIds: string[], message: string) => Promise<void>;
  onGradeSubmission?: (studentId: string, score: number) => void;
}

// ─── Helper Functions ──────────────────────────────────────────────────────

function formatDate(dateStr: string | undefined): string {
  return formatVnDateTime(dateStr);
}

function getStatusConfig(status: SubmissionStatus) {
  switch (status) {
    case "submitted":
      return {
        label: "Đã nộp",
        color: "bg-blue-100 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300",
        icon: CheckCircle2,
      };
    case "graded":
      return {
        label: "Đã chấm",
        color: "bg-green-100 text-green-700 dark:bg-green-500/15 dark:text-green-300",
        icon: CheckCircle2,
      };
    case "late":
      return {
        label: "Nộp muộn",
        color: "bg-yellow-100 text-yellow-700 dark:bg-yellow-500/15 dark:text-yellow-300",
        icon: Clock,
      };
    case "not_submitted":
    default:
      return {
        label: "Chưa nộp",
        color: "bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-300",
        icon: XCircle,
      };
  }
}

// ─── Component ─────────────────────────────────────────────────────────────

export function AssignmentManagement({
  assignment,
  onViewSubmission,
  onSendReminder,
  onGradeSubmission,
}: AssignmentManagementProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<SubmissionStatus | "all">("all");
  const [selectedStudents, setSelectedStudents] = useState<Set<string>>(new Set());
  const [reminderModalOpen, setReminderModalOpen] = useState(false);
  const [reminderMessage, setReminderMessage] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [expandedRows, setExpandedRows] = useState<Set<string>>(new Set());

  // Statistics
  const stats = useMemo(() => {
    const submitted = assignment.submissions.filter(
      (s) => s.status === "submitted" || s.status === "graded" || s.status === "late"
    ).length;
    const graded = assignment.submissions.filter((s) => s.status === "graded").length;
    const notSubmitted = assignment.submissions.filter(
      (s) => s.status === "not_submitted"
    ).length;
    const late = assignment.submissions.filter((s) => s.status === "late").length;

    return { submitted, graded, notSubmitted, late };
  }, [assignment.submissions]);

  // Filtered submissions
  const filteredSubmissions = useMemo(() => {
    return assignment.submissions.filter((s) => {
      const matchesSearch = s.studentName
        .toLowerCase()
        .includes(searchQuery.toLowerCase());
      const matchesStatus = statusFilter === "all" || s.status === statusFilter;
      return matchesSearch && matchesStatus;
    });
  }, [assignment.submissions, searchQuery, statusFilter]);

  // Selection handlers
  const toggleSelectAll = useCallback(() => {
    if (selectedStudents.size === filteredSubmissions.length) {
      setSelectedStudents(new Set());
    } else {
      setSelectedStudents(new Set(filteredSubmissions.map((s) => s.studentId)));
    }
  }, [filteredSubmissions, selectedStudents.size]);

  const toggleSelectStudent = useCallback((studentId: string) => {
    setSelectedStudents((prev) => {
      const next = new Set(prev);
      if (next.has(studentId)) {
        next.delete(studentId);
      } else {
        next.add(studentId);
      }
      return next;
    });
  }, []);

  const toggleExpandRow = useCallback((studentId: string) => {
    setExpandedRows((prev) => {
      const next = new Set(prev);
      if (next.has(studentId)) {
        next.delete(studentId);
      } else {
        next.add(studentId);
      }
      return next;
    });
  }, []);

  // Reminder handlers
  const handleOpenReminderModal = useCallback(() => {
    // Pre-select students who haven't submitted
    const notSubmittedIds = assignment.submissions
      .filter((s) => s.status === "not_submitted")
      .map((s) => s.studentId);
    setSelectedStudents(new Set(notSubmittedIds));
    setReminderMessage(
      `Kính gửi Phụ huynh,\n\nCon của quý phụ huynh chưa nộp bài tập "${assignment.title}". Vui lòng nhắc nhở em hoàn thành trước hạn.\n\nTrân trọng!`
    );
    setReminderModalOpen(true);
  }, [assignment]);

  const handleSendReminder = useCallback(async () => {
    if (selectedStudents.size === 0) return;

    setIsSending(true);
    try {
      await onSendReminder?.(Array.from(selectedStudents), reminderMessage);
      setReminderModalOpen(false);
      setSelectedStudents(new Set());
    } catch (error) {
      console.error("Failed to send reminder:", error);
    } finally {
      setIsSending(false);
    }
  }, [selectedStudents, reminderMessage, onSendReminder]);

  return (
    <div className="space-y-6">
      {/* Header with stats */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-semibold">{assignment.title}</h2>
          <p className="text-sm text-muted-foreground">
            {assignment.type === "quiz"
              ? "Trắc nghiệm"
              : assignment.type === "code"
              ? "Thực hành Code"
              : "Tự luận"}{" "}
            - Hạn nộp: {formatDate(assignment.dueDate)}
          </p>
        </div>
        <Button onClick={handleOpenReminderModal} className="gap-2">
          <Bell className="h-4 w-4" />
          Gửi nhắc nhở
        </Button>
      </div>

      {/* Statistics Cards */}
      <div className="grid grid-cols-4 gap-4">
        <StatCard
          icon={<Users className="h-5 w-5" />}
          label="Tổng học viên"
          value={assignment.totalStudents}
          color="bg-muted text-foreground"
        />
        <StatCard
          icon={<CheckCircle2 className="h-5 w-5" />}
          label="Đã nộp"
          value={stats.submitted}
          subValue={`${Math.round((stats.submitted / assignment.totalStudents) * 100)}%`}
          color="bg-blue-100 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300"
        />
        <StatCard
          icon={<XCircle className="h-5 w-5" />}
          label="Chưa nộp"
          value={stats.notSubmitted}
          subValue={`${Math.round((stats.notSubmitted / assignment.totalStudents) * 100)}%`}
          color="bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-300"
        />
        <StatCard
          icon={<CheckCircle2 className="h-5 w-5" />}
          label="Đã chấm điểm"
          value={stats.graded}
          subValue={`${Math.round((stats.graded / assignment.totalStudents) * 100)}%`}
          color="bg-green-100 text-green-700 dark:bg-green-500/15 dark:text-green-300"
        />
      </div>

      {/* Filters */}
      <div className="flex items-center gap-4">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Tìm kiếm học viên..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-10"
          />
        </div>
        <Select
          value={statusFilter}
          onValueChange={(v) => setStatusFilter(v as SubmissionStatus | "all")}
        >
          <SelectTrigger className="w-40">
            <Filter className="h-4 w-4 mr-2" />
            <SelectValue placeholder="Trạng thái" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Tất cả</SelectItem>
            <SelectItem value="submitted">Đã nộp</SelectItem>
            <SelectItem value="not_submitted">Chưa nộp</SelectItem>
            <SelectItem value="late">Nộp muộn</SelectItem>
            <SelectItem value="graded">Đã chấm</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* Submissions Table */}
      <div className="border rounded-xl overflow-hidden">
        <Table className="w-full">
          <TableHeader className="bg-muted/50">
            <TableRow>
              <TableHead className="w-12 p-3">
                <Checkbox
                  aria-label="Chọn tất cả học viên"
                  checked={
                    selectedStudents.size === filteredSubmissions.length &&
                    filteredSubmissions.length > 0
                  }
                  onCheckedChange={toggleSelectAll}
                />
              </TableHead>
              <TableHead className="text-left p-3 text-sm font-medium">Học viên</TableHead>
              <TableHead className="text-left p-3 text-sm font-medium">Trạng thái</TableHead>
              <TableHead className="text-left p-3 text-sm font-medium">Thời gian nộp</TableHead>
              <TableHead className="text-left p-3 text-sm font-medium">Điểm</TableHead>
              <TableHead className="text-right p-3 text-sm font-medium">Thao tác</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filteredSubmissions.map((submission) => {
              const statusConfig = getStatusConfig(submission.status);
              const StatusIcon = statusConfig.icon;
              const isExpanded = expandedRows.has(submission.studentId);

              return (
                <>
                  <TableRow
                    key={submission.studentId}
                    className={cn(
                      "border-t hover:bg-muted/30 transition-colors",
                      selectedStudents.has(submission.studentId) && "bg-primary-50 dark:bg-primary-500/10"
                    )}
                  >
                    <TableCell className="p-3">
                      <Checkbox
                        aria-label={`Chọn ${submission.studentName}`}
                        checked={selectedStudents.has(submission.studentId)}
                        onCheckedChange={() => toggleSelectStudent(submission.studentId)}
                      />
                    </TableCell>
                    <TableCell className="p-3">
                      <div className="flex items-center gap-3">
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={isExpanded ? "Thu gọn" : "Mở rộng"}
                          aria-expanded={isExpanded}
                          onClick={() => toggleExpandRow(submission.studentId)}
                          className="h-6 w-6 text-muted-foreground hover:bg-transparent hover:text-foreground"
                        >
                          {isExpanded ? (
                            <ChevronDown className="h-4 w-4" />
                          ) : (
                            <ChevronRight className="h-4 w-4" />
                          )}
                        </Button>
                        <div className="w-8 h-8 rounded-full bg-primary-100 flex items-center justify-center text-primary-700 font-medium text-sm dark:bg-primary-500/15 dark:text-primary-300">
                          {submission.studentName.charAt(0)}
                        </div>
                        <span className="font-medium">{submission.studentName}</span>
                      </div>
                    </TableCell>
                    <TableCell className="p-3">
                      <div
                        className={cn(
                          "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium",
                          statusConfig.color
                        )}
                      >
                        <StatusIcon className="h-3.5 w-3.5" />
                        {statusConfig.label}
                      </div>
                    </TableCell>
                    <TableCell className="p-3 text-sm text-muted-foreground">
                      {formatDate(submission.submittedAt)}
                    </TableCell>
                    <TableCell className="p-3">
                      {submission.score !== undefined ? (
                        <span className="font-medium">
                          {formatScoreOutOf(submission.score, submission.maxScore || assignment.maxScore)}
                        </span>
                      ) : (
                        <span className="text-muted-foreground">-</span>
                      )}
                    </TableCell>
                    <TableCell className="p-3">
                      <div className="flex items-center justify-end gap-2">
                        {(submission.status === "submitted" ||
                          submission.status === "late") && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => onViewSubmission?.(submission.studentId)}
                            className="gap-1"
                          >
                            <Eye className="h-4 w-4" />
                            Xem bài
                          </Button>
                        )}
                        {submission.status === "not_submitted" &&
                          submission.parentId && (
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => {
                                setSelectedStudents(new Set([submission.studentId]));
                                setReminderModalOpen(true);
                              }}
                              className="gap-1 text-yellow-600 hover:text-yellow-700 dark:text-yellow-400 dark:hover:text-yellow-300"
                            >
                              <Bell className="h-4 w-4" />
                              Nhắc nhở
                            </Button>
                          )}
                      </div>
                    </TableCell>
                  </TableRow>
                  {/* Expanded row - Parent info */}
                  {isExpanded && (
                    <TableRow key={`${submission.studentId}-expanded`} className="bg-muted/20">
                      <TableCell colSpan={6} className="p-4 pl-16">
                        <div className="grid grid-cols-2 gap-4 text-sm">
                          <div>
                            <span className="text-muted-foreground">Phụ huynh:</span>{" "}
                            <span className="font-medium">
                              {submission.parentName || "Chưa cập nhật"}
                            </span>
                          </div>
                          <div>
                            <span className="text-muted-foreground">Email:</span>{" "}
                            <span>{submission.parentEmail || "-"}</span>
                          </div>
                          <div>
                            <span className="text-muted-foreground">Số điện thoại:</span>{" "}
                            <span>{submission.parentPhone || "-"}</span>
                          </div>
                          <div>
                            {submission.status === "not_submitted" && (
                              <div className="flex items-center gap-2 text-yellow-600 dark:text-yellow-400">
                                <AlertTriangle className="h-4 w-4" />
                                Học viên chưa nộp bài
                              </div>
                            )}
                          </div>
                        </div>
                      </TableCell>
                    </TableRow>
                  )}
                </>
              );
            })}
          </TableBody>
        </Table>

        {filteredSubmissions.length === 0 && (
          <div className="p-8 text-center text-muted-foreground">
            Không tìm thấy học viên nào
          </div>
        )}
      </div>

      {/* Reminder Modal */}
      <Dialog open={reminderModalOpen} onOpenChange={setReminderModalOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Bell className="h-5 w-5" />
              Gửi thông báo nhắc nhở
            </DialogTitle>
            <DialogDescription>
              Thông báo sẽ được gửi đến phụ huynh của {selectedStudents.size} học viên
              đã chọn
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-4">
            {/* Selected students preview */}
            <div>
              <Label className="text-sm font-medium text-muted-foreground uppercase tracking-wide">
                Học viên được chọn ({selectedStudents.size})
              </Label>
              <div className="flex flex-wrap gap-2 mt-2 max-h-24 overflow-y-auto">
                {Array.from(selectedStudents).map((studentId) => {
                  const student = assignment.submissions.find(
                    (s) => s.studentId === studentId
                  );
                  return (
                    <Badge key={studentId} variant="secondary" className="gap-1">
                      {student?.studentName}
                      <BadgeRemoveButton
                        aria-label={`Bỏ chọn ${student?.studentName ?? "học viên"}`}
                        onClick={() => toggleSelectStudent(studentId)}
                        className="ml-1 hover:text-destructive"
                      />
                    </Badge>
                  );
                })}
              </div>
            </div>

            {/* Message */}
            <Textarea
              label="Nội dung thông báo"
              value={reminderMessage}
              onChange={(e) => setReminderMessage(e.target.value)}
              rows={6}
            />

            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <MessageSquare className="h-4 w-4" />
              Thông báo sẽ được gửi qua email và thông báo trong app
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setReminderModalOpen(false)}>
              Huỷ
            </Button>
            <Button
              onClick={handleSendReminder}
              disabled={selectedStudents.size === 0 || !reminderMessage.trim()}
              isLoading={isSending}
              className="gap-2"
            >
              <Send className="h-4 w-4" />
              Gửi thông báo
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

// ─── Stat Card Sub-component ───────────────────────────────────────────────

interface StatCardProps {
  icon: React.ReactNode;
  label: string;
  value: number;
  subValue?: string;
  color: string;
}

function StatCard({ icon, label, value, subValue, color }: StatCardProps) {
  return (
    <div className="border rounded-xl p-4">
      <div className="flex items-center gap-3">
        <div className={cn("p-2 rounded-lg", color)}>{icon}</div>
        <div>
          <p className="text-2xl font-bold">
            {value}
            {subValue && (
              <span className="text-sm font-normal text-muted-foreground ml-1">
                ({subValue})
              </span>
            )}
          </p>
          <p className="text-sm text-muted-foreground">{label}</p>
        </div>
      </div>
    </div>
  );
}

export default AssignmentManagement;

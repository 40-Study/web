"use client";

import { useMemo, useState } from "react";
import { Loader2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { QueryState } from "@/components/common/query-state";
import { StaleDataNotice } from "@/components/common/stale-data-notice";
import { matchesSearchQuery } from "@/lib/text-search";
import { COURSE_STATUS_LABEL, isCourseStatus } from "@/types/approval";
import { pickerCardClass } from "./assignment-picker-card-class";
import type { AssignmentCourseOption } from "./assignment-course-order";

interface Props {
  published: AssignmentCourseOption[];
  others: AssignmentCourseOption[];
  selectedId: string;
  onSelect: (id: string) => void;
  showUnpublished: boolean;
  onToggleUnpublished: () => void;
  loading: boolean;
  isError: boolean;
  /** Đã có danh sách (kể cả cache) hay chưa. */
  hasData: boolean;
  error: unknown;
  onRetry: () => void;
}

/** Bước 1: chọn khoá. Khoá chưa xuất bản gom xuống cuối và thu gọn mặc định (QA-B-08). */
export function AssignmentCoursePickerCard(props: Props) {
  const { published, others, selectedId, onSelect, showUnpublished, onToggleUnpublished } = props;
  const [search, setSearch] = useState("");
  // GET lỗi mà chưa có dữ liệu cũ (Q9-T-02): không được trông như "Không có khoá học phù hợp".
  const loadFailed = props.isError && !props.hasData;

  const filtered = useMemo(() => {
    const match = (c: { title: string }) => matchesSearchQuery(search, c.title);
    return { published: published.filter(match), others: others.filter(match) };
  }, [search, published, others]);
  // Đang tìm kiếm thì không giấu kết quả trong nhóm thu gọn.
  const othersVisible = showUnpublished || search.trim() !== "";
  // Q7-T06: con số phải bằng số khoá đang HIỆN trong danh sách (nhóm chưa xuất bản thu gọn thì không tính).
  const visibleCount = filtered.published.length + (othersVisible ? filtered.others.length : 0);

  const renderCourse = (course: AssignmentCourseOption) => (
    <Button
      key={course.id}
      type="button"
      variant="outline"
      onClick={() => onSelect(course.id)}
      className={pickerCardClass(selectedId === course.id)}
    >
      <p className="text-sm font-medium">{course.title}</p>
      <Badge
        variant="outline"
        className={course.isPublished ? "mt-2 border-green-200 text-green-700 dark:border-green-500/30 dark:text-green-300" : "mt-2"}
      >
        {isCourseStatus(course.status) ? COURSE_STATUS_LABEL[course.status] : "Chưa xuất bản"}
      </Badge>
    </Button>
  );

  return (
    <Card className="flex h-[22rem] flex-col overflow-hidden">
      <CardHeader className="border-b pb-3">
        <CardTitle className="text-base">1) Khoá học của tôi{loadFailed ? "" : ` (${visibleCount})`}</CardTitle>
        <Input
          placeholder="Tìm khoá học..."
          aria-label="Tìm khoá học"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </CardHeader>
      <CardContent className="min-h-0 flex-1 space-y-2 overflow-auto p-3">
        {/* Q10 #148 H1: refetch nền lỗi mà còn danh sách cache thì giữ danh sách + báo "Thử lại". */}
        {props.isError && !loadFailed && (
          <StaleDataNotice className="mb-0" resourceLabel="danh sách khoá học" onRetry={props.onRetry} />
        )}
        {props.loading ? (
          <div className="flex items-center justify-center py-8">
            <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
          </div>
        ) : loadFailed ? (
          <QueryState isError error={props.error} onRetry={props.onRetry} className="py-6">
            {null}
          </QueryState>
        ) : filtered.published.length + filtered.others.length === 0 ? (
          <p className="text-sm text-muted-foreground">Không có khoá học phù hợp.</p>
        ) : (
          <>
            {filtered.published.map(renderCourse)}
            {filtered.published.length === 0 && !othersVisible && (
              <p className="text-sm text-muted-foreground">Chưa có khoá học nào đã xuất bản.</p>
            )}
            {filtered.others.length > 0 && (
              <>
                <Button
                  type="button"
                  variant="ghost"
                  aria-expanded={othersVisible}
                  onClick={onToggleUnpublished}
                  className="h-auto w-full justify-start px-0 pt-2 text-left text-xs text-muted-foreground hover:bg-transparent hover:text-foreground"
                >
                  {othersVisible ? "Ẩn" : "Hiện"} khoá chưa xuất bản ({filtered.others.length})
                </Button>
                {othersVisible && filtered.others.map(renderCourse)}
              </>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}

"use client";

import { useMemo, useRef, useState, type KeyboardEvent } from "react";
import Link from "next/link";
import { Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { StaleDataNotice } from "@/components/common/stale-data-notice";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  BASE_TEACHER_CONTACTS_PARAMS,
  TEACHER_CONTACTS_LIMIT,
  useTeacherMessagingContacts,
} from "@/hooks/queries/use-teacher-messaging-contacts";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import type { TeacherContactDTO, TeacherContactKind } from "@/services/teacher-contacts.service";
import { TeacherContactFilters } from "./teacher-contact-filters";
import {
  ALL_FILTER,
  countByKind,
  filterContacts,
  groupContacts,
} from "./teacher-contact-groups";
import { TeacherContactRow } from "./teacher-contact-row";
import { EmptyState, moveFocus, useExistingDirects } from "./teacher-contact-picker-parts";

const SEARCH_DEBOUNCE_MS = 250;
const SKELETON_ROWS = 5;
/** Thân hộp "Tin nhắn mới" cho giáo viên: tab Học viên/Phụ huynh, tìm, lọc khoá/lớp, danh sách gom nhóm. */
export function TeacherContactPicker({
  currentUserId,
  pendingUserId,
  failedUserId,
  onStart,
  onOpenExisting,
}: {
  currentUserId: string;
  pendingUserId: string | null;
  failedUserId: string | null;
  onStart: (userId: string) => void;
  onOpenExisting: (conversationId: string) => void;
}) {
  const [kind, setKind] = useState<TeacherContactKind>("student");
  const [query, setQuery] = useState("");
  const [courseId, setCourseId] = useState(ALL_FILTER);
  const [classId, setClassId] = useState(ALL_FILTER);
  const debounced = useDebouncedValue(query.trim(), SEARCH_DEBOUNCE_MS);
  const searchRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const base = useTeacherMessagingContacts(BASE_TEACHER_CONTACTS_PARAMS);
  // Danh bạ chạm trần `limit` thì lọc phía client không còn đủ: chuyển sang gửi `q` lên server.
  const needsServerSearch = (base.data?.total ?? 0) >= TEACHER_CONTACTS_LIMIT && debounced !== "";
  const searched = useTeacherMessagingContacts({ ...BASE_TEACHER_CONTACTS_PARAMS, q: debounced }, needsServerSearch);
  // Đang chờ kết quả server (lần đầu hoặc đang giữ kết quả của từ khoá cũ): không được lọc tạm trên danh sách đã cắt
  // bớt, vì sẽ báo "Không tìm thấy" cho người có thật nằm sau dòng thứ 500.
  const serverLoading = needsServerSearch && (searched.isLoading || searched.isPlaceholderData);
  const searchFailed = needsServerSearch && searched.isError && !searched.isPlaceholderData;
  const data = needsServerSearch && searched.data && !searched.isPlaceholderData ? searched.data : base.data;
  const { directs, isLoading: directsLoading } = useExistingDirects(currentUserId);

  const all = useMemo(() => data?.contacts ?? [], [data?.contacts]);
  const counts = useMemo(() => countByKind(all), [all]);
  // `total` là tổng phía server: lớn hơn số dòng đã tải nghĩa là số đếm trên tab chưa đủ.
  const truncated = (data?.total ?? 0) > all.length;
  const countLabel = (n: number) => (truncated ? `${n}+` : String(n));
  const groups = useMemo(
    () => groupContacts(filterContacts(all, { kind, query: debounced, courseId, classId }), kind),
    [all, kind, debounced, courseId, classId]
  );
  const hasActiveFilter = debounced !== "" || courseId !== ALL_FILTER || classId !== ALL_FILTER;
  const changeKind = (next: TeacherContactKind) => {
    setKind(next);
    // Bộ lọc khoá/lớp chỉ có ở tab Học viên: bỏ đi để tab Phụ huynh không rỗng vì bộ lọc ẩn.
    setCourseId(ALL_FILTER);
    setClassId(ALL_FILTER);
  };
  const clearFilters = () => {
    setQuery("");
    setCourseId(ALL_FILTER);
    setClassId(ALL_FILTER);
  };

  const select = (contact: TeacherContactDTO) => {
    const existingId = directs.get(contact.user_id);
    if (existingId) onOpenExisting(existingId);
    else onStart(contact.user_id);
  };

  const onListKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    const active = document.activeElement as HTMLElement | null;
    if (!moveFocus(listRef.current, active, e.key === "ArrowDown" ? 1 : -1)) {
      if (e.key === "ArrowUp") searchRef.current?.focus();
    }
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <Tabs value={kind} onValueChange={(v) => changeKind(v as TeacherContactKind)} className="shrink-0">
        <TabsList aria-label="Loại liên hệ" className="h-9">
          <TabsTrigger value="student" className="py-1">Học viên ({countLabel(counts.student)})</TabsTrigger>
          <TabsTrigger value="parent" className="py-1">Phụ huynh ({countLabel(counts.parent)})</TabsTrigger>
        </TabsList>
      </Tabs>
      <div className="relative shrink-0">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
        <Input
          ref={searchRef}
          autoFocus
          aria-label="Tìm liên hệ"
          placeholder={kind === "parent" ? "Tìm phụ huynh hoặc tên con…" : "Tìm theo tên, tên đăng nhập…"}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              moveFocus(listRef.current, null, 1);
            }
          }}
          className="h-9 pl-9"
        />
      </div>
      {kind === "student" && data && (
        <TeacherContactFilters
          filters={data.filters}
          courseId={courseId}
          classId={classId}
          onCourseChange={(id) => {
            setCourseId(id);
            setClassId(ALL_FILTER);
          }}
          onClassChange={setClassId}
        />
      )}

      {base.isError && data && <StaleDataNotice resourceLabel="danh bạ" onRetry={() => base.refetch()} />}
      {searchFailed && <StaleDataNotice resourceLabel="kết quả tìm kiếm" onRetry={() => searched.refetch()} />}

      <div
        ref={listRef}
        onKeyDown={onListKeyDown}
        className="min-h-0 flex-1 overflow-y-auto sm:max-h-80 sm:flex-none"
        data-testid="teacher-contact-list"
      >
        {base.isLoading || serverLoading ? (
          <div className="space-y-2 py-1" role="status" aria-label={serverLoading ? "Đang tìm liên hệ" : "Đang tải danh bạ"}>
            {Array.from({ length: SKELETON_ROWS }, (_, i) => (
              <Skeleton key={i} className="h-11 w-full" />
            ))}
          </div>
        ) : base.isError && !data ? (
          <div className="space-y-3 py-4">
            <p className="text-sm text-muted-foreground">Không tải được danh bạ.</p>
            <Button size="sm" variant="outline" onClick={() => void base.refetch()}>Thử lại</Button>
          </div>
        ) : groups.length === 0 ? (
          <EmptyState kind={kind} hasData={counts[kind] > 0 || hasActiveFilter} query={debounced} onClear={clearFilters} />
        ) : (
          groups.map((group) => (
            <section key={group.key} aria-label={group.title ?? undefined}>
              {group.title && (
                <h3 className="px-2.5 pb-1 pt-3 text-[11.5px] font-medium uppercase tracking-wide text-muted-foreground">
                  {group.title}
                </h3>
              )}
              <ul>
                {group.items.map((contact) => (
                  <TeacherContactRow
                    key={contact.user_id}
                    contact={contact}
                    view={kind}
                    state={{
                      existingConversationId: directs.get(contact.user_id),
                      blocked: contact.is_blocked,
                      checking: directsLoading,
                    }}
                    isPending={pendingUserId === contact.user_id}
                    isDisabled={pendingUserId !== null}
                    isFailed={failedUserId === contact.user_id}
                    onSelect={() => select(contact)}
                  />
                ))}
              </ul>
            </section>
          ))
        )}
      </div>

      <div className="flex shrink-0 items-center justify-between gap-2 border-t pt-2 text-xs text-muted-foreground">
        <span>{kind === "parent" ? "Chỉ hiện phụ huynh cho phép giáo viên liên hệ" : "↑↓ để chọn · Enter để mở"}</span>
        <Link href="/teacher/students?view=list" className="shrink-0 text-primary hover:underline">
          Danh bạ học viên →
        </Link>
      </div>
    </div>
  );
}

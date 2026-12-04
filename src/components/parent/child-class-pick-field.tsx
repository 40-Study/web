"use client";

import { Button } from "@/components/ui/button";
import { RadioGroup } from "@/components/ui/radio-group";
import { Loader2 } from "lucide-react";
import { StaleDataNotice } from "@/components/common/stale-data-notice";
import { ClassCard } from "@/components/course/class-picker/class-card";
import type { OpenClass } from "@/services/open-class.service";

/**
 * Chọn lớp cho con (khoá học theo lớp). `classes`: các lớp còn chỗ. Trùng giờ với lớp con đang học do backend kiểm
 * (409 ERR_SCHEDULE_CONFLICT nêu lớp trùng), vì danh sách lớp công khai không biết lịch của con.
 */
export function ChildClassPickField({
  groupName,
  query,
  classes,
  value,
  onChange,
}: {
  groupName: string;
  query: { isLoading: boolean; isError: boolean; data: OpenClass[] | null | undefined; refetch: () => unknown };
  classes: OpenClass[];
  value: string | null;
  onChange: (classId: string) => void;
}) {
  let body: React.ReactNode;
  if (query.isLoading) {
    body = (
      <p className="flex items-center gap-2 text-sm text-muted-foreground" role="status">
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Đang tải danh sách lớp…
      </p>
    );
  } else if (query.isError && !query.data) {
    body = (
      <p className="text-sm text-red-700 dark:text-red-400">
        Chưa tải được danh sách lớp.{" "}
        <Button type="button" variant="link" className="h-auto p-0 text-[length:inherit] font-medium underline" onClick={() => query.refetch()}>
          Thử lại
        </Button>
      </p>
    );
  } else if (classes.length === 0) {
    body = <p className="text-sm text-amber-900 dark:text-amber-300">Khoá học hiện chưa có lớp nào còn chỗ.</p>;
  } else {
    body = (
      <RadioGroup
        name={groupName}
        value={value ?? ""}
        onValueChange={onChange}
        required
        aria-label="Lớp học"
        className="gap-2"
      >
        {classes.map((c) => (
          <ClassCard key={c.id} openClass={c} selectable selected={c.id === value} />
        ))}
      </RadioGroup>
    );
  }
  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-medium text-foreground">Chọn lớp cho con</legend>
      {/* Tải lại lỗi mà còn danh sách cũ: giữ danh sách (số chỗ có thể đã cũ) + báo "Thử lại". */}
      {query.isError && !!query.data && <StaleDataNotice resourceLabel="danh sách lớp" onRetry={() => query.refetch()} />}
      {body}
      <p className="text-xs text-muted-foreground">Hệ thống kiểm tra lớp không trùng giờ với lớp con đang học.</p>
    </fieldset>
  );
}

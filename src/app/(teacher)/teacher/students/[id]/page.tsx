"use client";

import Link from "next/link";
import { useState } from "react";
import { useParams } from "next/navigation";
import { ArrowLeft, BookOpen, Loader2, Phone, UserRound } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Avatar } from "@/components/ui/avatar";
import { MessageParentButton } from "@/components/chat/message-parent-button";
import { MessageUserButton } from "@/components/chat/message-user-button";
import { useMyStudents } from "@/hooks/queries/use-classes";
import { ResourceLoadError, ResourceUnavailable } from "@/components/common/resource-unavailable";
import { StaleDataNotice } from "@/components/common/stale-data-notice";
import { buildStudentProfile } from "./student-profile-aggregate";

export default function TeacherStudentProfilePage() {
  const params = useParams<{ id: string }>();

  const { data, isLoading, isError, refetch } = useMyStudents();
  const students = data ?? [];

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-24">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  // Tải danh sách lỗi (5xx/mạng) khác "không có học viên này": cho thử lại, không báo học viên không tồn tại.
  // Chỉ thay cả trang khi chưa có dữ liệu; refetch nền lỗi (invalidate, mount lại) thì giữ hồ sơ cache + báo cũ.
  if (isError && !data) {
    return <ResourceLoadError resourceLabel="học viên" onRetry={() => void refetch()} />;
  }

  const student = buildStudentProfile(students, params.id);

  // Q6-T08: notFound() ném ra trang 404 toàn cục không có thanh bên giảng viên và nút "Về trang chủ"; khoá/lớp/cuộc thi
  // đã hiện trạng thái "Không tìm thấy" ngay trong khung, học viên cũng vậy.
  if (!student) {
    return (
      <ResourceUnavailable resourceLabel="học viên" backHref="/teacher/students" backLabel="Về Quản lý học viên" />
    );
  }

  const { classmates } = student;

  return (
    <div className="space-y-6">
      {isError && <StaleDataNotice resourceLabel="hồ sơ học viên" onRetry={() => void refetch()} />}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" asChild>
            <Link href="/teacher/students" aria-label="Quay lại danh sách học viên">
              <ArrowLeft className="h-5 w-5" aria-hidden="true" />
            </Link>
          </Button>
          <h1 className="text-2xl font-bold">Hồ sơ học viên</h1>
        </div>
      </div>

      <Card>
        <CardContent className="p-6">
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div className="flex items-center gap-4">
              <Avatar fallback={student.name.charAt(0)} size="lg" tone="soft" />
              <div>
                <p className="text-xl font-semibold">{student.name}</p>
                <p className="text-sm text-muted-foreground">
                  Mã học viên: {student.studentId ?? "—"}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <MessageUserButton userId={student.id} name={student.name} variant="button" />
              <MessageParentButton studentUserId={student.id} />
              <Badge variant={student.status === "active" ? "success" : "secondary"} className="whitespace-nowrap">
                {student.status === "active"
                  ? "Đang học"
                  : student.status === "graduated"
                    ? "Hoàn thành"
                    : "Không hoạt động"}
              </Badge>
            </div>
          </div>

          <div className="mt-6 grid gap-4 md:grid-cols-2">
            <div className="rounded-lg border p-4">
              <div className="mb-2 flex items-center gap-2 text-sm font-medium text-muted-foreground">
                <UserRound className="h-4 w-4" />
                Phụ huynh liên hệ
              </div>
              <p className="font-medium">{student.parentName ?? "—"}</p>
              {student.parentPhone ? (
                <a
                  href={`tel:${student.parentPhone}`}
                  className="inline-flex items-center gap-2 text-sm text-primary-600 hover:underline"
                >
                  <Phone className="h-4 w-4" />
                  {student.parentPhone}
                </a>
              ) : (
                // Q5-T06: không có số thì không phải liên kết (trước đây là <a> không href, tô xanh + gạch chân khi rê).
                <span className="inline-flex items-center gap-2 text-sm text-muted-foreground">
                  <Phone className="h-4 w-4" />
                  Chưa cập nhật
                </span>
              )}
            </div>

            <div className="rounded-lg border p-4">
              <div className="mb-2 flex items-center gap-2 text-sm font-medium text-muted-foreground">
                <BookOpen className="h-4 w-4" />
                Lớp học
              </div>
              {student.courses.length === 0 ? (
                <p className="font-medium">Chưa có lớp</p>
              ) : (
                <ul className="space-y-2">
                  {student.courses.map((c) => (
                    <li key={`${c.courseId ?? c.courseName}-${c.className ?? ""}`}>
                      {c.className ? (
                        <>
                          <p className="font-medium">{c.className}</p>
                          <p className="text-sm text-muted-foreground">{c.courseName}</p>
                        </>
                      ) : (
                        // Q5-T06: khoá chưa xếp lớp lấy tên khoá làm tiêu đề, "Chưa có lớp" chỉ là chú thích.
                        <>
                          <p className="font-medium">{c.courseName}</p>
                          <p className="text-sm text-muted-foreground">Chưa có lớp</p>
                        </>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-6">
          <h2 className="mb-4 text-lg font-semibold">Bạn cùng lớp ({classmates.length})</h2>
          {classmates.length === 0 ? (
            <p className="text-sm text-muted-foreground">Chưa có học viên khác trong lớp này.</p>
          ) : (
            <div className="space-y-3">
              {classmates.map((mate) => (
                <div key={mate.id} className="flex items-center justify-between rounded-lg border p-3">
                  <div>
                    <p className="font-medium">{mate.name}</p>
                    <p className="text-sm text-muted-foreground">{mate.studentId ?? "—"}</p>
                  </div>
                  <Link href={`/teacher/students/${mate.id}`} className="text-sm text-primary-600 hover:underline dark:text-primary-400">
                    Xem hồ sơ
                  </Link>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

    </div>
  );
}

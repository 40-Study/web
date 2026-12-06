"use client";

import Link from "next/link";
import { GraduationCap, Users } from "lucide-react";
import { QueryState } from "@/components/common/query-state";
import { OrgGettingStarted } from "@/components/org/org-getting-started";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useActiveOrgId, useOrgClasses, useOrgDetail, useOrgMembers } from "@/hooks/queries/use-org-area";
import { useActiveOrgRole, useOrgPermissions } from "@/hooks/queries/use-org-permissions";
import { Skeleton } from "@/components/ui/skeleton";
import { StatCardsSkeleton } from "@/components/ui/page-skeletons";

const ALL = { keyword: "", status: "", page: 1 };
const ACTIVE = { keyword: "", status: "active", page: 1 };
const DRAFT = { keyword: "", status: "draft", page: 1 };

type StatQuery = { data?: number; isLoading: boolean; isError: boolean };

/** Số hiển thị của một thẻ: đang tải "…", lỗi "—" (không treo "…" mãi), có dữ liệu thì số. */
function statDisplay(q: StatQuery): { text: string; spoken: string } {
  if (q.data !== undefined) return { text: String(q.data), spoken: String(q.data) };
  if (q.isError) return { text: "—", spoken: "không tải được" };
  return { text: "…", spoken: "đang tải" };
}

/**
 * Tổng quan tổ chức: tên, số thành viên, số lớp theo trạng thái, lối vào thành viên và lớp học. GD0: mỗi số chỉ tải và
 * hiện khi người dùng có quyền tương ứng (thành viên: ORG_MEMBERS_MANAGE; lớp: ORG_CLASSES_VIEW/MANAGE), chủ tổ chức
 * thấy hết. Vai không có quyền nào trong số đó (vd kế toán) thấy trạng thái trống có lời giải thích.
 */
export default function OrgOverviewPage() {
  const orgId = useActiveOrgId();
  const { isOwner } = useActiveOrgRole();
  const { hasAny } = useOrgPermissions();
  const canMembers = isOwner || hasAny(["ORG_MEMBERS_MANAGE"]);
  const canClasses = isOwner || hasAny(["ORG_CLASSES_VIEW", "ORG_CLASSES_MANAGE"]);
  const org = useOrgDetail(orgId);
  const members = useOrgMembers(orgId, { enabled: canMembers });
  const allClasses = useOrgClasses(orgId, ALL, { enabled: canClasses });
  const activeClasses = useOrgClasses(orgId, ACTIVE, { enabled: canClasses });
  const draftClasses = useOrgClasses(orgId, DRAFT, { enabled: canClasses });

  if (!orgId) {
    return (
      <QueryState isEmpty emptyTitle="Chưa chọn tổ chức" emptyDescription="Vai trò hiện tại không gắn với tổ chức nào. Hãy đăng nhập lại và chọn vai trò quản lý tổ chức.">
        {null}
      </QueryState>
    );
  }

  const classStat = (q: typeof allClasses): StatQuery => ({ data: q.data?.total, isLoading: q.isLoading, isError: q.isError });
  const stats = [
    ...(canMembers
      ? [{ label: "Thành viên", q: { data: members.data?.length, isLoading: members.isLoading, isError: members.isError }, href: "/org/members", icon: Users }]
      : []),
    ...(canClasses
      ? [
          { label: "Lớp học", q: classStat(allClasses), href: "/org/classes", icon: GraduationCap },
          { label: "Lớp đang hoạt động", q: classStat(activeClasses), href: "/org/classes?status=active", icon: GraduationCap },
          { label: "Lớp đang nháp", q: classStat(draftClasses), href: "/org/classes?status=draft", icon: GraduationCap },
        ]
      : []),
  ];

  return (
    <QueryState hasData={!!org.data} isLoading={org.isLoading} isError={org.isError} error={org.error} onRetry={() => org.refetch()} isEmpty={!org.data} emptyTitle="Không tìm thấy tổ chức" loadingFallback={<StatCardsSkeleton />}>
      <div className="space-y-6">
        {/* QA-C-18: tên tổ chức đã có ở sidebar (desktop) và header (mobile), không lặp lại lần thứ ba ở đây. */}
        {org.data?.description && <p className="text-sm text-muted-foreground">{org.data.description}</p>}
        {canMembers && canClasses && members.data && allClasses.data && (
          <OrgGettingStarted memberCount={members.data.length} classCount={allClasses.data.total} />
        )}
        {stats.length === 0 && (
          <QueryState
            isEmpty
            emptyTitle="Chưa có số liệu dành cho vai của bạn"
            emptyDescription="Vai trò hiện tại không có quyền xem thành viên hay lớp học của tổ chức. Các mục bạn được dùng nằm ở menu bên trái."
          >
            {null}
          </QueryState>
        )}
        {stats.length > 0 && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {stats.map((s) => (
            <Link key={s.label} href={s.href} className="block rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
              <Card className="h-full transition-colors hover:border-primary-300 dark:hover:border-primary-500/30">
                <CardHeader className="pb-2">
                  <CardTitle className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
                    <s.icon className="h-4 w-4" aria-hidden="true" />
                    {s.label}
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  {s.q.data === undefined && !s.q.isError ? (
                    <div role="status" aria-label={`${s.label}: đang tải`}>
                      <Skeleton className="h-9 w-16" />
                    </div>
                  ) : (
                    <p className="text-3xl font-semibold" aria-label={`${s.label}: ${statDisplay(s.q).spoken}`}>
                      {statDisplay(s.q).text}
                    </p>
                  )}
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
        )}
      </div>
    </QueryState>
  );
}

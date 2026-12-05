"use client";

import Link from "next/link";
import { Building2, ShieldOff } from "lucide-react";
import { QueryState } from "@/components/common/query-state";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import type { OrgAreaAccess } from "@/hooks/queries/use-org-permissions";

interface OrgPageGateProps {
  access: OrgAreaAccess;
  orgId: string;
  onRetry: () => void;
  noOrgTitle: string;
  deniedTitle: string;
  deniedDescription: string;
  children: React.ReactNode;
}

/** Các trạng thái chung của cổng trang /org: đang kiểm quyền, chưa chọn tổ chức, lỗi tải quyền, không có quyền. */
export function OrgPageGate({ access, orgId, onRetry, noOrgTitle, deniedTitle, deniedDescription, children }: OrgPageGateProps) {
  if (access === "loading") {
    return (
      <div className="space-y-3" role="status">
        <span className="sr-only">Đang kiểm tra quyền</span>
        {[1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-14 w-full" />
        ))}
      </div>
    );
  }
  if (!orgId) {
    return (
      <EmptyState
        icon={Building2}
        title={noOrgTitle}
        description="Dữ liệu này thuộc về từng tổ chức. Chọn tổ chức đang làm việc rồi quay lại trang này."
      />
    );
  }
  if (access === "error") {
    return (
      <QueryState isError onRetry={onRetry}>
        {null}
      </QueryState>
    );
  }
  if (access === "denied") return <OrgPageDenied title={deniedTitle} description={deniedDescription} />;
  return <>{children}</>;
}

export function OrgPageDenied({ title, description }: { title: string; description: string }) {
  return (
    <EmptyState
      icon={ShieldOff}
      title={title}
      description={description}
      action={
        <Button asChild variant="outline">
          <Link href="/org">Về trang tổng quan</Link>
        </Button>
      }
    />
  );
}

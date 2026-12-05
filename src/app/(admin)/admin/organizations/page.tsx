"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useOrganizationsPage } from "@/hooks/queries/use-admin";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { Can } from "@/components/guards";
import { PERMISSIONS } from "@/lib/permissions";
import { QueryState } from "@/components/common/query-state";
import { PaginationControls } from "@/components/common/pagination-controls";
import { Input } from "@/components/ui/input";
import { OrgMembersPanel } from "@/components/org-members/org-members-panel";
import { useAuthStore } from "@/stores/auth.store";
import { cn } from "@/lib/utils";
import type { Organization } from "@/services/organization.service";
import { EMPTY_ORG_FORM, OrganizationForm, type OrgFormState } from "./_components/organization-form";
import { OrganizationDetail, OrgStatusBadge } from "./_components/organization-detail";
import { DeleteOrganizationDialog } from "./_components/delete-organization-dialog";
import { Button } from "@/components/ui/button";

const PAGE_SIZE = 20;
// Từ `xl` chi tiết nằm cột phải cạnh danh sách; dưới đó là một cột và chi tiết ở sau form tạo (QA4-A03).
const TWO_COLUMN_QUERY = "(min-width: 1280px)";

/**
 * Quản lý tổ chức. QA-C-06: có tìm kiếm + phân trang theo `total` của API (trước chỉ đọc trang đầu 20 tổ chức và
 * cắt im lặng), thẻ có mô tả/trạng thái, và chi tiết + thành viên nằm cùng cột phải để không phải cuộn xuống dưới
 * cả danh sách mới thấy.
 */
export default function OrganizationsPage() {
  const [keyword, setKeyword] = useState("");
  const [page, setPage] = useState(1);
  const debouncedKeyword = useDebouncedValue(keyword.trim(), 300);
  const orgs = useOrganizationsPage({ keyword: debouncedKeyword, page, pageSize: PAGE_SIZE });
  const data = useMemo(() => orgs.data?.organizations ?? [], [orgs.data]);

  const currentUserId = useAuthStore((s) => s.user?.id);
  const [form, setForm] = useState<OrgFormState>(EMPTY_ORG_FORM);
  // Giữ cả object (không chỉ id) để chi tiết vẫn hiện khi đổi trang/tìm kiếm làm tổ chức đang chọn rời khỏi trang.
  const [selected, setSelected] = useState<Organization | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<Organization | null>(null);
  const selectedFresh = (selected && data.find((o) => o.id === selected.id)) || selected;

  // QA4-A03: ở 390px chọn tổ chức chỉ hiện viền, chi tiết render cách ~2000px bên dưới, trông như bấm hỏng.
  // Một cột thì cuộn tới khối chi tiết sau khi chọn; hai cột (xl) đã thấy ngay nên không cuộn.
  const detailRef = useRef<HTMLDivElement>(null);
  const [scrollRequest, setScrollRequest] = useState(0);
  useEffect(() => {
    if (scrollRequest === 0 || window.matchMedia(TWO_COLUMN_QUERY).matches) return;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    detailRef.current?.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
  }, [scrollRequest]);
  const selectOrg = (org: Organization) => {
    setSelected(org);
    setScrollRequest((n) => n + 1);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground">Quản lý tổ chức</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Tạo, sửa, xoá tổ chức; chọn một tổ chức để xem chi tiết và quản lý thành viên.
        </p>
      </div>

      {/* QA6-A04: dưới xl lưới chỉ có cột `auto` nên tên/mô tả không có khoảng trắng kéo cả trang rộng ra; `grid-cols-1` = minmax(0,1fr). */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]">
        <div className="min-w-0 space-y-3">
          <Input
            value={keyword}
            onChange={(e) => {
              setKeyword(e.target.value);
              setPage(1);
            }}
            placeholder="Tìm tổ chức theo tên"
            aria-label="Tìm tổ chức"
          />
          {orgs.data && (
            <p className="text-xs text-muted-foreground" aria-live="polite">
              {orgs.data.total} tổ chức{debouncedKeyword ? ` khớp "${debouncedKeyword}"` : ""}
            </p>
          )}
          <QueryState
            hasData={orgs.data !== undefined}
            isLoading={orgs.isLoading}
            isError={orgs.isError}
            error={orgs.error}
            isEmpty={data.length === 0}
            emptyTitle={debouncedKeyword ? "Không có tổ chức phù hợp" : "Chưa có tổ chức nào"}
            emptyDescription={debouncedKeyword ? "Thử từ khoá khác." : "Tạo tổ chức đầu tiên bằng form bên cạnh."}
            onRetry={() => orgs.refetch()}
          >
            {data.map((org) => (
              <div
                key={org.id}
                className={cn(
                  "rounded-xl border border-border bg-card p-4 shadow-sm",
                  selectedFresh?.id === org.id && "border-primary ring-1 ring-primary"
                )}
              >
                <Button
                  type="button"
                  variant="ghost"
                  className="h-auto w-full flex-col items-stretch justify-start whitespace-normal rounded-none p-0 text-left text-base font-normal hover:bg-transparent"
                  aria-pressed={selectedFresh?.id === org.id}
                  onClick={() => selectOrg(org)}
                >
                  <span className="flex items-start justify-between gap-2">
                    <span className="min-w-0 break-words font-semibold text-foreground">{org.name}</span>
                    <OrgStatusBadge status={org.status} />
                  </span>
                  <span className="mt-1 line-clamp-2 block break-words text-sm text-muted-foreground">
                    {org.description?.trim() || "Chưa có mô tả"}
                  </span>
                </Button>
                <Can permission={PERMISSIONS.MANAGE_ORGANIZATIONS}>
                  <div className="mt-3 flex gap-2">
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      className="h-7 px-3 text-xs"
                      onClick={() => setForm({ id: org.id, name: org.name, description: org.description ?? "" })}
                    >
                      Sửa
                    </Button>
                    <Button
                      type="button"
                      variant="destructiveGhost"
                      size="sm"
                      className="h-7 bg-red-50 px-3 text-xs dark:bg-red-500/15"
                      onClick={() => setConfirmDelete(org)}
                    >
                      Xoá
                    </Button>
                  </div>
                </Can>
              </div>
            ))}
          </QueryState>
          <PaginationControls page={page} totalCount={orgs.data?.total ?? 0} pageSize={PAGE_SIZE} onPageChange={setPage} />
        </div>

        <div className="min-w-0 space-y-4">
          <Can permission={PERMISSIONS.MANAGE_ORGANIZATIONS}>
            <OrganizationForm form={form} onChange={setForm} />
          </Can>

          <div ref={detailRef} className="scroll-mt-4 rounded-2xl border border-border bg-card p-4 shadow-card">
            <h2 className="text-base font-semibold text-foreground">Chi tiết tổ chức</h2>
            {selectedFresh ? (
              <OrganizationDetail org={selectedFresh} />
            ) : (
              <p className="mt-2 text-sm text-muted-foreground">Chọn một tổ chức để xem chi tiết và thành viên.</p>
            )}
          </div>

          {selectedFresh && (
            <section
              aria-label={`Thành viên của ${selectedFresh.name}`}
              className="rounded-2xl border border-border bg-card p-4 shadow-card"
            >
              <OrgMembersPanel key={selectedFresh.id} orgId={selectedFresh.id} canAddMember currentUserId={currentUserId} />
            </section>
          )}
        </div>
      </div>

      <DeleteOrganizationDialog
        org={confirmDelete}
        currentUserId={currentUserId}
        onClose={() => setConfirmDelete(null)}
        onDeleted={(id) => {
          if (selected?.id === id) setSelected(null);
          if (form.id === id) setForm(EMPTY_ORG_FORM);
        }}
      />
    </div>
  );
}

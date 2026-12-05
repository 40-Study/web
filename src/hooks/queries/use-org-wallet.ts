/** Ví doanh thu của tổ chức (ORG-3.1). Khoá query theo tổ chức để đổi tổ chức không hiện nhầm số của tổ chức cũ. */

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { orgWalletService } from "@/services/org-wallet.service";

export const orgWalletKeys = {
  all: ["org-wallet"] as const,
  summary: (orgId: string) => [...orgWalletKeys.all, "summary", orgId] as const,
  transactions: (orgId: string, page: number, limit: number) => [...orgWalletKeys.all, "transactions", orgId, page, limit] as const,
};

export function useOrgWallet(orgId: string) {
  return useQuery({
    queryKey: orgWalletKeys.summary(orgId),
    queryFn: () => orgWalletService.getWallet(orgId),
    enabled: !!orgId,
  });
}

export function useOrgWalletTransactions(orgId: string, page: number, limit: number) {
  return useQuery({
    queryKey: orgWalletKeys.transactions(orgId, page, limit),
    queryFn: () => orgWalletService.listTransactions(orgId, page, limit),
    enabled: !!orgId,
    placeholderData: keepPreviousData,
  });
}

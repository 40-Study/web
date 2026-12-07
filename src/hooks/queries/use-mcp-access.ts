"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { mcpAccessService } from "@/services/mcp-access.service";
import { useAuthStore } from "@/stores/auth.store";

export const mcpKeys = {
  all: ["mcp-access"] as const,
  // Phạm vi phụ thuộc vai trò đang hoạt động: đổi vai trò thì cấu hình khác.
  config: (role: string | null) => [...mcpKeys.all, "config", role] as const,
  tokens: () => [...mcpKeys.all, "tokens"] as const,
  apps: () => [...mcpKeys.all, "apps"] as const,
  calls: (kind: "token" | "app", id: string) => [...mcpKeys.all, "calls", kind, id] as const,
};

export function useMcpConfig() {
  const { isAuthenticated, activeRole } = useAuthStore();
  return useQuery({ queryKey: mcpKeys.config(activeRole), queryFn: mcpAccessService.config, enabled: isAuthenticated });
}

export function useMcpTokens() {
  const { isAuthenticated } = useAuthStore();
  return useQuery({ queryKey: mcpKeys.tokens(), queryFn: mcpAccessService.listTokens, enabled: isAuthenticated });
}

export function useMcpApps() {
  const { isAuthenticated } = useAuthStore();
  return useQuery({ queryKey: mcpKeys.apps(), queryFn: mcpAccessService.listApps, enabled: isAuthenticated });
}

export function useMcpCalls(kind: "token" | "app", id: string | null) {
  return useQuery({
    queryKey: mcpKeys.calls(kind, id ?? ""),
    queryFn: () => (kind === "token" ? mcpAccessService.tokenCalls(id!) : mcpAccessService.appCalls(id!)),
    enabled: !!id,
  });
}

export function useCreateMcpToken() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: mcpAccessService.createToken,
    onSuccess: () => qc.invalidateQueries({ queryKey: mcpKeys.tokens() }),
  });
}

export function useRevokeMcpToken() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: mcpAccessService.revokeToken,
    onSuccess: () => qc.invalidateQueries({ queryKey: mcpKeys.tokens() }),
  });
}

export function useRevokeMcpApp() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: mcpAccessService.revokeApp,
    onSuccess: () => qc.invalidateQueries({ queryKey: mcpKeys.apps() }),
  });
}

export function useRevokeAllMcp() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: mcpAccessService.revokeAll,
    onSuccess: () => qc.invalidateQueries({ queryKey: mcpKeys.all }),
  });
}

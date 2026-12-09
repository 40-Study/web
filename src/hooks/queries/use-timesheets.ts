import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ApiError } from "@/lib/errors";
import { orgTimesheetService as service } from "@/services/org-timesheet.service";
import { useAuthStore } from "@/stores/auth.store";

export function useTimesheetIdentity() {
  const userId = useAuthStore((s) => s.user?.id) ?? "";
  const roleId = useAuthStore((s) => s.activeUnifiedRole?.id ?? s.activeRole) ?? "";
  const authenticated = useAuthStore((s) => s.sessionStatus === "authenticated");
  return { userId, roleId, authenticated };
}

function useTimesheetScope(orgId: string, month: string) {
  const { userId, roleId, authenticated } = useTimesheetIdentity();
  return {
    key: ["timesheets", orgId, month, userId, roleId] as const,
    enabled: authenticated && !!userId && !!orgId,
  };
}

function retry(failureCount: number, error: Error) {
  return (
    !(error instanceof ApiError && error.status >= 400 && error.status < 500) && failureCount < 2
  );
}

export function useTimesheetMonth(orgId: string, month: string) {
  const { key, enabled } = useTimesheetScope(orgId, month);
  return useQuery({
    queryKey: [...key, "org"],
    queryFn: () => service.list(orgId, month),
    enabled,
    retry,
  });
}

export function useTimesheetSessions(orgId: string, month: string, teacherId: string) {
  const { key, enabled } = useTimesheetScope(orgId, month);
  return useQuery({
    queryKey: [...key, "sessions", teacherId],
    queryFn: () => service.sessions(orgId, month, teacherId),
    enabled: enabled && !!teacherId,
    retry,
  });
}

export function useMyTimesheet(orgId: string, month: string) {
  const { key, enabled } = useTimesheetScope(orgId, month);
  return useQuery({
    queryKey: [...key, "mine"],
    queryFn: () => service.mine(orgId, month),
    enabled,
    retry,
  });
}

export function useTimesheetOrganizations(month: string) {
  const { userId, roleId, authenticated } = useTimesheetIdentity();
  return useQuery({
    queryKey: ["timesheet-organizations", userId, roleId, month],
    queryFn: () => service.organizations(month),
    enabled: authenticated && !!userId,
    retry,
  });
}

export type TimesheetAction =
  | { type: "generate" | "lock" | "confirm" }
  | { type: "approve"; teacherId: string };

export function useTimesheetAction() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      orgId,
      month,
      action,
    }: {
      orgId: string;
      month: string;
      action: TimesheetAction;
    }) => {
      switch (action.type) {
        case "generate":
          return service.generate(orgId, month);
        case "lock":
          return service.lock(orgId, month);
        case "confirm":
          return service.confirm(orgId, month);
        case "approve":
          return service.approve(orgId, month, action.teacherId);
      }
    },
    onSettled: async (_data, error, { orgId, month, action }) => {
      if (!error || (error instanceof ApiError && error.status === 409)) {
        await queryClient.invalidateQueries({ queryKey: ["timesheets", orgId, month] });
      }
      if (action.type === "confirm" && !error) {
        await queryClient.invalidateQueries({ queryKey: ["timesheet-organizations"] });
      }
    },
    retry: false,
  });
}

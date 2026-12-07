import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { sessionEvaluationService, type SessionEvaluationScope } from "@/services/session-evaluation.service";

const scopeKey = (scope: SessionEvaluationScope) => (scope.kind === "student" ? "student" : `parent:${scope.childId}`);

export const sessionEvaluationKeys = {
  all: ["session-evaluations"] as const,
  list: (scope: SessionEvaluationScope, page: number) => [...sessionEvaluationKeys.all, "list", scopeKey(scope), page] as const,
  detail: (scope: SessionEvaluationScope, id: string) => [...sessionEvaluationKeys.all, "detail", scopeKey(scope), id] as const,
};

const enabledScope = (scope: SessionEvaluationScope) => scope.kind === "student" || !!scope.childId;

export function useSessionEvaluations(scope: SessionEvaluationScope, page: number, pageSize: number) {
  return useQuery({
    queryKey: sessionEvaluationKeys.list(scope, page),
    queryFn: () => sessionEvaluationService.list(scope, page, pageSize),
    enabled: enabledScope(scope),
    placeholderData: keepPreviousData,
  });
}

export function useSessionEvaluation(scope: SessionEvaluationScope, id: string | null) {
  return useQuery({
    queryKey: sessionEvaluationKeys.detail(scope, id ?? ""),
    queryFn: () => sessionEvaluationService.get(scope, id as string),
    enabled: !!id && enabledScope(scope),
  });
}

import { useMutation, useQuery } from "@tanstack/react-query";
import {
  aiService,
  type AiCodeHintRequest,
  type AiQuizGenerateRequest,
} from "@/services/ai.service";

export const aiKeys = {
  all: ["ai"] as const,
  health: () => [...aiKeys.all, "health"] as const,
};

/** Trạng thái service AI (luôn 200; healthy:false khi AI tắt). Không retry: lỗi mạng hiện ngay để người dùng thử lại. */
export function useAiHealth() {
  return useQuery({
    queryKey: aiKeys.health(),
    queryFn: ({ signal }) => aiService.health(signal),
    staleTime: 30_000,
    retry: false,
    refetchOnWindowFocus: false,
  });
}

export function useAiCodeHint() {
  return useMutation({ mutationFn: (input: AiCodeHintRequest) => aiService.codeHint(input) });
}

export function useAiGenerateQuiz() {
  return useMutation({ mutationFn: (input: AiQuizGenerateRequest) => aiService.generateQuiz(input) });
}

/**
 * Bug "tim đỏ nhưng số vote đứng yên": vote/bỏ vote chỉ invalidate ["discussions"] nên query chi tiết
 * ["discussion", slug] không được làm mới, số upvote_count chỉ đổi khi tải lại trang.
 */
import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createAppQueryClient } from "@/lib/query-client";

const getPostBySlug = vi.fn();
const vote = vi.fn();
const removeVote = vi.fn();
vi.mock("@/services/discussion.service", () => ({
  discussionService: {
    getPostBySlug: (...a: unknown[]) => getPostBySlug(...a),
    vote: (...a: unknown[]) => vote(...a),
    removeVote: (...a: unknown[]) => removeVote(...a),
  },
}));

import { useDiscussionPost, useRemoveVoteDiscussion, useVoteDiscussion } from "./use-discussions";

function setup() {
  const qc = createAppQueryClient();
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
  return renderHook(
    () => ({ detail: useDiscussionPost("bai-1"), vote: useVoteDiscussion(), unvote: useRemoveVoteDiscussion() }),
    { wrapper },
  );
}

beforeEach(() => {
  getPostBySlug.mockReset()
    .mockResolvedValueOnce({ id: "p1", slug: "bai-1", upvote_count: 0, user_vote: null, comments: [] })
    .mockResolvedValue({ id: "p1", slug: "bai-1", upvote_count: 1, user_vote: "upvote", comments: [] });
  vote.mockReset().mockResolvedValue(undefined);
  removeVote.mockReset().mockResolvedValue(undefined);
});

describe("vote diễn đàn làm mới trang chi tiết", () => {
  it("vote bài: GET lại chi tiết, số vote cập nhật không cần tải lại", async () => {
    const { result } = setup();
    await waitFor(() => expect(result.current.detail.data?.upvote_count).toBe(0));
    await act(() => result.current.vote.mutateAsync({ id: "p1", voteType: "upvote" }));
    await waitFor(() => expect(result.current.detail.data?.upvote_count).toBe(1));
    expect(getPostBySlug).toHaveBeenCalledTimes(2);
  });

  it("bỏ vote: cũng GET lại chi tiết", async () => {
    const { result } = setup();
    await waitFor(() => expect(result.current.detail.data).toBeTruthy());
    await act(() => result.current.unvote.mutateAsync({ id: "p1" }));
    await waitFor(() => expect(getPostBySlug).toHaveBeenCalledTimes(2));
  });
});

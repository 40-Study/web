/**
 * Bấm đúp nút thích gửi hai lượt thích liên tiếp, lượt sau bị API từ chối ("already voted with same type").
 * Nút thích bài và bình luận phải khoá khi lượt vote/bỏ vote trước còn chờ.
 */
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/stores/auth.store", () => ({
  useAuthStore: (selector: (s: { sessionStatus: string; user: { id: string } | null }) => unknown) =>
    selector({ sessionStatus: "authenticated", user: { id: "u-viewer" } }),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn(), push: vi.fn() }) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const post = {
  id: "p1",
  slug: "bai-thich",
  title: "Bài thích",
  content: "<p>nội dung</p>",
  category: "project",
  author_id: "u-author",
  author_name: "An",
  created_at: new Date().toISOString(),
  upvote_count: 0,
  reply_count: 1,
  comments: [
    { id: "c1", content: "<p>bình luận</p>", author_id: "u-other", author_name: "Bình", created_at: new Date().toISOString(), upvote_count: 0, replies: [] },
  ],
};
const voteMutate = vi.fn();
const removeMutate = vi.fn();
let votePending = false;
let removePending = false;
vi.mock("@/hooks/queries/use-discussions", () => ({
  useDiscussionPost: () => ({ data: post, isLoading: false }),
  useAddDiscussionComment: () => ({ mutate: vi.fn(), isPending: false }),
  useVoteDiscussion: () => ({ mutate: voteMutate, isPending: votePending }),
  useRemoveVoteDiscussion: () => ({ mutate: removeMutate, isPending: removePending }),
  useDeleteDiscussion: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));
vi.mock("@/components/editor/tiptap-editor", () => ({ TiptapEditor: () => <div /> }));

import DiscussionDetailPage from "./page";

const postLike = () => screen.getByRole("button", { name: /Thích bài viết/ }) as HTMLButtonElement;
const commentLike = () => screen.getByRole("button", { name: /Thích bình luận/ }) as HTMLButtonElement;

beforeEach(() => {
  votePending = false;
  removePending = false;
  voteMutate.mockClear();
  removeMutate.mockClear();
});

describe("DiscussionDetailPage — khoá nút thích khi lượt trước còn chờ", () => {
  it("không chờ gì: bấm thích bài và bình luận gửi đúng một lượt mỗi nút", () => {
    render(<DiscussionDetailPage params={{ slug: "bai-thich" }} />);
    expect(postLike().disabled).toBe(false);
    expect(commentLike().disabled).toBe(false);
    fireEvent.click(postLike());
    fireEvent.click(commentLike());
    expect(voteMutate).toHaveBeenCalledWith({ id: "p1", voteType: "upvote" });
    expect(voteMutate).toHaveBeenCalledWith({ id: "c1", voteType: "upvote" });
  });

  it("đang gửi thích: cả nút bài lẫn bình luận bị khoá, bấm không gửi thêm", () => {
    votePending = true;
    render(<DiscussionDetailPage params={{ slug: "bai-thich" }} />);
    expect(postLike().disabled).toBe(true);
    expect(commentLike().disabled).toBe(true);
    fireEvent.click(postLike());
    fireEvent.click(commentLike());
    expect(voteMutate).not.toHaveBeenCalled();
    expect(removeMutate).not.toHaveBeenCalled();
  });

  it("đang gỡ thích: các nút thích cũng bị khoá", () => {
    removePending = true;
    render(<DiscussionDetailPage params={{ slug: "bai-thich" }} />);
    expect(postLike().disabled).toBe(true);
    expect(commentLike().disabled).toBe(true);
  });
});

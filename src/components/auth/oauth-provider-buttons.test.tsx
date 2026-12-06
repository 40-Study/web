import { render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const get = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api-client", () => ({ api: { get } }));

import { resetOAuthProvidersCacheForTest } from "@/hooks/queries/use-oauth-providers";
import { OAuthProviderButtons } from "./oauth-provider-buttons";

const label = (name: string) => screen.queryByRole("button", { name: `Đăng nhập với ${name}` });

beforeEach(() => {
  get.mockReset();
  resetOAuthProvidersCacheForTest();
});

describe("OAuthProviderButtons", () => {
  it("chỉ hiện provider backend đã bật (và Apple sắp có)", async () => {
    get.mockResolvedValue({ data: { data: { providers: ["google", "unknown"] } } });
    render(<OAuthProviderButtons />);
    await waitFor(() => expect(label("Facebook")).toBeNull());
    expect(label("Google")).not.toBeNull();
    expect(label("GitHub")).toBeNull();
    expect(label("Apple")).not.toBeNull();
    expect(get).toHaveBeenCalledWith("/auth/oauth/providers");
  });

  it("backend chưa có endpoint thì giữ đủ nút như trước", async () => {
    get.mockRejectedValue(new Error("404"));
    render(<OAuthProviderButtons iconOnly />);
    await waitFor(() => expect(get).toHaveBeenCalled());
    for (const name of ["Google", "Facebook", "GitHub", "Apple"]) expect(label(name)).not.toBeNull();
  });

  it("không provider nào bật thì chỉ còn Apple", async () => {
    get.mockResolvedValue({ data: { data: { providers: [] } } });
    render(<OAuthProviderButtons />);
    await waitFor(() => expect(label("Google")).toBeNull());
    expect(label("Facebook")).toBeNull();
    expect(label("Apple")).not.toBeNull();
  });
});

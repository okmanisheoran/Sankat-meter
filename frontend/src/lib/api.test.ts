import { afterEach, describe, expect, it, vi } from "vitest";

import { getHealth } from "./api";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("API routing", () => {
  it("uses the same-origin API path when no external API URL is configured", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValue(
        new Response(JSON.stringify({ status: "ok" }), {
          headers: { "Content-Type": "application/json" },
        }),
      );
    vi.stubGlobal("fetch", fetchMock);

    await expect(getHealth()).resolves.toEqual({ status: "ok" });

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/health",
      expect.objectContaining({ cache: "no-store" }),
    );
  });
});

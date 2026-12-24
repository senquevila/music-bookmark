import { describe, expect, it } from "vitest";

import { ApiError, api } from "../app/api";
import { mockApi, notAuthenticated } from "./utils";

async function thrown(promise: Promise<unknown>) {
  try {
    await promise;
  } catch (error) {
    return error;
  }
  throw new Error("expected a rejection");
}

describe("api()", () => {
  it("redirects to /login on 401 not_authenticated", async () => {
    mockApi({ "GET /api/me": notAuthenticated });
    const error = (await thrown(api("/me"))) as Response;
    expect(error.status).toBe(302);
    expect(error.headers.get("Location")).toBe("/login");
  });

  it("turns other errors into ApiError with code and message", async () => {
    mockApi({ "POST /api/auth/login": { status: 401, json: { code: "invalid_credentials", message: "Wrong." } } });
    const error = (await thrown(api("/auth/login", { method: "POST", json: {} }))) as ApiError;
    expect(error).toBeInstanceOf(ApiError);
    expect([error.status, error.code, error.message]).toEqual([401, "invalid_credentials", "Wrong."]);
  });

  it("sends JSON and reads JSON, and handles 204", async () => {
    const fetchMock = mockApi({
      "POST /api/x": ({ body }) => ({ json: { echoed: body } }),
      "DELETE /api/x": { status: 204 },
    });
    expect(await api("/x", { method: "POST", json: { a: 1 } })).toEqual({ echoed: { a: 1 } });
    expect(fetchMock.mock.calls[0][1]?.headers).toEqual({ "Content-Type": "application/json" });
    expect(await api("/x", { method: "DELETE" })).toBeUndefined();
  });

  it("reports a network failure as a friendly ApiError", async () => {
    globalThis.fetch = (() => Promise.reject(new TypeError("down"))) as typeof fetch;
    const error = (await thrown(api("/me"))) as ApiError;
    expect(error.code).toBe("network");
  });
});

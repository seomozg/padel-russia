// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiClient, ApiError, isNotFoundError } from "./api";

const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });

describe("ApiClient: повтор временных ошибок (SSR)", () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    vi.stubGlobal("fetch", fetchMock);
    fetchMock.mockReset();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("повторяет 429 и возвращает данные со второй попытки", async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ message: "Too many requests" }, 429))
      .mockResolvedValueOnce(jsonResponse({ slug: "padel-park", name: "Padel Park" }));

    const client = new ApiClient("http://backend:3001");
    const court = await client.getCourt("padel-park");

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(court.slug).toBe("padel-park");
  });

  it("после трёх 503 бросает ApiError со статусом", async () => {
    fetchMock.mockImplementation(async () => jsonResponse({ message: "unavailable" }, 503));

    const client = new ApiClient("http://backend:3001");

    await expect(client.getCourts()).rejects.toMatchObject({ status: 503 });
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it("404 не повторяет и распознаётся как «не найдено»", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ message: "Court not found" }, 404));

    const client = new ApiClient("http://backend:3001");
    const error = await client.getCourt("nope").catch((e: unknown) => e);

    expect(error).toBeInstanceOf(ApiError);
    expect(isNotFoundError(error)).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("мутации (POST) не повторяет даже при 503", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ message: "boom" }, 503));

    const client = new ApiClient("http://backend:3001");

    await expect(
      client.createReview({ courtId: "c1", rating: 5, text: "ok" })
    ).rejects.toMatchObject({ status: 503 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

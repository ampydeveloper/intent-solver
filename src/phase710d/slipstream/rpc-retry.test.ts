import {
    describe,
    it,
    expect,
    vi
} from "vitest";

import {
    isRetryable,
    withRpcRetry,
    safeError
} from "./rpc-retry";

const options = {

    attempts: 3,

    initialDelayMs: 0,

    maximumDelayMs: 0

};

describe("Slipstream RPC retry", () => {

    it("returns successful result", async () => {

        const operation = vi.fn()
            .mockResolvedValue(100n);

        expect(
            await withRpcRetry(operation, options)
        ).toBe(100n);

        expect(operation).toHaveBeenCalledTimes(1);
    });

    it("retries rate limit errors", async () => {

        const operation = vi.fn()
            .mockRejectedValueOnce(
                new Error("429 Too Many Requests")
            )
            .mockResolvedValue(100n);

        expect(
            await withRpcRetry(operation, options)
        ).toBe(100n);

        expect(operation).toHaveBeenCalledTimes(2);
    });

    it("retries temporary network errors", async () => {

        const operation = vi.fn()
            .mockRejectedValueOnce(
                new Error("ECONNRESET")
            )
            .mockResolvedValue(100n);

        expect(
            await withRpcRetry(operation, options)
        ).toBe(100n);
    });

    it("does not retry deterministic errors", async () => {

        const operation = vi.fn()
            .mockRejectedValue(
                new Error("Pool factory mismatch")
            );

        await expect(
            withRpcRetry(operation, options)
        ).rejects.toThrow("Pool factory mismatch");

        expect(operation).toHaveBeenCalledTimes(1);
    });

    it("stops after maximum attempts", async () => {

        const operation = vi.fn()
            .mockRejectedValue(
                new Error("503 Service Unavailable")
            );

        await expect(
            withRpcRetry(operation, options)
        ).rejects.toThrow();

        expect(operation).toHaveBeenCalledTimes(3);
    });

    it("rejects invalid retry configuration", async () => {

        await expect(

            withRpcRetry(
                async () => 1,
                { attempts: 0 }
            )

        ).rejects.toThrow();
    });

    it("recognizes timeout errors", () => {

        expect(
            isRetryable(new Error("Request timed out"))
        ).toBe(true);
    });

    it("does not retry invalid pool identity", () => {

        expect(
            isRetryable(new Error("Pool token mismatch"))
        ).toBe(false);
    });

    it("redacts RPC URLs", () => {

        expect(

            safeError(
                new Error(
                    "Failed at https://example.com/private-key"
                )
            )

        ).not.toContain("private-key");
    });

});

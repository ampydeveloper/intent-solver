import {
    describe,
    expect,
    it
} from "vitest";

import {
    CapitalBudget
} from "./budget";

describe("Capital evaluation budget", () => {

    it("counts attempted evaluations", () => {

        const b = new CapitalBudget();

        b.reserve();

        expect(b.stats().attempts).toBe(1);
    });

    it("enforces total evaluation limit", () => {

        const b = new CapitalBudget(1);

        b.reserve();

        expect(b.canEvaluate()).toBe(false);

        expect(() =>
            b.reserve()
        ).toThrow();
    });

    it("enforces refinement budget", () => {

        const b = new CapitalBudget(10, 1);

        b.reserve(true);

        expect(b.canEvaluate(true)).toBe(false);
        expect(b.canEvaluate(false)).toBe(true);
    });

    it("opens after three consecutive failures", () => {

        const b = new CapitalBudget();

        for (let i = 0; i < 3; i++) {

            b.reserve();

            b.recordFailure();
        }

        expect(b.stats().circuitOpen).toBe(true);
    });

    it("resets consecutive failures", () => {

        const b = new CapitalBudget();

        b.reserve();
        b.recordFailure();

        b.reserve();
        b.recordSuccess();

        expect(
            b.stats().consecutiveFailures
        ).toBe(0);

        expect(b.stats().failures).toBe(1);
    });

    it("enforces total error limit", () => {

        const b = new CapitalBudget();

        for (let i = 0; i < 10; i++) {

            b.reserve();
            b.recordFailure();

            if (i < 9) {
                b.reserve();
                b.recordSuccess();
            }
        }

        expect(b.stats().circuitOpen).toBe(true);
    });

    it("rejects unsafe evaluation limits", () => {

        expect(() =>
            new CapitalBudget(12001)
        ).toThrow();
    });

    it("rejects invalid refinement limits", () => {

        expect(() =>
            new CapitalBudget(1000, 601)
        ).toThrow();
    });
});

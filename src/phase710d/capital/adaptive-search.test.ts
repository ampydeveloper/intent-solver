import {
    describe,
    expect,
    it
} from "vitest";

import {
    midpoint,
    proposeRefinement
} from "./adaptive-search";

import {
    rankCandidates,
    selectCandidateRoutes
} from "./ranking";

import {
    accountCapital
} from "./accounting";

const U = 1000000n;

describe("Adaptive capital search", () => {

    it("calculates midpoint", () => {

        expect(
            midpoint(100n * U, 500n * U)
        ).toBe(300n * U);
    });

    it("does not repeat adjacent sizes", () => {

        expect(
            midpoint(10n * U, 11n * U)
        ).toBeNull();
    });

    it("rejects reversed intervals", () => {

        expect(() =>
            midpoint(100n * U, 10n * U)
        ).toThrow();
    });

    it("refines around the best observation", () => {

        const result = proposeRefinement([

            {
                input: 10n * U,
                gross: 10000n
            },

            {
                input: 100n * U,
                gross: 1000000n
            },

            {
                input: 1000n * U,
                gross: -1000000n
            }

        ]);

        expect(result).toEqual([
            55n * U,
            550n * U
        ]);
    });

    it("does not propose tested sizes", () => {

        const result = proposeRefinement([

            {
                input: 1n * U,
                gross: 1000n
            },

            {
                input: 2n * U,
                gross: 1000n
            }

        ]);

        expect(result).not.toContain(1n * U);
        expect(result).not.toContain(2n * U);
    });

    it("returns nothing for unavailable quotes", () => {

        expect(
            proposeRefinement([
                {
                    input: 100n * U,
                    gross: null
                }
            ])
        ).toEqual([]);
    });

    it("rejects duplicate observations", () => {

        expect(() =>
            proposeRefinement([
                {
                    input: 100n * U,
                    gross: 1n
                },
                {
                    input: 100n * U,
                    gross: 2n
                }
            ])
        ).toThrow();
    });

    it("limits proposal count", () => {

        expect(
            proposeRefinement(
                [
                    {
                        input: 100n * U,
                        gross: U
                    }
                ],
                1
            ).length
        ).toBeLessThanOrEqual(1);
    });

    it("respects maximum capital", () => {

        const result = proposeRefinement([
            {
                input: 10000n * U,
                gross: U
            }
        ]);

        expect(
            result.every(
                x => x <= 10000n * U
            )
        ).toBe(true);
    });
});

describe("Capital candidate ranking", () => {

    const candidates = [

        {
            routeId: "large",
            accounting: accountCapital(
                1000n * U,
                1002n * U
            )
        },

        {
            routeId: "efficient",
            accounting: accountCapital(
                10n * U,
                11n * U
            )
        }

    ];

    it("ranks absolute gross", () => {

        expect(
            rankCandidates(
                candidates,
                "gross"
            )[0].routeId
        ).toBe("large");
    });

    it("ranks capital efficiency", () => {

        expect(
            rankCandidates(
                candidates,
                "efficiency"
            )[0].routeId
        ).toBe("efficient");
    });

    it("ranks optimistic net", () => {

        expect(
            rankCandidates(
                candidates,
                "optimisticNet"
            )[0].routeId
        ).toBe("efficient");
    });

    it("selects unique route IDs", () => {

        const selected =
            selectCandidateRoutes(
                [
                    ...candidates,
                    ...candidates
                ],
                10
            );

        expect(selected.length).toBe(2);
    });

    it("respects candidate limit", () => {

        expect(
            selectCandidateRoutes(
                candidates,
                1
            ).length
        ).toBe(1);
    });

    it("does not mutate candidates", () => {

        rankCandidates(
            candidates,
            "efficiency"
        );

        expect(
            candidates[0].routeId
        ).toBe("large");
    });
});

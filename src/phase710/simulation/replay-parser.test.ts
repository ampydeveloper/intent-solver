import { describe, it, expect } from "vitest";

import { parseReplayOutput } from "./replay-parser";

const fixture = `
REPLAY_BLOCK: 66961043
REPLAY_INPUT: 100000000
REPLAY_EXPECTED_OUTPUT: 99710066
REPLAY_ACTUAL_OUTPUT: 99710066
REPLAY_GROSS: -289934
REPLAY_CALL_GAS: 450761
`;

describe("Historical replay parser", () => {

    it("parses historical block", () => {
        expect(
            parseReplayOutput(fixture).block
        ).toBe(66961043n);
    });

    it("parses actual output", () => {
        expect(
            parseReplayOutput(fixture).actualOutput
        ).toBe(99710066n);
    });

    it("parses negative gross", () => {
        expect(
            parseReplayOutput(fixture).gross
        ).toBe(-289934n);
    });

    it("identifies exact quote match", () => {
        expect(
            parseReplayOutput(fixture).quoteMatched
        ).toBe(true);
    });

    it("identifies quote discrepancy", () => {
        const result = parseReplayOutput(
            fixture
                .replace(
                    "ACTUAL_OUTPUT: 99710066",
                    "ACTUAL_OUTPUT: 99700000"
                )
                .replace("-289934", "-300000")
        );

        expect(result.quoteMatched).toBe(false);
        expect(result.quoteDifference).toBe(-10066n);
    });

    it("rejects missing gas data", () => {
        expect(() =>
            parseReplayOutput(
                fixture.replace(
                    "REPLAY_CALL_GAS: 450761",
                    ""
                )
            )
        ).toThrow();
    });

    it("rejects inconsistent gross accounting", () => {
        expect(() =>
            parseReplayOutput(
                fixture.replace("-289934", "100000")
            )
        ).toThrow();
    });

    it("rejects duplicate fields", () => {
        expect(() =>
            parseReplayOutput(
                fixture +
                "\nREPLAY_INPUT: 100000000\n"
            )
        ).toThrow();
    });

    it("does not invent net profit", () => {
        const result = parseReplayOutput(fixture);

        expect(result.net).toBeNull();
        expect(result.verifiedProfit).toBe(false);
    });
});

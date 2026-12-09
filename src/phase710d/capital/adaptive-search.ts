import {
    CAPITAL_CONFIG,
    validateCapital
} from "./config";

export interface CapitalObservation {

    input: bigint;

    gross: bigint | null;

}

export function midpoint(
    lower: bigint,
    upper: bigint
): bigint | null {

    validateCapital(lower);
    validateCapital(upper);

    if (upper <= lower) {
        throw new Error("Invalid interval");
    }

    const step = CAPITAL_CONFIG.capitalStep;

    const middle =
        ((lower + upper) / 2n / step) * step;

    if (
        middle <= lower ||
        middle >= upper
    ) {
        return null;
    }

    return middle;
}

export function proposeRefinement(
    observations: readonly CapitalObservation[],
    maximumProposals = 2
): bigint[] {

    if (
        !Number.isSafeInteger(maximumProposals) ||
        maximumProposals < 1
    ) {
        throw new Error("Invalid proposal limit");
    }

    const observed = new Map<
        bigint,
        CapitalObservation
    >();

    for (const item of observations) {

        validateCapital(item.input);

        if (observed.has(item.input)) {
            throw new Error("Duplicate observation");
        }

        observed.set(item.input, item);
    }

    const valid = [...observed.values()]
        .filter(
            (
                item
            ): item is {
                input: bigint;
                gross: bigint;
            } => item.gross !== null
        );

    if (valid.length === 0) {
        return [];
    }

    valid.sort((a, b) => {

        const aRisk =
            (
                a.input *
                CAPITAL_CONFIG.riskBps +
                9999n
            ) / 10000n;

        const bRisk =
            (
                b.input *
                CAPITAL_CONFIG.riskBps +
                9999n
            ) / 10000n;

        const aScore = a.gross - aRisk;

        const bScore = b.gross - bRisk;

        if (aScore > bScore) return -1;
        if (aScore < bScore) return 1;

        return a.input < b.input ? -1 :
            a.input > b.input ? 1 : 0;
    });

    const best = valid[0].input;

    const tested = [...observed.keys()]
        .sort(
            (a, b) => a < b ? -1 :
                a > b ? 1 : 0
        );

    const index = tested.indexOf(best);

    const lower =
        tested[index - 1] ??
        CAPITAL_CONFIG.minimumCapital;

    const upper =
        tested[index + 1] ??
        CAPITAL_CONFIG.maximumCapital;

    const proposals = new Set<bigint>();

    function add(value: bigint | null) {

        if (
            value !== null &&
            !observed.has(value) &&
            proposals.size < maximumProposals
        ) {

            validateCapital(value);

            proposals.add(value);
        }
    }

    if (lower < best) {
        add(midpoint(lower, best));
    }

    if (upper > best) {
        add(midpoint(best, upper));
    }

    // Include boundaries when the best
    // observed size is at an endpoint.

    if (index === 0) {
        add(CAPITAL_CONFIG.minimumCapital);
    }

    if (index === tested.length - 1) {
        add(CAPITAL_CONFIG.maximumCapital);
    }

    return [...proposals];
}

import type {
    CapitalAccounting
} from "./accounting";

export interface CapitalCandidate {

    routeId: string;

    accounting: CapitalAccounting;

}

export type RankingObjective =
    | "gross"
    | "optimisticNet"
    | "efficiency";

export function compareCandidates(
    a: CapitalCandidate,
    b: CapitalCandidate,
    objective: RankingObjective
): number {

    let left: bigint;
    let right: bigint;

    if (objective === "efficiency") {

        // Exact ratio comparison without rounding.

        left =
            a.accounting.gross *
            b.accounting.input;

        right =
            b.accounting.gross *
            a.accounting.input;

    } else {

        left = a.accounting[objective];

        right = b.accounting[objective];

    }

    if (left > right) return -1;
    if (left < right) return 1;

    if (
        a.accounting.input <
        b.accounting.input
    ) return -1;

    if (
        a.accounting.input >
        b.accounting.input
    ) return 1;

    return a.routeId.localeCompare(b.routeId);
}

export function rankCandidates(
    candidates: readonly CapitalCandidate[],
    objective: RankingObjective
) {

    return [...candidates].sort(
        (a, b) =>
            compareCandidates(a, b, objective)
    );
}

export function selectCandidateRoutes(
    candidates: readonly CapitalCandidate[],
    maximumRoutes: number
): string[] {

    if (
        !Number.isSafeInteger(maximumRoutes) ||
        maximumRoutes < 1
    ) {
        throw new Error("Invalid candidate limit");
    }

    const objectives: RankingObjective[] = [
        "gross",
        "optimisticNet",
        "efficiency"
    ];

    const lists = objectives.map(
        objective =>
            rankCandidates(candidates, objective)
    );

    const selected = new Set<string>();

    const positions = [0, 0, 0];

    while (selected.size < maximumRoutes) {

        let added = false;

        for (let i = 0; i < lists.length; i++) {

            while (
                positions[i] < lists[i].length
            ) {

                const candidate =
                    lists[i][positions[i]++];

                if (
                    selected.has(candidate.routeId)
                ) continue;

                selected.add(candidate.routeId);

                added = true;

                break;
            }

            if (
                selected.size >= maximumRoutes
            ) break;
        }

        if (!added) break;
    }

    return [...selected];
}

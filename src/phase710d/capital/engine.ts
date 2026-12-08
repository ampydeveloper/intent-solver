import type {
    CircularRoute,
    HistoricalQuoteProvider
} from "../routing/types";

import {
    evaluateCircularRoute
} from "../routing/evaluator";

import {
    safeError
} from "../slipstream/rpc-retry";

import {
    CAPITAL_CONFIG,
    validateCapital,
    assertCapitalSimulation
} from "./config";

import {
    accountCapital
} from "./accounting";

import {
    selectCandidateRoutes,
    rankCandidates,
    type CapitalCandidate
} from "./ranking";

import {
    proposeRefinement,
    type CapitalObservation
} from "./adaptive-search";

import {
    CapitalBudget
} from "./budget";

type RouteResult = Awaited<
    ReturnType<typeof evaluateCircularRoute>
>;

export interface CapitalResearchOptions {

    coarseSizes?: readonly bigint[];

    maximumCandidates?: number;

    maximumRounds?: number;

    maximumEvaluations?: number;

    maximumRefinement?: number;

    onProgress?: (
        progress: ReturnType<
            CapitalBudget["stats"]
        >
    ) => void;

}

export async function runCapitalResearch(

    routes: readonly CircularRoute[],

    provider: HistoricalQuoteProvider,

    options: CapitalResearchOptions = {}

) {

    assertCapitalSimulation();

    if (routes.length === 0) {
        throw new Error("No research routes");
    }

    const coarseSizes =
        options.coarseSizes ??
        CAPITAL_CONFIG.coarseSizes;

    const maximumCandidates =
        options.maximumCandidates ??
        CAPITAL_CONFIG.maximumCandidates;

    const maximumRounds =
        options.maximumRounds ??
        CAPITAL_CONFIG.maximumRefinementRounds;

    if (
        coarseSizes.length === 0 ||
        new Set(coarseSizes).size !==
            coarseSizes.length ||
        !Number.isSafeInteger(maximumCandidates) ||
        maximumCandidates < 1 ||
        maximumCandidates >
            CAPITAL_CONFIG.maximumCandidates ||
        !Number.isSafeInteger(maximumRounds) ||
        maximumRounds < 0 ||
        maximumRounds >
            CAPITAL_CONFIG.maximumRefinementRounds
    ) {
        throw new Error("Invalid research options");
    }

    for (const size of coarseSizes) {
        validateCapital(size);
    }

    const budget = new CapitalBudget(

        options.maximumEvaluations,

        options.maximumRefinement

    );

    const routeMap = new Map(
        routes.map(route => [route.id, route])
    );

    if (routeMap.size !== routes.length) {
        throw new Error("Duplicate route IDs");
    }

    const blockNumber = routes[0].blockNumber;

    const blockHash =
        routes[0].blockHash.toLowerCase();

    const baseToken =
        routes[0].baseToken.toLowerCase();

    for (const route of routes) {

        if (
            route.blockNumber !== blockNumber ||
            route.blockHash.toLowerCase() !==
                blockHash ||
            route.baseToken.toLowerCase() !==
                baseToken
        ) {
            throw new Error("Mixed research snapshots");
        }
    }

    const results: {

        stage: "coarse" | "research" | "refinement";

        result: RouteResult;

    }[] = [];

    const errors: {

        routeId: string;

        amountIn: bigint;

        reason: string;

    }[] = [];

    const candidates: CapitalCandidate[] = [];

    const observations = new Map<
        string,
        CapitalObservation[]
    >();

    const attempted = new Set<string>();

    let coarseCompleted = 0;

    let refinementCompleted = 0;

    async function evaluate(

        route: CircularRoute,

        amount: bigint,

        stage:
            | "coarse"
            | "research"
            | "refinement"

    ) {

        validateCapital(amount);

        const refinement = stage !== "coarse";

        const key = JSON.stringify([
            route.id,
            amount.toString()
        ]);

        if (attempted.has(key)) {
            return false;
        }

        if (!budget.canEvaluate(refinement)) {
            return false;
        }

        budget.reserve(refinement);

        attempted.add(key);

        try {

            const result =
                await evaluateCircularRoute(

                    route,

                    amount,

                    provider

                );

            const list =
                observations.get(route.id) ?? [];

            if (result.status === "quoted") {

                const accounting =
                    accountCapital(
                        result.amountIn,
                        result.amountOut
                    );

                candidates.push({

                    routeId: route.id,

                    accounting

                });

                list.push({

                    input: amount,

                    gross: accounting.gross

                });

            } else {

                list.push({

                    input: amount,

                    gross: null

                });
            }

            observations.set(route.id, list);

            results.push({ stage, result });

            budget.recordSuccess();

        } catch (error) {

            budget.recordFailure();

            errors.push({

                routeId: route.id,

                amountIn: amount,

                reason: safeError(error)

            });
        }

        if (refinement) {
            refinementCompleted++;
        } else {
            coarseCompleted++;
        }

        if (
            budget.stats().attempts % 100 === 0
        ) {

            options.onProgress?.(
                budget.stats()
            );
        }

        return true;
    }

    coarse:
    for (const amount of coarseSizes) {

        for (const route of routes) {

            if (!budget.canEvaluate()) {
                break coarse;
            }

            await evaluate(
                route,
                amount,
                "coarse"
            );
        }
    }

    const coarsePlanned =
        routes.length * coarseSizes.length;

    const coarseComplete =
        coarseCompleted === coarsePlanned;

    const selectedRoutes =
        coarseComplete &&
        errors.length === 0 &&
        !budget.stats().circuitOpen

        ? selectCandidateRoutes(
            candidates,
            maximumCandidates
        )

        : [];

    // Explore the remaining configured capital
    // sizes for shortlisted routes.

    research:
    for (
        const amount of
        CAPITAL_CONFIG.researchSizes
    ) {

        for (const id of selectedRoutes) {

            if (!budget.canEvaluate(true)) {
                break research;
            }

            await evaluate(

                routeMap.get(id)!,

                amount,

                "research"

            );
        }
    }

    refinement:
    for (
        let round = 0;
        round < maximumRounds;
        round++
    ) {

        let progressed = false;

        for (const id of selectedRoutes) {

            const proposals =
                proposeRefinement(

                    observations.get(id) ?? [],

                    2

                );

            for (const amount of proposals) {

                if (!budget.canEvaluate(true)) {
                    break refinement;
                }

                const evaluated = await evaluate(

                    routeMap.get(id)!,

                    amount,

                    "refinement"

                );

                if (evaluated) {
                    progressed = true;
                }
            }
        }

        if (!progressed) break;
    }

    const rankedGross =
        rankCandidates(candidates, "gross");

    const rankedRisk =
        rankCandidates(
            candidates,
            "optimisticNet"
        );

    const rankedEfficiency =
        rankCandidates(
            candidates,
            "efficiency"
        );

    return {

        summary: {

            blockNumber,

            blockHash,

            structuralRoutes: routes.length,

            coarseSizes,

            coarsePlanned,

            coarseCompleted,

            coarseComplete,

            refinementCompleted,

            selectedRoutes: selectedRoutes.length,

            processed: budget.stats().attempts,

            quoted: candidates.length,

            qualityRejected: results.filter(

                item =>
                    item.result.status ===
                        "quality_rejected"

            ).length,

            noQuote: results.filter(

                item =>
                    item.result.status ===
                        "no_quote"

            ).length,

            positiveGross: candidates.filter(

                item =>
                    item.accounting.positiveGross

            ).length,

            positiveBeforeFees: candidates.filter(

                item =>
                    item.accounting.passesRiskBuffer

            ).length,

            passesMinimumBeforeFees:
                candidates.filter(

                    item =>
                        item.accounting
                            .passesMinimumBeforeFees

                ).length,

            bestGross:
                rankedGross[0]?.accounting.gross ??
                null,

            errors: errors.length,

            budget: budget.stats(),

            simulationOnly: true,

            atomicExecutionVerified: false,

            completeFeesKnown: false,

            executedTrades: 0,

            verifiedProfit: false,

            broadcastAllowed: false

        },

        selectedRoutes,

        results,

        candidates,

        errors,

        rankings: {

            gross: rankedGross.slice(0, 50),

            optimisticNet:
                rankedRisk.slice(0, 50),

            efficiency:
                rankedEfficiency.slice(0, 50)

        }
    };
}

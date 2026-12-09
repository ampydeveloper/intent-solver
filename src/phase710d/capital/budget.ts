
import {
    CAPITAL_CONFIG
} from "./config";

export class CapitalBudget {

    private attempts = 0;

    private failures = 0;

    private consecutiveFailures = 0;

    private refinementAttempts = 0;

    constructor(
        private readonly maximumEvaluations: number =
            CAPITAL_CONFIG.maximumEvaluations,

        private readonly maximumRefinement: number =
            CAPITAL_CONFIG.maximumRefinementEvaluations
    ) {

        if (
            !Number.isSafeInteger(
                maximumEvaluations
            ) ||
            maximumEvaluations < 1 ||
            maximumEvaluations >
                CAPITAL_CONFIG.maximumEvaluations ||
            !Number.isSafeInteger(
                maximumRefinement
            ) ||
            maximumRefinement < 0 ||
            maximumRefinement >
                CAPITAL_CONFIG.maximumRefinementEvaluations
        ) {
            throw new Error("Invalid evaluation budget");
        }
    }

    canEvaluate(refinement = false): boolean {

        return (

            this.attempts <
                this.maximumEvaluations &&

            this.failures <
                CAPITAL_CONFIG.maximumTotalErrors &&

            this.consecutiveFailures <
                CAPITAL_CONFIG.maximumConsecutiveErrors &&

            (
                !refinement ||
                this.refinementAttempts <
                    this.maximumRefinement
            )
        );
    }

    reserve(refinement = false): void {

        if (!this.canEvaluate(refinement)) {
            throw new Error("Evaluation budget exhausted");
        }

        this.attempts++;

        if (refinement) {
            this.refinementAttempts++;
        }
    }

    recordSuccess(): void {

        this.consecutiveFailures = 0;

    }

    recordFailure(): void {

        this.failures++;

        this.consecutiveFailures++;

    }

    stats() {

        return {

            attempts: this.attempts,

            failures: this.failures,

            consecutiveFailures:
                this.consecutiveFailures,

            refinementAttempts:
                this.refinementAttempts,

            circuitOpen:
                this.consecutiveFailures >=
                    CAPITAL_CONFIG.maximumConsecutiveErrors ||
                this.failures >=
                    CAPITAL_CONFIG.maximumTotalErrors,

            budgetExhausted:
                this.attempts >=
                    this.maximumEvaluations

        };
    }
}

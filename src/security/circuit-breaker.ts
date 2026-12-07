
import {
    SECURITY_CONFIG,
    type SecurityConfig
} from "./config";

import type {
    CircuitState,
    CircuitStatus
} from "./types";

export class CircuitBreaker {

    private state: CircuitState =
        "CLOSED";

    private failures = 0;

    private dailyLossUsd = 0n;

    private openedAt: number | null =
        null;

    private reason: string | null =
        null;

    private trialInProgress = false;

    private day: string;

    constructor(

        private readonly config:
            SecurityConfig =
                SECURITY_CONFIG,

        private readonly clock:
            () => number =
                Date.now

    ) {

        this.day =
            this.currentDay();
    }

    private currentDay(): string {

        return new Date(
            this.clock()
        ).toISOString().slice(0, 10);
    }

    private refreshDay(): void {

        const current =
            this.currentDay();

        if (current !== this.day) {

            this.day = current;

            this.dailyLossUsd = 0n;
        }
    }

    private open(
        reason: string
    ): void {

        this.state = "OPEN";

        this.reason = reason;

        this.openedAt =
            this.clock();

        this.trialInProgress = false;
    }

    canAttempt(): boolean {

        this.refreshDay();

        if (
            this.dailyLossUsd >=
            this.config.maximumDailyLossUsd
        ) {

            if (this.state !== "OPEN") {

                this.open(
                    "Daily simulated loss limit"
                );
            }

            return false;
        }

        if (this.state === "OPEN") {

            if (
                this.openedAt === null ||
                this.clock() -
                    this.openedAt <
                    this.config.cooldownMs
            ) {

                return false;
            }

            this.state =
                "HALF_OPEN";
        }

        if (this.state === "HALF_OPEN") {

            if (this.trialInProgress) {

                return false;
            }

            this.trialInProgress = true;
        }

        return true;
    }

    recordSuccess(
        netProfitUsd: bigint
    ): void {

        if (netProfitUsd < 0n) {

            this.recordFailure(
                "Negative simulated profit",
                -netProfitUsd
            );

            return;
        }

        this.refreshDay();

        this.failures = 0;

        this.trialInProgress = false;

        if (
            this.dailyLossUsd >=
            this.config.maximumDailyLossUsd
        ) {

            this.open(
                "Daily simulated loss limit"
            );

            return;
        }

        // An outstanding success must not close
        // a circuit opened by another failure.

        if (this.state === "OPEN") {

            return;
        }

        this.state = "CLOSED";

        this.openedAt = null;

        this.reason = null;
    }

    recordFailure(

        reason: string,

        simulatedLossUsd: bigint = 0n

    ): void {

        if (simulatedLossUsd < 0n) {

            throw new Error(
                "Loss must be nonnegative"
            );
        }

        this.refreshDay();

        this.failures += 1;

        this.dailyLossUsd +=
            simulatedLossUsd;

        this.trialInProgress = false;

        if (
            this.dailyLossUsd >=
            this.config.maximumDailyLossUsd
        ) {

            this.open(
                "Daily simulated loss limit"
            );

            return;
        }

        if (
            this.state === "HALF_OPEN" ||
            this.failures >=
                this.config
                    .maximumConsecutiveFailures
        ) {

            this.open(reason);
        }
    }

    status(): CircuitStatus {

        this.refreshDay();

        return {

            state: this.state,

            consecutiveFailures:
                this.failures,

            dailyLossUsd:
                this.dailyLossUsd,

            openedAt:
                this.openedAt,

            reason:
                this.reason
        };
    }
}

export const circuitBreaker =
    new CircuitBreaker();

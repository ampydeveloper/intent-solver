
import type {
    FlashLoanReserve,
    FlashLoanQuote
} from "./types";

import { FUNDING_CONFIG }
    from "./config";

export function calculatePremium(
    amount: bigint,
    premiumBps: bigint
): bigint {

    if (
        amount <= 0n ||
        premiumBps < 0n ||
        premiumBps > 10000n
    ) {
        throw new Error(
            "Invalid premium calculation"
        );
    }

    // Conservative rounding upward.
    return (
        amount * premiumBps + 9999n
    ) / 10000n;
}

export function calculateRepayment(
    amount: bigint,
    premiumBps: bigint
): bigint {

    return amount +
        calculatePremium(
            amount,
            premiumBps
        );
}

export function createFlashLoanQuote(
    reserve: FlashLoanReserve,
    amount: bigint
): FlashLoanQuote | null {

    if (
        !FUNDING_CONFIG.estimationEnabled ||
        !reserve.active ||
        reserve.paused ||
        !reserve.flashLoanEnabled ||
        amount <= 0n
    ) {
        return null;
    }

    const maxAvailable =
        reserve.availableLiquidity *
        FUNDING_CONFIG.liquidityLimitBps /
        10000n;

    if (amount > maxAvailable) {
        return null;
    }

    const premium =
        calculatePremium(
            amount,
            reserve.premiumBps
        );

    return {

        token: reserve.token,

        principal: amount,

        premiumBps:
            reserve.premiumBps,

        premium,

        repayment:
            amount + premium,

        availableLiquidity:
            reserve.availableLiquidity,

        blockNumber:
            reserve.blockNumber
    };
}

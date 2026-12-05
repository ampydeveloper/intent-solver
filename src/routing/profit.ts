
import {
    parseUnits,
    formatUnits
} from "viem";

import { TOKENS }
    from "../tokens";

import { CONFIG }
    from "./config";

import {
    estimateGasWei,
    ceilDiv
} from "./gas";

import type { PriceOracle }
    from "./price-oracle";

import type {
    ExecutionPlan,
    ProfitEstimate
} from "./types";

export async function calculateProfit(
    plan: ExecutionPlan,
    requiredOutput: bigint,
    gasPrice: bigint,
    oracle: PriceOracle
): Promise<ProfitEstimate> {

    if (requiredOutput <= 0n) {
        throw new Error(
            "Invalid required output"
        );
    }

    const gasWei = estimateGasWei(
        plan.gasUnits,
        gasPrice
    );

    const gasUsd = ceilDiv(
        gasWei *
        await oracle.getUsdPrice(TOKENS.WETH),
        10n ** 18n
    );

    const totalGasUsd =
        gasUsd +
        parseUnits(
            CONFIG.l1FeeBufferUsd,
            6
        );

    const gasCost =
        await oracle.usdToToken(
            totalGasUsd,
            plan.tokenOut
        );

    const extraFees =
        await oracle.usdToToken(
            parseUnits(
                CONFIG.extraFeeUsd,
                6
            ),
            plan.tokenOut
        );

    const riskBuffer = ceilDiv(
        plan.amountOut *
        CONFIG.riskBufferBps,
        10000n
    );

    const grossSpread =
        plan.amountOut -
        requiredOutput;

    const netProfit =
        grossSpread -
        gasCost -
        extraFees -
        riskBuffer;

    const netProfitUsdRaw =
        await oracle.tokenToUsd(
            netProfit,
            plan.tokenOut
        );

    const minimumProfit =
        parseUnits(
            CONFIG.minProfitUsd,
            6
        );

    return {
        grossSpread,
        gasCost,
        extraFees,
        riskBuffer,
        netProfit,

        netProfitUsd: Number(
            formatUnits(
                netProfitUsdRaw,
                6
            )
        ),

        estimatedGasUsd: Number(
            formatUnits(
                totalGasUsd,
                6
            )
        ),

        profitable:
            netProfit > 0n &&
            netProfitUsdRaw >= minimumProfit
    };
}

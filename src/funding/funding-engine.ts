
import {
    formatUnits,
    parseUnits
} from "viem";

import { TOKENS }
    from "../tokens";

import type { Token }
    from "../tokens";

import type {
    OptimizedResult
} from "../routing/types";

import {
    QuoteEngine
} from "../routing/quote-engine";

import {
    PriceOracle
} from "../routing/price-oracle";

import {
    getBufferedGasPrice,
    ceilDiv
} from "../routing/gas";

import { aaveFunding }
    from "./aave";

import { FUNDING_CONFIG }
    from "./config";

import {
    createFlashLoanQuote
} from "./calculator";

import type {
    FundingResult
} from "./types";

export class FundingEngine {

    async evaluate(

        optimized: OptimizedResult,

        fundingToken: Token,

        requiredFunding: bigint

    ): Promise<FundingResult | null> {

        const blockNumber =
            optimized.plan.blockNumber;

        const engine =
            new QuoteEngine(blockNumber);

        const oracle =
            new PriceOracle(engine);

        const originalProfitUsd =
            optimized.profit.netProfitUsd;

        // No external funding required.
        if (requiredFunding === 0n) {

            return {

                strategy: "callback-funded",

                loan: null,

                originalProfitUsd,

                fundingFeeUsd: 0,

                additionalGasUsd: 0,

                estimatedNetProfitUsd:
                    originalProfitUsd,

                candidate:
                    optimized.profit.profitable,

                requiresSettlementSimulation:
                    true,

                reason:
                    "Assumes callback-funded settlement"
            };
        }

        if (requiredFunding < 0n) {
            return null;
        }

        const fundingUsd =
            await oracle.tokenToUsd(
                requiredFunding,
                fundingToken
            );

        if (
            fundingUsd <
                FUNDING_CONFIG.minLoanUsd ||
            fundingUsd >
                FUNDING_CONFIG.maxLoanUsd
        ) {
            return null;
        }

        const reserve =
            await aaveFunding.getReserve(
                fundingToken,
                blockNumber
            );

        const loan =
            createFlashLoanQuote(
                reserve,
                requiredFunding
            );

        if (!loan) {
            return null;
        }

        const tokenPrice =
            await oracle.getUsdPrice(
                fundingToken
            );

        const fundingFeeUsdRaw =
            ceilDiv(
                loan.premium * tokenPrice,
                10n **
                    BigInt(fundingToken.decimals)
            );

        const gasPrice =
            await getBufferedGasPrice();

        const extraGasWei =
            FUNDING_CONFIG.extraGas *
            gasPrice;

        const ethPrice =
            await oracle.getUsdPrice(
                TOKENS.WETH
            );

        const extraGasUsdRaw =
            ceilDiv(
                extraGasWei * ethPrice,
                10n ** 18n
            );

        const originalProfitUsdRaw =
            await oracle.tokenToUsd(
                optimized.profit.netProfit,
                optimized.plan.tokenOut
            );

        const netUsdRaw =
            originalProfitUsdRaw -
            fundingFeeUsdRaw -
            extraGasUsdRaw;

        return {

            strategy: "flash-loan",

            loan,

            originalProfitUsd,

            fundingFeeUsd: Number(
                formatUnits(
                    fundingFeeUsdRaw,
                    6
                )
            ),

            additionalGasUsd: Number(
                formatUnits(
                    extraGasUsdRaw,
                    6
                )
            ),

            estimatedNetProfitUsd: Number(
                formatUnits(netUsdRaw, 6)
            ),

            candidate:
                netUsdRaw >=
                FUNDING_CONFIG.minProfitUsd,

            requiresSettlementSimulation:
                true,

            reason:
                "Funding cost estimate only; " +
                "repayment feasibility unverified"
        };
    }
}

export const fundingEngine =
    new FundingEngine();

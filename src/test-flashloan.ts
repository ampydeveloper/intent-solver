
import {
    parseUnits,
    formatUnits
} from "viem";

import { TOKENS }
    from "./tokens";

import { aaveFunding }
    from "./funding/aave";

import {
    createFlashLoanQuote
} from "./funding/calculator";

async function main() {

    console.log("==========================");
    console.log("AAVE V3 FLASH LOAN TEST");
    console.log("Network: Base");
    console.log("Mode: READ ONLY");
    console.log("==========================");

    const token = TOKENS.USDC;

    const reserve =
        await aaveFunding.getReserve(token);

    console.log(
        "Aave Pool:",
        reserve.pool
    );

    console.log(
        "aToken:",
        reserve.aToken
    );

    console.log(
        "Block:",
        reserve.blockNumber.toString()
    );

    console.log(
        "Reserve active:",
        reserve.active
    );

    console.log(
        "Reserve paused:",
        reserve.paused
    );

    console.log(
        "Flash loans enabled:",
        reserve.flashLoanEnabled
    );

    console.log(
        "Premium BPS:",
        reserve.premiumBps.toString()
    );

    console.log(
        "Observed liquidity:",
        formatUnits(
            reserve.availableLiquidity,
            token.decimals
        ),
        token.symbol
    );

    const sizes = [
        "100",
        "500",
        "1000",
        "5000",
        "10000"
    ];

    const rows = [];

    for (const size of sizes) {

        const amount = parseUnits(
            size,
            token.decimals
        );

        const quote =
            createFlashLoanQuote(
                reserve,
                amount
            );

        if (!quote) {

            rows.push({
                Loan: size,
                Status: "UNAVAILABLE"
            });

            continue;
        }

        rows.push({

            Loan: size,

            Premium: formatUnits(
                quote.premium,
                token.decimals
            ),

            Repayment: formatUnits(
                quote.repayment,
                token.decimals
            ),

            Status: "ESTIMATE AVAILABLE"
        });
    }

    console.table(rows);

    console.log(
        "No flash loans executed."
    );
}

main().catch(error => {

    console.error(
        "Aave test failed:",
        error.message
    );

    process.exitCode = 1;
});

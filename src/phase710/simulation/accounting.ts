export interface SimulationAccountingInput {
    input: bigint;
    output: bigint;

    gasUsed: bigint;
    effectiveGasPrice: bigint;

    l1FeeWei: bigint | null;

    ethPriceUsdc: bigint;

    riskBps: bigint;

    minimumProfit: bigint;
}

const WEI = 10n ** 18n;

function ceilDiv(a: bigint, b: bigint): bigint {
    return (a + b - 1n) / b;
}

export function accountSimulation(
    x: SimulationAccountingInput
) {
    if (
        x.input <= 0n ||
        x.output < 0n ||
        x.gasUsed <= 0n ||
        x.effectiveGasPrice < 0n ||
        x.ethPriceUsdc <= 0n ||
        x.minimumProfit < 0n ||
        x.riskBps < 0n ||
        x.riskBps > 10000n ||
        (x.l1FeeWei !== null && x.l1FeeWei < 0n)
    ) {
        throw new Error("Invalid accounting input");
    }

    const gross = x.output - x.input;

    const risk = ceilDiv(
        x.input * x.riskBps,
        10000n
    );

    if (x.l1FeeWei === null) {
        return {
            gross,
            risk,
            gasCost: null,
            net: null,
            profitable: false,
            reason: "Missing L1 fee"
        };
    }

    const gasWei =
        x.gasUsed * x.effectiveGasPrice +
        x.l1FeeWei;

    const gasCost = ceilDiv(
        gasWei * x.ethPriceUsdc,
        WEI
    );

    const net = gross - gasCost - risk;

    return {
        gross,
        risk,
        gasWei,
        gasCost,
        net,
        profitable:
            net > 0n &&
            net >= x.minimumProfit,
        reason: null
    };
}

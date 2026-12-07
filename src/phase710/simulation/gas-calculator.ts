export interface HistoricalGasInput {
    callGas: bigint;
    transactionOverheadGas: bigint;
    baseFeePerGas: bigint;
    priorityFeePerGas: bigint;
    l1FeeWei: bigint | null;
    operatorFeeWei: bigint | null;
    ethPriceUsdc: bigint;
}

function ceilDiv(a: bigint, b: bigint): bigint {
    return (a + b - 1n) / b;
}

export function calculateHistoricalGas(
    x: HistoricalGasInput
) {
    if (
        x.callGas <= 0n ||
        x.transactionOverheadGas < 0n ||
        x.baseFeePerGas < 0n ||
        x.priorityFeePerGas < 0n ||
        x.ethPriceUsdc <= 0n
    ) {
        throw new Error("Invalid gas input");
    }

    if (
        x.l1FeeWei !== null &&
        x.l1FeeWei < 0n
    ) {
        throw new Error("Invalid L1 fee");
    }

    if (
        x.operatorFeeWei !== null &&
        x.operatorFeeWei < 0n
    ) {
        throw new Error("Invalid operator fee");
    }

    const estimatedGasUsed =
        x.callGas + x.transactionOverheadGas;

    const estimatedGasPrice =
        x.baseFeePerGas + x.priorityFeePerGas;

    const l2FeeWei =
        estimatedGasUsed * estimatedGasPrice;

    const l2CostUsdc = ceilDiv(
        l2FeeWei * x.ethPriceUsdc,
        10n ** 18n
    );

    const complete =
        x.l1FeeWei !== null &&
        x.operatorFeeWei !== null;

    const totalFeeWei = complete
        ? l2FeeWei +
            x.l1FeeWei! +
            x.operatorFeeWei!
        : null;

    const totalCostUsdc =
        totalFeeWei === null
            ? null
            : ceilDiv(
                totalFeeWei * x.ethPriceUsdc,
                10n ** 18n
            );

    return {
        estimatedGasUsed,
        estimatedGasPrice,
        l2FeeWei,
        l2CostUsdc,
        l1FeeWei: x.l1FeeWei,
        operatorFeeWei: x.operatorFeeWei,
        totalFeeWei,
        totalCostUsdc,
        complete,
        estimated: true
    };
}

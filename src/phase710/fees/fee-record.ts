export const FEE_MODEL_VERSION =
    "v2-route-envelope-diagnostic";

function object(value: unknown): Record<string, unknown> {

    if (
        typeof value !== "object" ||
        value === null ||
        Array.isArray(value)
    ) {
        throw new Error("Invalid object");
    }

    return value as Record<string, unknown>;
}

function integer(
    value: unknown,
    name: string
): bigint {

    if (
        typeof value !== "string" ||
        !/^-?[0-9]{1,78}$/.test(value)
    ) {
        throw new Error("Invalid integer: " + name);
    }

    return BigInt(value);
}

function unsigned(
    value: unknown,
    name: string
): bigint {

    const result = integer(value, name);

    if (result < 0n) {
        throw new Error("Negative value: " + name);
    }

    return result;
}

function optionalUnsigned(
    value: unknown,
    name: string
): bigint | null {

    if (value === null || value === undefined) {
        return null;
    }

    return unsigned(value, name);
}

function positive(
    value: unknown,
    name: string
): bigint {

    const result = unsigned(value, name);

    if (result === 0n) {
        throw new Error("Zero value: " + name);
    }

    return result;
}

function bytes(
    value: unknown,
    name: string
): number {

    if (
        typeof value !== "number" ||
        !Number.isSafeInteger(value) ||
        value <= 0 ||
        value > 100000
    ) {
        throw new Error("Invalid byte count: " + name);
    }

    return value;
}

export function validateFeeRecord(value: unknown) {

    const record = object(value);
    const fees = object(record.fees);

    const simulationId = positive(
        record.simulationId,
        "simulationId"
    );

    const opportunityId = positive(
        record.opportunityId,
        "opportunityId"
    );

    const blockNumber = positive(
        record.blockNumber,
        "blockNumber"
    );

    if (
        typeof record.blockHash !== "string" ||
        !/^0x[a-fA-F0-9]{64}$/.test(record.blockHash)
    ) {
        throw new Error("Invalid block hash");
    }

    if (
        String(fees.blockNumber) !== blockNumber.toString() ||
        typeof fees.blockHash !== "string" ||
        fees.blockHash.toLowerCase() !==
            record.blockHash.toLowerCase()
    ) {
        throw new Error("Fee block mismatch");
    }

    if (
        record.diagnosticOnly !== true ||
        record.verifiedProfit !== false ||
        record.broadcastAllowed !== false ||
        record.finalDecision !== "NO_TRADE" ||
        fees.estimated !== true
    ) {
        throw new Error("Unsafe accounting classification");
    }

    const input = positive(record.input, "input");
    const output = positive(record.output, "output");

    const gross = integer(record.gross, "gross");

    const risk = unsigned(record.risk, "risk");

    if (input > 10000_000000n) {
        throw new Error("Capital limit exceeded");
    }

    if (gross !== output - input) {
        throw new Error("Gross accounting mismatch");
    }

    const l2Fee = optionalUnsigned(
        fees.l2FeeWei,
        "l2FeeWei"
    );

    const l1Fee = optionalUnsigned(
        fees.l1FeeWei,
        "l1FeeWei"
    );

    const operatorFee = optionalUnsigned(
        fees.operatorFeeWei,
        "operatorFeeWei"
    );

    const totalFee = optionalUnsigned(
        fees.totalFeeWei,
        "totalFeeWei"
    );

    const estimatedCost = optionalUnsigned(
        fees.totalCostUsdc,
        "totalCostUsdc"
    );

    const bufferedCost = optionalUnsigned(
        fees.bufferedCostUsdc,
        "bufferedCostUsdc"
    );

    const estimatedNet =
        record.estimatedNet === null ||
        record.estimatedNet === undefined
            ? null
            : integer(record.estimatedNet, "estimatedNet");

    if (typeof fees.complete !== "boolean") {
        throw new Error("Invalid completeness flag");
    }

    const complete = fees.complete;

    if (complete) {

        if (
            l2Fee === null ||
            l1Fee === null ||
            operatorFee === null ||
            totalFee === null ||
            estimatedCost === null ||
            bufferedCost === null ||
            estimatedNet === null
        ) {
            throw new Error("Missing complete fee component");
        }

        if (totalFee !== l2Fee + l1Fee + operatorFee) {
            throw new Error("Fee sum mismatch");
        }

        if (bufferedCost < estimatedCost) {
            throw new Error("Invalid fee buffer");
        }

        if (
            estimatedNet !== gross - risk - bufferedCost
        ) {
            throw new Error("Net accounting mismatch");
        }

    } else if (estimatedNet !== null) {

        throw new Error("Incomplete cost cannot have net");

    }

    const calldataBytes = bytes(
        record.calldataBytes,
        "calldataBytes"
    );

    const envelopeBytes = bytes(
        fees.envelopeBytes,
        "envelopeBytes"
    );

    if (envelopeBytes < calldataBytes) {
        throw new Error("Envelope smaller than calldata");
    }

    if (
        typeof record.modelDecision !== "string" ||
        record.modelDecision.length === 0 ||
        record.modelDecision.length > 100
    ) {
        throw new Error("Invalid model decision");
    }

    return {
        simulationId,
        opportunityId,
        blockNumber,
        blockHash: record.blockHash.toLowerCase(),
        input,
        output,
        gross,
        risk,
        l2Fee,
        l1Fee,
        operatorFee,
        totalFee,
        estimatedCost,
        bufferedCost,
        estimatedNet,
        complete,
        calldataBytes,
        envelopeBytes,
        modelDecision: record.modelDecision
    };
}

export function parseReplayOutput(output: string) {

    const clean = output.replace(
        /\x1b\[[0-9;]*m/g,
        ""
    );

    function read(name: string): bigint {

        const regex = new RegExp(
            "^\\s*" + name + ":\\s*(-?\\d+)\\s*$",
            "gm"
        );

        const matches = [...clean.matchAll(regex)];

        if (matches.length !== 1) {
            throw new Error(
                "Missing or duplicate replay field: " + name
            );
        }

        return BigInt(matches[0][1]);
    }

    const block = read("REPLAY_BLOCK");
    const input = read("REPLAY_INPUT");

    const expectedOutput =
        read("REPLAY_EXPECTED_OUTPUT");

    const actualOutput =
        read("REPLAY_ACTUAL_OUTPUT");

    const gross = read("REPLAY_GROSS");
    const callGas = read("REPLAY_CALL_GAS");

    if (
        block <= 0n ||
        input <= 0n ||
        expectedOutput <= 0n ||
        actualOutput <= 0n ||
        callGas <= 0n
    ) {
        throw new Error("Invalid replay values");
    }

    if (gross !== actualOutput - input) {
        throw new Error("Gross accounting mismatch");
    }

    return {
        block,
        input,
        expectedOutput,
        actualOutput,
        gross,
        callGas,

        quoteDifference:
            actualOutput - expectedOutput,

        quoteMatched:
            actualOutput === expectedOutput,

        gasCost: null,
        net: null,
        verifiedProfit: false
    };
}

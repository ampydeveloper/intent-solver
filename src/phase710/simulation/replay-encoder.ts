import {
    encodeAbiParameters,
    getAddress,
    type Address
} from "viem";

export interface ReplayHop {
    dex: number;
    tokenIn: string;
    tokenOut: string;
    fee: number;
    stable: boolean;
    minAmountOut: string;
}

export interface ReplayPlan {
    opportunityId: string;
    blockNumber: string;
    blockHash: string;
    input: string;
    expectedOutput: string;
    deadline: string;
    hops: ReplayHop[];
}

export function encodeReplayPlan(plan: ReplayPlan) {

    if (
        plan.hops.length < 2 ||
        plan.hops.length > 3
    ) {
        throw new Error("Invalid hop count");
    }

    const hops = plan.hops.map(hop => {

        if (hop.dex !== 0 && hop.dex !== 1) {
            throw new Error("Invalid DEX");
        }

        if (BigInt(hop.minAmountOut) <= 0n) {
            throw new Error("Invalid minimum output");
        }

        return {
            dex: hop.dex,
            tokenIn: getAddress(hop.tokenIn) as Address,
            tokenOut: getAddress(hop.tokenOut) as Address,
            fee: hop.fee,
            stable: hop.stable,
            minAmountOut: BigInt(hop.minAmountOut)
        };
    });

    return encodeAbiParameters(
        [
            {
                type: "tuple[]",
                components: [
                    { name: "dex", type: "uint8" },
                    { name: "tokenIn", type: "address" },
                    { name: "tokenOut", type: "address" },
                    { name: "fee", type: "uint24" },
                    { name: "stable", type: "bool" },
                    {
                        name: "minAmountOut",
                        type: "uint256"
                    }
                ]
            },
            { type: "uint256" },
            { type: "uint256" },
            { type: "uint256" }
        ],
        [
            hops,
            BigInt(plan.input),
            BigInt(plan.expectedOutput),
            BigInt(plan.deadline)
        ]
    );
}

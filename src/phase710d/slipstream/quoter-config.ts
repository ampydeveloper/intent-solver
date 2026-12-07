import "dotenv/config";

import {
    getAddress,
    zeroAddress,
    type Address
} from "viem";

import {
    SLIPSTREAM_CONFIG
} from "./config";

export interface QuoterDeployment {

    name: string;

    factory: Address;

    quoter: Address;

}

export function loadQuoterDeployments():
    QuoterDeployment[] {

    const keys = [

        "SLIPSTREAM_INITIAL_QUOTER",

        "SLIPSTREAM_SECOND_QUOTER",

        "SLIPSTREAM_THIRD_QUOTER"

    ];

    const deployments: QuoterDeployment[] = [];

    for (
        let i = 0;
        i < SLIPSTREAM_CONFIG.factories.length;
        i++
    ) {

        const factory =
            SLIPSTREAM_CONFIG.factories[i];

        const value = process.env[keys[i]];

        if (!value) {
            continue;
        }

        const quoter = getAddress(value);

        if (quoter === zeroAddress) {
            throw new Error("Zero Quoter address");
        }

        deployments.push({

            name: factory.name,

            factory: factory.address,

            quoter

        });
    }

    if (
        new Set(
            deployments.map(item => item.quoter)
        ).size !== deployments.length
    ) {
        throw new Error("Duplicate Quoter deployment");
    }

    return deployments;
}

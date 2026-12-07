import "dotenv/config";

import { publicClient } from "../blockchain/client";

import {
    assertHistoricalSimulation,
    SIMULATION_CONFIG
} from "./simulation/config";

import {
    loadCandidates
} from "./simulation/repository";

import {
    buildHistoricalExecution
} from "./simulation/execution-builder";

import {
    mkdir,
    writeFile
} from "node:fs/promises";

async function main() {
    assertHistoricalSimulation();

    const chainId = await publicClient.getChainId();

    if (chainId !== SIMULATION_CONFIG.chainId) {
        throw new Error("Wrong blockchain");
    }

    const candidates = await loadCandidates(
        SIMULATION_CONFIG.batchSize
    );

    const prepared = [];

    let rejected = 0;

    for (const candidate of candidates) {
        try {
            const plan =
                buildHistoricalExecution(candidate);

            const block = await publicClient.getBlock({
                blockNumber: plan.blockNumber
            });

            if (
                block.hash?.toLowerCase() !==
                plan.blockHash.toLowerCase()
            ) {
                throw new Error("Historical block mismatch");
            }

            prepared.push({
                ...plan,
                deadline: block.timestamp + 60n,
                status: "prepared",
                simulated: false,
                verifiedProfit: false
            });

            console.log({
                opportunityId: plan.opportunityId,
                block: plan.blockNumber.toString(),
                hops: plan.hops.length,
                gross: plan.eligibility.gross.toString(),
                profitCandidate:
                    plan.eligibility.profitCandidate,
                status: "prepared"
            });

        } catch (error) {
            rejected++;

            console.error({
                opportunityId: candidate.id,
                status: "rejected",
                reason: error instanceof Error
                    ? error.message
                    : String(error)
            });
        }
    }

    await mkdir(
        "data/phase710/simulations",
        { recursive: true }
    );

    const filename =
        "data/phase710/simulations/prepared-" +
        Date.now() +
        ".json";

    await writeFile(
        filename,
        JSON.stringify(
            prepared,
            (_, value) =>
                typeof value === "bigint"
                    ? value.toString()
                    : value,
            2
        ),
        { mode: 0o600 }
    );

    console.log({
        candidates: candidates.length,
        prepared: prepared.length,
        rejected,
        filename,
        verifiedProfit: 0
    });

    if (rejected > 0) {
        process.exitCode = 1;
    }
}

main().catch(error => {
    console.error(error.message);
    process.exitCode = 1;
});

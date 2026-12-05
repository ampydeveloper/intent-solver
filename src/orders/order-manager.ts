
import { publicClient }
    from "../blockchain/client";

import { fetchOpenOrders }
    from "./uniswapx";

import { decodeOrder }
    from "./decoder";

import {
    validateBasicOrder,
    validateOnChain
} from "./validator";

import { orderCache }
    from "./order-cache";

import type {
    NormalizedOrder
} from "./types";

export async function loadOrders():
    Promise<NormalizedOrder[]> {

    const rawOrders = await fetchOpenOrders();

    console.log(
        "API orders received:",
        rawOrders.length
    );

    const block = await publicClient.getBlock();

    if (block.number === null) {
        throw new Error(
            "No confirmed block available"
        );
    }

    const unique = new Map<
        string,
        NormalizedOrder
    >();

    for (const raw of rawOrders) {

        const decoded = decodeOrder(
            raw,
            block.number,
            block.timestamp
        );

        if (!decoded) {
            continue;
        }

        if (!validateBasicOrder(decoded)) {
            continue;
        }

        unique.set(
            decoded.id.toLowerCase(),
            decoded
        );
    }

    const candidates = Array.from(
        unique.values()
    );

    const valid: NormalizedOrder[] = [];

    // Limit RPC workload on the public endpoint.
    for (const order of candidates.slice(0, 10)) {

        const passed = await validateOnChain(
            order
        );

        if (!passed) {
            continue;
        }

        valid.push(order);
    }

    // Keep only orders validated in this scan.
    orderCache.clear();

    for (const order of valid) {
        orderCache.upsert(order);
    }

    console.log(
        "Supported orders:",
        candidates.length
    );

    console.log(
        "Preliminary valid orders:",
        valid.length
    );

    return valid;
}

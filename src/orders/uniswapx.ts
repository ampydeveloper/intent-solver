
import "dotenv/config";
import { z } from "zod";
import type { RawOrder } from "./types";

const API_URL =
    process.env.UNISWAPX_API_URL ||
    "https://api.uniswap.org/v2/orders";

const CHAIN_ID = 8453;

const hex = z.custom<`0x${string}`>(
    value =>
        typeof value === "string" &&
        /^0x(?:[0-9a-fA-F]{2})+$/.test(value)
);

const hash = z.custom<`0x${string}`>(
    value =>
        typeof value === "string" &&
        /^0x[0-9a-fA-F]{64}$/.test(value)
);

const OrderSchema = z.object({
    orderHash: hash,
    encodedOrder: hex,
    signature: hex,
    chainId: z.number(),
    orderStatus: z.string(),
    type: z.string()
});

const ResponseSchema = z.object({
    orders: z.array(z.unknown())
});

export async function fetchOpenOrders():
    Promise<RawOrder[]> {

    const url = new URL(API_URL);

    url.searchParams.set(
        "chainId",
        CHAIN_ID.toString()
    );

    url.searchParams.set(
        "orderStatus",
        "open"
    );

    url.searchParams.set(
        "orderType",
        "Dutch_V3"
    );

    url.searchParams.set(
        "limit",
        "50"
    );

    const response = await fetch(url, {
        method: "GET",
        headers: {
            Accept: "application/json"
        },
        signal: AbortSignal.timeout(10000)
    });

    if (response.status === 429) {
        throw new Error(
            "UniswapX API rate limit exceeded"
        );
    }

    if (!response.ok) {
        throw new Error(
            `UniswapX API error: ${response.status}`
        );
    }

    const json = await response.json();

    const data = ResponseSchema.parse(json);

    const orders: RawOrder[] = [];

    for (const item of data.orders) {

        const parsed = OrderSchema.safeParse(item);

        if (!parsed.success) {
            console.warn(
                "Skipping malformed API order"
            );
            continue;
        }

        const order = parsed.data;

        if (
            order.chainId === CHAIN_ID &&
            order.orderStatus === "open" &&
            order.type === "Dutch_V3"
        ) {
            orders.push(order);
        }
    }

    return orders;
}

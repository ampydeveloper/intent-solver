
import { fetchOpenOrders }
    from "./orders/uniswapx";

import { decodeOrder }
    from "./orders/decoder";

import { publicClient }
    from "./blockchain/client";

async function main() {

    console.log("============================");
    console.log("UNISWAPX CONNECTION TEST");
    console.log("============================");

    const chainId =
        await publicClient.getChainId();

    if (chainId !== 8453) {
        throw new Error(
            "RPC is not connected to Base"
        );
    }

    console.log("Network: Base");

    const orders = await fetchOpenOrders();

    console.log(
        "Orders received:",
        orders.length
    );

    if (orders.length === 0) {

        console.log(
            "No open Dutch V3 orders available."
        );

        return;
    }

    const block = await publicClient.getBlock();

    if (block.number === null) {
        throw new Error("Missing block number");
    }

    let decodedCount = 0;

    for (const raw of orders) {

        const order = decodeOrder(
            raw,
            block.number,
            block.timestamp
        );

        if (!order) {
            continue;
        }

        decodedCount++;

        console.log("\nOrder:", order.id);
        console.log("Swapper:", order.swapper);
        console.log("Token in:", order.tokenIn);
        console.log("Token out:", order.tokenOut);

        console.log(
            "Amount in:",
            order.amountIn.toString()
        );

        console.log(
            "Required output:",
            order.requiredOutput.toString()
        );

        console.log(
            "Deadline:",
            new Date(
                order.deadline * 1000
            ).toISOString()
        );
    }

    console.log(
        "\nDecoded eligible-format orders:",
        decodedCount
    );

    console.log("API connection successful.");

    console.log(
        "Mode: READ ONLY"
    );
}

main().catch(error => {

    console.error(
        "Test failed:",
        error.message
    );

    process.exitCode = 1;
});

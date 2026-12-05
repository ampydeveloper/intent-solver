
import { publicClient } from "./blockchain/client";
import { formatGwei } from "viem";

async function main() {

    console.log("Connecting to Base blockchain...");

    const chainId = await publicClient.getChainId();

    if (chainId !== 8453) {
        throw new Error("Incorrect blockchain");
    }

    const blockNumber =
        await publicClient.getBlockNumber();

    const gasPrice =
        await publicClient.getGasPrice();

    console.log("Connection successful!");
    console.log("Chain ID:", chainId);
    console.log("Block:", blockNumber.toString());
    console.log("Gas:", formatGwei(gasPrice), "Gwei");
}

main().catch(error => {
    console.error("Connection failed:", error.message);
    process.exitCode = 1;
});

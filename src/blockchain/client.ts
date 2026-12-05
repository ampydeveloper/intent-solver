
import "dotenv/config";
import { createPublicClient, http } from "viem";
import { base } from "viem/chains";

export const publicClient = createPublicClient({
    chain: base,
    transport: http(
        process.env.BASE_RPC_URL ||
        "https://mainnet.base.org",
        {
            timeout: 15000,
            retryCount: 2
        }
    )
});

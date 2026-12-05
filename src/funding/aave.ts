
import {
    parseAbi,
    zeroAddress,
    type Address
} from "viem";

import { publicClient }
    from "../blockchain/client";

import type { Token }
    from "../tokens";

import { FUNDING_CONFIG }
    from "./config";

import type {
    FlashLoanReserve
} from "./types";

const PROVIDER_ABI = parseAbi([
    "function getPool() view returns (address)"
]);

const POOL_ABI = parseAbi([

    "function FLASHLOAN_PREMIUM_TOTAL() view returns (uint128)",

    "function getConfiguration(address asset) view returns (uint256)",

    "function getReserveAToken(address asset) view returns (address)"
]);

const ERC20_ABI = parseAbi([
    "function balanceOf(address account) view returns (uint256)"
]);

export class AaveFunding {

    async getPool(
        blockNumber: bigint
    ): Promise<Address> {

        const pool =
            await publicClient.readContract({

                address:
                    FUNDING_CONFIG.provider,

                abi: PROVIDER_ABI,

                functionName: "getPool",

                blockNumber
            });

        if (pool === zeroAddress) {
            throw new Error(
                "Invalid Aave Pool address"
            );
        }

        return pool;
    }

    async getReserve(
        token: Token,
        requestedBlock?: bigint
    ): Promise<FlashLoanReserve> {

        const chainId =
            await publicClient.getChainId();

        if (
            chainId !== FUNDING_CONFIG.chainId
        ) {
            throw new Error(
                "Incorrect blockchain network"
            );
        }

        const blockNumber =
            requestedBlock ??
            await publicClient.getBlockNumber();

        const pool =
            await this.getPool(blockNumber);

        const [
            premiumBps,
            configuration,
            aToken
        ] = await Promise.all([

            publicClient.readContract({

                address: pool,
                abi: POOL_ABI,

                functionName:
                    "FLASHLOAN_PREMIUM_TOTAL",

                blockNumber
            }),

            publicClient.readContract({

                address: pool,
                abi: POOL_ABI,

                functionName:
                    "getConfiguration",

                args: [token.address],

                blockNumber
            }),

            publicClient.readContract({

                address: pool,
                abi: POOL_ABI,

                functionName:
                    "getReserveAToken",

                args: [token.address],

                blockNumber
            })
        ]);

        if (aToken === zeroAddress) {
            throw new Error(
                `Unsupported Aave reserve: ${token.symbol}`
            );
        }

        // Aave V3 reserve configuration flags.
        const active =
            ((configuration >> 56n) & 1n) === 1n;

        const paused =
            ((configuration >> 60n) & 1n) === 1n;

        const flashLoanEnabled =
            ((configuration >> 63n) & 1n) === 1n;

        const availableLiquidity =
            await publicClient.readContract({

                address: token.address,

                abi: ERC20_ABI,

                functionName: "balanceOf",

                args: [aToken],

                blockNumber
            });

        return {

            token,

            pool,

            aToken,

            availableLiquidity,

            premiumBps,

            flashLoanEnabled,

            active,

            paused,

            blockNumber
        };
    }
}

export const aaveFunding =
    new AaveFunding();

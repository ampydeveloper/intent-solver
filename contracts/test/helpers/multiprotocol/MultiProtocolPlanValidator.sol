// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {Math} from "@openzeppelin/contracts/utils/math/Math.sol";

import {MultiProtocolTypes} from "./MultiProtocolTypes.sol";
import {HistoricalPoolVerifier} from "./HistoricalPoolVerifier.sol";

library MultiProtocolPlanValidator {
    address internal constant USDC = 0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913;

    address internal constant WETH = 0x4200000000000000000000000000000000000006;

    address internal constant AERO = 0x940181a94A35A4569E4529A3CDfB74e38FD98631;

    uint256 internal constant MAXIMUM_CAPITAL = 10_000_000000;

    uint256 internal constant MAXIMUM_SLIPPAGE_BPS = 50;

    function supportedToken(address token) internal pure returns (bool) {
        return token == USDC || token == WETH || token == AERO;
    }

    function validate(MultiProtocolTypes.Plan memory plan) internal view {
        require(block.chainid == 8453 && plan.chainId == 8453, "Wrong chain");

        require(plan.blockNumber == block.number, "Historical block mismatch");

        require(plan.blockHash != bytes32(0), "Missing block hash");

        require(plan.baseToken == USDC, "Unsupported base token");

        require(plan.amountIn > 0 && plan.amountIn <= MAXIMUM_CAPITAL, "Invalid capital");

        require(
            plan.expectedAmountOut > 0 && plan.expectedAmountOut <= uint256(type(int256).max), "Invalid expected output"
        );

        require(plan.deadline >= block.timestamp, "Execution expired");

        require(plan.deadline - block.timestamp <= 300, "Excessive deadline");

        uint256 length = plan.hops.length;

        require(length >= 2 && length <= 3, "Invalid hop count");

        address currentToken = plan.baseToken;

        uint256 currentAmount = plan.amountIn;

        for (uint256 i; i < length; ++i) {
            MultiProtocolTypes.Hop memory hop = plan.hops[i];

            require(supportedToken(hop.tokenIn) && supportedToken(hop.tokenOut), "Unsupported token");

            require(hop.tokenIn == currentToken, "Disconnected route");

            require(hop.expectedAmountIn == currentAmount, "Disconnected quoted amounts");

            require(
                hop.expectedAmountIn > 0 && hop.expectedAmountOut > 0
                    && hop.expectedAmountIn <= uint256(type(int256).max)
                    && hop.expectedAmountOut <= uint256(type(int256).max),
                "Invalid hop amounts"
            );

            uint256 slippageAllowance = Math.mulDiv(hop.expectedAmountOut, MAXIMUM_SLIPPAGE_BPS, 10000);

            uint256 minimumAllowed = hop.expectedAmountOut - slippageAllowance;

            require(
                hop.minAmountOut >= minimumAllowed && hop.minAmountOut <= hop.expectedAmountOut,
                "Invalid slippage protection"
            );

            if (i < length - 1) {
                require(hop.tokenOut != plan.baseToken, "Premature cycle");
            }

            for (uint256 j; j < i; ++j) {
                require(hop.pool != plan.hops[j].pool, "Repeated pool");

                require(hop.tokenOut != plan.hops[j].tokenOut, "Repeated intermediate token");
            }

            HistoricalPoolVerifier.verify(hop);

            currentToken = hop.tokenOut;

            currentAmount = hop.expectedAmountOut;
        }

        require(currentToken == plan.baseToken, "Route not circular");

        require(currentAmount == plan.expectedAmountOut, "Final quote mismatch");
    }
}

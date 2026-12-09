// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

import {MultiProtocolTypes} from "./MultiProtocolTypes.sol";

import {SlipstreamExecutionAdapter} from "./SlipstreamExecutionAdapter.sol";

contract SlipstreamSimulationHarness is ReentrancyGuard {
    address public immutable controller;

    address internal constant USDC = 0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913;

    address internal constant WETH = 0x4200000000000000000000000000000000000006;

    address internal constant AERO = 0x940181a94A35A4569E4529A3CDfB74e38FD98631;

    constructor() {
        require(block.chainid == 8453, "Wrong chain");

        controller = msg.sender;
    }

    function supportedToken(address token) public pure returns (bool) {
        return token == USDC || token == WETH || token == AERO;
    }

    function simulateSwap(MultiProtocolTypes.Hop calldata hop, uint256 amountIn, uint256 deadline)
        external
        nonReentrant
        returns (uint256 amountOut)
    {
        require(msg.sender == controller, "Unauthorized");

        require(supportedToken(hop.tokenIn) && supportedToken(hop.tokenOut), "Unsupported token");

        return SlipstreamExecutionAdapter.execute(hop, amountIn, deadline);
    }
}

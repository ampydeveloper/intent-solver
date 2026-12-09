// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";

import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";

import {IUniswapRouter} from "../../src/interfaces/IUniswapRouter.sol";

import {IAerodromeRouter} from "../../src/interfaces/IAerodromeRouter.sol";

import {ISlipstreamRouter} from "../helpers/multiprotocol/ISlipstreamRouter.sol";

contract AdversarialMultiProtocolRouter is IUniswapRouter, IAerodromeRouter, ISlipstreamRouter {
    using SafeERC20 for IERC20;

    enum Mode {
        NORMAL,
        HALF_INPUT,
        ZERO_INPUT,
        ONE_UNIT_SHORT,
        EXCESS_INPUT,
        NO_OUTPUT,
        OVERREPORT_OUTPUT,
        UNDERREPORT_OUTPUT,
        BELOW_MINIMUM,
        MALFORMED_RESPONSE,
        WRONG_REPORTED_INPUT,
        FORCED_REVERT
    }

    address public immutable override factory;

    address public constant override WETH9 = 0x4200000000000000000000000000000000000006;

    Mode public immutable mode;

    uint256 public immutable configuredOutput;

    constructor(address factory_, Mode mode_, uint256 output_) {
        factory = factory_;
        mode = mode_;
        configuredOutput = output_;
    }

    function performSwap(address tokenIn, address tokenOut, address recipient, uint256 amountIn, uint256 minimumOutput)
        internal
        returns (uint256 reportedOutput)
    {
        uint256 consumed = amountIn;

        if (mode == Mode.HALF_INPUT) {
            consumed = amountIn / 2;
        } else if (mode == Mode.ZERO_INPUT) {
            consumed = 0;
        } else if (mode == Mode.ONE_UNIT_SHORT) {
            consumed = amountIn - 1;
        } else if (mode == Mode.EXCESS_INPUT) {
            consumed = amountIn + 1;
        }

        if (consumed > 0) {
            IERC20(tokenIn).safeTransferFrom(msg.sender, address(this), consumed);
        }

        uint256 actualOutput = configuredOutput;

        if (mode == Mode.NO_OUTPUT) {
            actualOutput = 0;
        } else if (mode == Mode.BELOW_MINIMUM) {
            actualOutput = minimumOutput - 1;
        }

        if (actualOutput > 0) {
            IERC20(tokenOut).safeTransfer(recipient, actualOutput);
        }

        reportedOutput = actualOutput;

        if (mode == Mode.NO_OUTPUT) {
            reportedOutput = configuredOutput;
        } else if (mode == Mode.OVERREPORT_OUTPUT) {
            reportedOutput = actualOutput + 1;
        } else if (mode == Mode.UNDERREPORT_OUTPUT) {
            reportedOutput = actualOutput - 1;
        }

        if (mode == Mode.FORCED_REVERT) {
            revert("Forced router failure");
        }
    }

    // Uniswap V3 interface
    function exactInputSingle(IUniswapRouter.ExactInputSingleParams calldata p)
        external
        payable
        override
        returns (uint256)
    {
        return performSwap(p.tokenIn, p.tokenOut, p.recipient, p.amountIn, p.amountOutMinimum);
    }

    // Aerodrome Slipstream interface
    function exactInputSingle(ISlipstreamRouter.SlipstreamExactInputSingleParams calldata p)
        external
        payable
        override
        returns (uint256)
    {
        return performSwap(p.tokenIn, p.tokenOut, p.recipient, p.amountIn, p.amountOutMinimum);
    }

    // Standard Aerodrome interface
    function swapExactTokensForTokens(
        uint256 amountIn,
        uint256 amountOutMin,
        IAerodromeRouter.Route[] calldata routes,
        address to,
        uint256
    ) external override returns (uint256[] memory amounts) {
        require(routes.length == 1, "Invalid mock route");

        uint256 reportedOutput = performSwap(routes[0].from, routes[0].to, to, amountIn, amountOutMin);

        if (mode == Mode.MALFORMED_RESPONSE) {
            amounts = new uint256[](1);
            amounts[0] = amountIn;
            return amounts;
        }

        amounts = new uint256[](2);

        amounts[0] = mode == Mode.WRONG_REPORTED_INPUT ? amountIn + 1 : amountIn;

        amounts[1] = reportedOutput;
    }
}

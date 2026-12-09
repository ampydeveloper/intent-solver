// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";

import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";

import {IUniswapRouter} from "../../src/interfaces/IUniswapRouter.sol";

import {IAerodromeRouter} from "../../src/interfaces/IAerodromeRouter.sol";

import {ISlipstreamRouter} from "../helpers/multiprotocol/ISlipstreamRouter.sol";

contract ParameterizedAdversarialRouter is IUniswapRouter, IAerodromeRouter, ISlipstreamRouter {
    using SafeERC20 for IERC20;

    enum Mode {
        NORMAL,
        PARTIAL_INPUT,
        EXCESS_INPUT,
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

    uint256 public immutable discrepancy;

    constructor(address factory_, Mode mode_, uint256 output_, uint256 discrepancy_) {
        factory = factory_;
        mode = mode_;
        configuredOutput = output_;
        discrepancy = discrepancy_;
    }

    function performSwap(address tokenIn, address tokenOut, address recipient, uint256 amountIn, uint256 minimumOutput)
        internal
        returns (uint256 reportedOutput)
    {
        require(amountIn > 0, "Invalid mock input");

        uint256 consumed = amountIn;

        if (mode == Mode.PARTIAL_INPUT) {
            require(discrepancy > 0 && discrepancy <= amountIn, "Invalid input discrepancy");

            consumed = amountIn - discrepancy;
        }

        if (mode == Mode.EXCESS_INPUT) {
            require(discrepancy > 0, "Invalid excess");

            consumed = amountIn + discrepancy;
        }

        if (consumed > 0) {
            IERC20(tokenIn).safeTransferFrom(msg.sender, address(this), consumed);
        }

        uint256 actualOutput = configuredOutput;

        if (mode == Mode.BELOW_MINIMUM) {
            require(discrepancy > 0 && discrepancy <= minimumOutput, "Invalid minimum discrepancy");

            actualOutput = minimumOutput - discrepancy;
        }

        if (actualOutput > 0) {
            IERC20(tokenOut).safeTransfer(recipient, actualOutput);
        }

        reportedOutput = actualOutput;

        if (mode == Mode.OVERREPORT_OUTPUT) {
            require(discrepancy > 0, "Invalid output discrepancy");

            reportedOutput = actualOutput + discrepancy;
        }

        if (mode == Mode.UNDERREPORT_OUTPUT) {
            require(discrepancy > 0 && discrepancy <= actualOutput, "Invalid output discrepancy");

            reportedOutput = actualOutput - discrepancy;
        }

        if (mode == Mode.FORCED_REVERT) {
            revert("Forced router failure");
        }
    }

    function exactInputSingle(IUniswapRouter.ExactInputSingleParams calldata p)
        external
        payable
        override
        returns (uint256)
    {
        return performSwap(p.tokenIn, p.tokenOut, p.recipient, p.amountIn, p.amountOutMinimum);
    }

    function exactInputSingle(ISlipstreamRouter.SlipstreamExactInputSingleParams calldata p)
        external
        payable
        override
        returns (uint256)
    {
        return performSwap(p.tokenIn, p.tokenOut, p.recipient, p.amountIn, p.amountOutMinimum);
    }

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
            require(discrepancy <= 32 && discrepancy != 2, "Invalid malformed length");

            return new uint256[](discrepancy);
        }

        amounts = new uint256[](2);

        amounts[0] = amountIn;

        if (mode == Mode.WRONG_REPORTED_INPUT) {
            require(discrepancy > 0, "Invalid input discrepancy");

            amounts[0] = amountIn + discrepancy;
        }

        amounts[1] = reportedOutput;
    }
}

// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";

import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

import {SwapExecutor} from "../../../src/SwapExecutor.sol";

import {ExecutionTypes} from "../../../src/ExecutionTypes.sol";

import {MultiProtocolTypes} from "./MultiProtocolTypes.sol";

import {MultiProtocolPlanValidator} from "./MultiProtocolPlanValidator.sol";

import {SlipstreamExecutionAdapter} from "./SlipstreamExecutionAdapter.sol";

import {SlipstreamRouterRegistry} from "./SlipstreamRouterRegistry.sol";

contract AtomicMultiProtocolHarness is SwapExecutor, ReentrancyGuard {
    address internal constant USDC = 0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913;

    address internal constant WETH = 0x4200000000000000000000000000000000000006;

    address internal constant AERO = 0x940181a94A35A4569E4529A3CDfB74e38FD98631;

    address internal constant UNI_ROUTER = 0x2626664c2603336E57B271c5C0b26F421741e481;

    address internal constant AERO_ROUTER = 0xcF77a3Ba9A5CA399B7c97c74d54e5b1Beb874E43;

    address internal constant AERO_FACTORY = 0x420DD381b31aEf6683db6B902084cB0FFECe40Da;

    address public immutable controller;

    struct BalanceSnapshot {
        uint256 usdc;
        uint256 weth;
        uint256 aero;
        uint256 nativeBalance;
    }

    event AtomicCycleSimulated(
        uint256 indexed historicalBlock, uint256 amountIn, uint256 amountOut, int256 grossProfit, bool quoteMatched
    );

    constructor() SwapExecutor(UNI_ROUTER, AERO_ROUTER, AERO_FACTORY) {
        require(block.chainid == 8453, "Wrong chain");

        controller = msg.sender;

        allowedTokens[USDC] = true;
        allowedTokens[WETH] = true;
        allowedTokens[AERO] = true;
    }

    modifier onlyController() {
        require(msg.sender == controller, "Unauthorized");

        _;
    }

    function snapshotBalances() internal view returns (BalanceSnapshot memory balances) {
        balances.usdc = IERC20(USDC).balanceOf(address(this));

        balances.weth = IERC20(WETH).balanceOf(address(this));

        balances.aero = IERC20(AERO).balanceOf(address(this));

        balances.nativeBalance = address(this).balance;
    }

    function verifyFinalBalances(BalanceSnapshot memory beforeBalances, uint256 amountIn, uint256 amountOut)
        internal
        view
    {
        BalanceSnapshot memory afterBalances = snapshotBalances();

        require(afterBalances.usdc == beforeBalances.usdc - amountIn + amountOut, "Base balance mismatch");

        require(afterBalances.weth == beforeBalances.weth, "WETH balance mismatch");

        require(afterBalances.aero == beforeBalances.aero, "AERO balance mismatch");

        require(afterBalances.nativeBalance == beforeBalances.nativeBalance, "Native balance mismatch");
    }

    function routerForHop(MultiProtocolTypes.Hop memory hop) internal view returns (address) {
        if (hop.protocol == MultiProtocolTypes.Protocol.UNISWAP_V3) {
            return UNISWAP_ROUTER;
        }

        if (hop.protocol == MultiProtocolTypes.Protocol.AERODROME) {
            return AERODROME_ROUTER;
        }

        if (hop.protocol == MultiProtocolTypes.Protocol.SLIPSTREAM) {
            return SlipstreamRouterRegistry.routerFor(hop.factory);
        }

        revert("Unsupported protocol");
    }

    function executeHop(MultiProtocolTypes.Hop memory hop, uint256 amountIn, uint256 deadline)
        internal
        returns (uint256 amountOut)
    {
        require(amountIn == hop.expectedAmountIn, "Quoted input mismatch");

        address router = routerForHop(hop);

        IERC20 inputToken = IERC20(hop.tokenIn);

        require(inputToken.allowance(address(this), router) == 0, "Unexpected existing allowance");

        if (hop.protocol == MultiProtocolTypes.Protocol.SLIPSTREAM) {
            amountOut = SlipstreamExecutionAdapter.execute(hop, amountIn, deadline);
        } else {
            ExecutionTypes.Dex dex;

            if (hop.protocol == MultiProtocolTypes.Protocol.UNISWAP_V3) {
                dex = ExecutionTypes.Dex.UNISWAP_V3;
            } else if (hop.protocol == MultiProtocolTypes.Protocol.AERODROME) {
                dex = ExecutionTypes.Dex.AERODROME;
            } else {
                revert("Unsupported protocol");
            }

            ExecutionTypes.SwapHop memory swapHop = ExecutionTypes.SwapHop({
                dex: dex,
                tokenIn: hop.tokenIn,
                tokenOut: hop.tokenOut,
                fee: hop.fee,
                stable: hop.stable,
                minAmountOut: hop.minAmountOut
            });

            amountOut = _executeSwap(swapHop, amountIn, deadline);
        }

        require(inputToken.allowance(address(this), router) == 0, "Allowance cleanup failed");

        require(amountOut > 0 && amountOut <= uint256(type(int256).max), "Invalid actual output");
    }

    function simulateCycle(MultiProtocolTypes.Plan calldata plan)
        external
        onlyController
        nonReentrant
        returns (MultiProtocolTypes.ReplayResult memory result)
    {
        uint256 gasBefore = gasleft();

        MultiProtocolPlanValidator.validate(plan);

        BalanceSnapshot memory beforeBalances = snapshotBalances();

        require(beforeBalances.usdc >= plan.amountIn, "Insufficient capital");

        result.amountIn = plan.amountIn;

        result.quoteMatched = true;

        result.hops = new MultiProtocolTypes.HopResult[](plan.hops.length);

        uint256 currentAmount = plan.amountIn;

        for (uint256 i; i < plan.hops.length; ++i) {
            MultiProtocolTypes.Hop memory hop = plan.hops[i];

            uint256 actualInput = currentAmount;

            uint256 actualOutput = executeHop(hop, actualInput, plan.deadline);

            if (actualOutput != hop.expectedAmountOut) {
                result.quoteMatched = false;
            }

            result.hops[i] = MultiProtocolTypes.HopResult({
                pool: hop.pool, actualAmountIn: actualInput, actualAmountOut: actualOutput, fullInputConsumed: true
            });

            currentAmount = actualOutput;
        }

        result.amountOut = currentAmount;

        result.grossProfit = int256(currentAmount) - int256(plan.amountIn);

        result.fullInputConsumed = true;

        verifyFinalBalances(beforeBalances, plan.amountIn, currentAmount);

        emit AtomicCycleSimulated(
            plan.blockNumber, result.amountIn, result.amountOut, result.grossProfit, result.quoteMatched
        );

        result.measuredGas = gasBefore - gasleft();
    }
}

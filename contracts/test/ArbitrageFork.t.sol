// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {Test} from "forge-std/Test.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";

import {BaseAddresses} from "../src/BaseAddresses.sol";
import {ExecutionTypes} from "../src/ExecutionTypes.sol";

import {ArbitrageSimulationHarness} from "./helpers/ArbitrageSimulationHarness.sol";

import {IUniswapQuoterV2, IAerodromeQuoteRouter} from "../src/interfaces/IForkProtocols.sol";

contract ArbitrageForkTest is Test {
    ArbitrageSimulationHarness internal executor;

    uint256 internal constant AMOUNT = 100e6;

    address internal constant USDC = BaseAddresses.USDC;

    address internal constant WETH = BaseAddresses.WETH;

    function setUp() public {
        vm.createSelectFork(vm.envString("BASE_RPC_URL"), vm.envUint("BASE_FORK_BLOCK"));

        assertEq(block.chainid, 8453);

        executor = new ArbitrageSimulationHarness(
            BaseAddresses.UNISWAP_ROUTER, BaseAddresses.AERODROME_ROUTER, BaseAddresses.AERODROME_FACTORY
        );

        executor.allowToken(USDC);
        executor.allowToken(WETH);

        deal(USDC, address(executor), AMOUNT);
    }

    function quoteUni(address tokenIn, address tokenOut, uint256 amount)
        internal
        returns (uint256 best, uint24 bestFee)
    {
        uint24[4] memory fees = [uint24(100), uint24(500), uint24(3000), uint24(10000)];

        for (uint256 i; i < fees.length; ++i) {
            try IUniswapQuoterV2(BaseAddresses.UNISWAP_QUOTER)
                .quoteExactInputSingle(
                    IUniswapQuoterV2.QuoteExactInputSingleParams({
                        tokenIn: tokenIn, tokenOut: tokenOut, amountIn: amount, fee: fees[i], sqrtPriceLimitX96: 0
                    })
                ) returns (
                uint256 output, uint160, uint32, uint256
            ) {
                if (output > best) {
                    best = output;
                    bestFee = fees[i];
                }
            } catch {}
        }

        require(best > 0, "No Uniswap quote");
    }

    function quoteAero(address tokenIn, address tokenOut, uint256 amount) internal view returns (uint256 output) {
        IAerodromeQuoteRouter.Route[] memory routes = new IAerodromeQuoteRouter.Route[](1);

        routes[0] = IAerodromeQuoteRouter.Route({
            from: tokenIn, to: tokenOut, stable: false, factory: BaseAddresses.AERODROME_FACTORY
        });

        uint256[] memory amounts = IAerodromeQuoteRouter(BaseAddresses.AERODROME_ROUTER).getAmountsOut(amount, routes);

        require(amounts.length == 2, "Invalid quote");

        output = amounts[1];

        require(output > 0, "No Aerodrome quote");
    }

    function minimumOutput(uint256 quote) internal pure returns (uint256) {
        return quote * 9950 / 10000;
    }

    function buildCycle(bool uniFirst) internal returns (ExecutionTypes.SwapHop[] memory hops, uint256 expectedOutput) {
        hops = new ExecutionTypes.SwapHop[](2);

        uint256 firstOutput;
        uint24 fee;

        if (uniFirst) {
            (firstOutput, fee) = quoteUni(USDC, WETH, AMOUNT);

            expectedOutput = quoteAero(WETH, USDC, firstOutput);

            hops[0] = ExecutionTypes.SwapHop({
                dex: ExecutionTypes.Dex.UNISWAP_V3,
                tokenIn: USDC,
                tokenOut: WETH,
                fee: fee,
                stable: false,
                minAmountOut: minimumOutput(firstOutput)
            });

            hops[1] = ExecutionTypes.SwapHop({
                dex: ExecutionTypes.Dex.AERODROME,
                tokenIn: WETH,
                tokenOut: USDC,
                fee: 0,
                stable: false,
                minAmountOut: minimumOutput(expectedOutput)
            });
        } else {
            firstOutput = quoteAero(USDC, WETH, AMOUNT);

            (expectedOutput, fee) = quoteUni(WETH, USDC, firstOutput);

            hops[0] = ExecutionTypes.SwapHop({
                dex: ExecutionTypes.Dex.AERODROME,
                tokenIn: USDC,
                tokenOut: WETH,
                fee: 0,
                stable: false,
                minAmountOut: minimumOutput(firstOutput)
            });

            hops[1] = ExecutionTypes.SwapHop({
                dex: ExecutionTypes.Dex.UNISWAP_V3,
                tokenIn: WETH,
                tokenOut: USDC,
                fee: fee,
                stable: false,
                minAmountOut: minimumOutput(expectedOutput)
            });
        }
    }

    function runCycle(bool uniFirst) internal {
        (ExecutionTypes.SwapHop[] memory hops, uint256 expectedOutput) = buildCycle(uniFirst);

        uint256 beforeBalance = IERC20(USDC).balanceOf(address(executor));

        uint256 wethBefore = IERC20(WETH).balanceOf(address(executor));

        uint256 gasBefore = gasleft();

        (uint256 output, int256 gross) = executor.simulateCycle(hops, AMOUNT, block.timestamp + 60);

        uint256 gasUsed = gasBefore - gasleft();

        uint256 afterBalance = IERC20(USDC).balanceOf(address(executor));

        assertEq(afterBalance, beforeBalance - AMOUNT + output);

        assertEq(gross, int256(output) - int256(AMOUNT));

        assertEq(IERC20(WETH).balanceOf(address(executor)), wethBefore);

        assertGt(output, 0);

        emit log_named_uint("Input USDC units", AMOUNT);

        emit log_named_uint("Quoted output units", expectedOutput);

        emit log_named_uint("Actual output units", output);

        emit log_named_int("Gross USDC units", gross);

        emit log_named_uint("Measured call gas", gasUsed);
    }

    function testUniswapToAerodrome() public {
        runCycle(true);
    }

    function testAerodromeToUniswap() public {
        runCycle(false);
    }

    function testSlippageRollback() public {
        (ExecutionTypes.SwapHop[] memory hops,) = buildCycle(true);

        hops[1].minAmountOut = type(uint256).max;

        uint256 beforeBalance = IERC20(USDC).balanceOf(address(executor));

        uint256 wethBefore = IERC20(WETH).balanceOf(address(executor));

        vm.expectRevert();

        executor.simulateCycle(hops, AMOUNT, block.timestamp + 60);

        assertEq(IERC20(USDC).balanceOf(address(executor)), beforeBalance);

        assertEq(IERC20(WETH).balanceOf(address(executor)), wethBefore);
    }

    function testUnauthorizedCaller() public {
        (ExecutionTypes.SwapHop[] memory hops,) = buildCycle(true);

        vm.prank(address(0xBEEF));

        vm.expectRevert(bytes("Unauthorized"));

        executor.simulateCycle(hops, AMOUNT, block.timestamp + 60);
    }

    function testExpiredCycle() public {
        (ExecutionTypes.SwapHop[] memory hops,) = buildCycle(true);

        vm.expectRevert(bytes("Expired"));

        executor.simulateCycle(hops, AMOUNT, block.timestamp - 1);
    }

    function testNonCircularRoute() public {
        (ExecutionTypes.SwapHop[] memory hops,) = buildCycle(true);

        hops[1].tokenOut = WETH;

        vm.expectRevert(bytes("Not circular"));

        executor.simulateCycle(hops, AMOUNT, block.timestamp + 60);
    }

    function testInsufficientCapital() public {
        (ExecutionTypes.SwapHop[] memory hops,) = buildCycle(true);

        vm.expectRevert(bytes("Insufficient capital"));

        executor.simulateCycle(hops, AMOUNT + 1, block.timestamp + 60);
    }
}

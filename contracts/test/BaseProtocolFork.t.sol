// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {Test} from "forge-std/Test.sol";

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";

import {AtomicIntentExecutor} from "../src/AtomicIntentExecutor.sol";

import {ExecutionTypes} from "../src/ExecutionTypes.sol";

import {BaseAddresses} from "../src/BaseAddresses.sol";

import {
    IUniswapQuoterV2,
    IUniswapV3Factory,
    IAerodromeQuoteRouter,
    IReactorMetadata,
    IERC20MetadataFork
} from "../src/interfaces/IForkProtocols.sol";

contract BaseProtocolForkTest is Test {
    AtomicIntentExecutor internal executor;

    uint256 internal constant AMOUNT_IN = 100e6;

    uint256 internal constant BPS = 10000;

    uint256 internal constant SLIPPAGE_BPS = 50;

    function setUp() public {
        string memory rpc = vm.envString("BASE_RPC_URL");

        uint256 forkBlock = vm.envUint("BASE_FORK_BLOCK");

        vm.createSelectFork(rpc, forkBlock);

        assertEq(block.chainid, BaseAddresses.CHAIN_ID);

        assertGt(BaseAddresses.UNISWAPX_REACTOR.code.length, 0);

        executor = new AtomicIntentExecutor(
            BaseAddresses.UNISWAPX_REACTOR,
            BaseAddresses.UNISWAP_ROUTER,
            BaseAddresses.AERODROME_ROUTER,
            BaseAddresses.AERODROME_FACTORY
        );

        executor.setAllowedToken(BaseAddresses.USDC, true);

        executor.setAllowedToken(BaseAddresses.WETH, true);

        executor.setAllowedToken(BaseAddresses.AERO, true);

        // Fork-only balance allocation.
        deal(BaseAddresses.USDC, address(this), 10000e6);

        IERC20(BaseAddresses.USDC).approve(address(executor), type(uint256).max);
    }

    function testProtocolContracts() public view {
        assertGt(BaseAddresses.UNISWAP_ROUTER.code.length, 0);

        assertGt(BaseAddresses.UNISWAP_QUOTER.code.length, 0);

        assertGt(BaseAddresses.AERODROME_ROUTER.code.length, 0);

        assertGt(BaseAddresses.AERODROME_FACTORY.code.length, 0);

        assertGt(BaseAddresses.PERMIT2.code.length, 0);
    }

    function testReactorPermit2Binding() public view {
        address permit2 = IReactorMetadata(BaseAddresses.UNISWAPX_REACTOR).permit2();

        assertEq(permit2, BaseAddresses.PERMIT2);
    }

    function testTokenDecimals() public view {
        assertEq(IERC20MetadataFork(BaseAddresses.USDC).decimals(), 6);

        assertEq(IERC20MetadataFork(BaseAddresses.WETH).decimals(), 18);
    }

    function testExecutorConfiguration() public view {
        assertEq(executor.owner(), address(this));

        assertEq(executor.REACTOR(), BaseAddresses.UNISWAPX_REACTOR);

        assertTrue(executor.allowedTokens(BaseAddresses.USDC));

        assertTrue(executor.allowedTokens(BaseAddresses.WETH));
    }

    function bestUniswapQuote(uint256 amount) internal returns (uint256 bestOutput, uint24 bestFee) {
        uint24[4] memory fees = [uint24(100), uint24(500), uint24(3000), uint24(10000)];

        for (uint256 i = 0; i < fees.length; ++i) {
            address pool = IUniswapV3Factory(BaseAddresses.UNISWAP_FACTORY)
                .getPool(BaseAddresses.USDC, BaseAddresses.WETH, fees[i]);

            if (pool == address(0)) {
                continue;
            }

            try IUniswapQuoterV2(BaseAddresses.UNISWAP_QUOTER)
                .quoteExactInputSingle(
                    IUniswapQuoterV2.QuoteExactInputSingleParams({
                        tokenIn: BaseAddresses.USDC,
                        tokenOut: BaseAddresses.WETH,
                        amountIn: amount,
                        fee: fees[i],
                        sqrtPriceLimitX96: 0
                    })
                ) returns (
                uint256 amountOut, uint160, uint32, uint256
            ) {
                if (amountOut > bestOutput) {
                    bestOutput = amountOut;

                    bestFee = fees[i];
                }
            } catch {
                continue;
            }
        }

        require(bestOutput > 0, "No usable Uniswap quote");
    }

    function aerodromeQuote(uint256 amount) internal view returns (uint256 output) {
        IAerodromeQuoteRouter.Route[] memory routes = new IAerodromeQuoteRouter.Route[](1);

        routes[0] = IAerodromeQuoteRouter.Route({
            from: BaseAddresses.USDC, to: BaseAddresses.WETH, stable: false, factory: BaseAddresses.AERODROME_FACTORY
        });

        uint256[] memory amounts = IAerodromeQuoteRouter(BaseAddresses.AERODROME_ROUTER).getAmountsOut(amount, routes);

        require(amounts.length == 2, "Invalid Aerodrome quote");

        output = amounts[1];

        require(output > 0, "No Aerodrome liquidity");
    }

    function minimumOutput(uint256 quote) internal pure returns (uint256) {
        return quote * (BPS - SLIPPAGE_BPS) / BPS;
    }

    function makePlan(ExecutionTypes.Dex dex, uint24 fee, uint256 amount, uint256 minOut)
        internal
        view
        returns (ExecutionTypes.ExecutionPlan memory plan)
    {
        plan.tokenIn = BaseAddresses.USDC;

        plan.tokenOut = BaseAddresses.WETH;

        plan.amountIn = amount;

        plan.minAmountOut = minOut;

        plan.deadline = block.timestamp + 60;

        plan.routes = new ExecutionTypes.Route[](1);

        plan.routes[0].amountIn = amount;

        plan.routes[0].hops = new ExecutionTypes.SwapHop[](1);

        plan.routes[0].hops[0] = ExecutionTypes.SwapHop({
            dex: dex,
            tokenIn: BaseAddresses.USDC,
            tokenOut: BaseAddresses.WETH,
            fee: fee,
            stable: false,
            minAmountOut: minOut
        });
    }

    function testRealUniswapSwap() public {
        (uint256 quote, uint24 fee) = bestUniswapQuote(AMOUNT_IN);

        ExecutionTypes.ExecutionPlan memory plan =
            makePlan(ExecutionTypes.Dex.UNISWAP_V3, fee, AMOUNT_IN, minimumOutput(quote));

        uint256 inputBefore = IERC20(BaseAddresses.USDC).balanceOf(address(this));

        uint256 outputBefore = IERC20(BaseAddresses.WETH).balanceOf(address(this));

        uint256 gasBefore = gasleft();

        uint256 received = executor.executeRoute(plan);

        uint256 executionGas = gasBefore - gasleft();

        assertGe(received, plan.minAmountOut);

        assertEq(IERC20(BaseAddresses.USDC).balanceOf(address(this)), inputBefore - AMOUNT_IN);

        assertEq(IERC20(BaseAddresses.WETH).balanceOf(address(this)), outputBefore + received);

        assertEq(IERC20(BaseAddresses.USDC).allowance(address(executor), BaseAddresses.UNISWAP_ROUTER), 0);

        emit log_named_uint("Uniswap quoted output", quote);

        emit log_named_uint("Uniswap received output", received);

        emit log_named_uint("Uniswap execution gas", executionGas);
    }

    function testRealAerodromeSwap() public {
        uint256 quote = aerodromeQuote(AMOUNT_IN);

        ExecutionTypes.ExecutionPlan memory plan =
            makePlan(ExecutionTypes.Dex.AERODROME, 0, AMOUNT_IN, minimumOutput(quote));

        uint256 outputBefore = IERC20(BaseAddresses.WETH).balanceOf(address(this));

        uint256 gasBefore = gasleft();

        uint256 received = executor.executeRoute(plan);

        uint256 executionGas = gasBefore - gasleft();

        assertGe(received, plan.minAmountOut);

        assertEq(IERC20(BaseAddresses.WETH).balanceOf(address(this)), outputBefore + received);

        assertEq(IERC20(BaseAddresses.USDC).allowance(address(executor), BaseAddresses.AERODROME_ROUTER), 0);

        emit log_named_uint("Aerodrome quoted output", quote);

        emit log_named_uint("Aerodrome received output", received);

        emit log_named_uint("Aerodrome execution gas", executionGas);
    }

    function testRealSplitRoute() public {
        uint256 amountA = AMOUNT_IN / 2;

        uint256 amountB = AMOUNT_IN - amountA;

        (uint256 quoteA, uint24 fee) = bestUniswapQuote(amountA);

        uint256 quoteB = aerodromeQuote(amountB);

        ExecutionTypes.ExecutionPlan memory plan =
            makePlan(ExecutionTypes.Dex.UNISWAP_V3, fee, AMOUNT_IN, minimumOutput(quoteA) + minimumOutput(quoteB));

        plan.routes = new ExecutionTypes.Route[](2);

        plan.routes[0].amountIn = amountA;

        plan.routes[0].hops = new ExecutionTypes.SwapHop[](1);

        plan.routes[0].hops[0] = ExecutionTypes.SwapHop({
            dex: ExecutionTypes.Dex.UNISWAP_V3,
            tokenIn: BaseAddresses.USDC,
            tokenOut: BaseAddresses.WETH,
            fee: fee,
            stable: false,
            minAmountOut: minimumOutput(quoteA)
        });

        plan.routes[1].amountIn = amountB;

        plan.routes[1].hops = new ExecutionTypes.SwapHop[](1);

        plan.routes[1].hops[0] = ExecutionTypes.SwapHop({
            dex: ExecutionTypes.Dex.AERODROME,
            tokenIn: BaseAddresses.USDC,
            tokenOut: BaseAddresses.WETH,
            fee: 0,
            stable: false,
            minAmountOut: minimumOutput(quoteB)
        });

        uint256 received = executor.executeRoute(plan);

        assertGe(received, plan.minAmountOut);

        emit log_named_uint("Split route received", received);
    }

    function testRealSwapSlippageRollback() public {
        (uint256 quote, uint24 fee) = bestUniswapQuote(AMOUNT_IN);

        ExecutionTypes.ExecutionPlan memory plan = makePlan(ExecutionTypes.Dex.UNISWAP_V3, fee, AMOUNT_IN, quote * 2);

        uint256 inputBefore = IERC20(BaseAddresses.USDC).balanceOf(address(this));

        vm.expectRevert();

        executor.executeRoute(plan);

        assertEq(IERC20(BaseAddresses.USDC).balanceOf(address(this)), inputBefore);

        assertEq(IERC20(BaseAddresses.USDC).allowance(address(executor), BaseAddresses.UNISWAP_ROUTER), 0);
    }
}

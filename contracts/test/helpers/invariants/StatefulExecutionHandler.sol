// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {Test} from "forge-std/Test.sol";

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";

import {StatefulAccounting} from "./StatefulAccounting.sol";

import {AtomicMultiProtocolHarness} from "../multiprotocol/AtomicMultiProtocolHarness.sol";

import {MultiProtocolTypes as T} from "../multiprotocol/MultiProtocolTypes.sol";

import {ExtendedHistoricalFixtures as F} from "../multiprotocol/ExtendedHistoricalFixtures.sol";

import {SlipstreamRouterRegistry} from "../multiprotocol/SlipstreamRouterRegistry.sol";

import {ParameterizedAdversarialRouter as P} from "../../mocks/ParameterizedAdversarialRouter.sol";

contract StatefulExecutionHandler is Test {
    using StatefulAccounting for StatefulAccounting.Ledger;

    address public constant USDC = 0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913;

    address public constant WETH = 0x4200000000000000000000000000000000000006;

    address public constant AERO = 0x940181a94A35A4569E4529A3CDfB74e38FD98631;

    address internal constant UNI_ROUTER = 0x2626664c2603336E57B271c5C0b26F421741e481;

    address internal constant AERO_ROUTER = 0xcF77a3Ba9A5CA399B7c97c74d54e5b1Beb874E43;

    uint256 public constant INITIAL_CAPITAL = 1000_000000;

    AtomicMultiProtocolHarness public immutable harness;

    StatefulAccounting.Ledger internal ledger;

    address[5] internal routers;

    uint256 public successfulCalls;
    uint256 public failedCalls;
    uint256 public profitableCalls;
    uint256 public lossMakingCalls;
    uint256 public breakEvenCalls;

    uint256 public initialWeth;
    uint256 public initialAero;
    uint256 public initialNative;

    constructor() {
        require(block.chainid == 8453, "Wrong chain");
        require(block.number == 66961043, "Wrong block");

        harness = new AtomicMultiProtocolHarness();

        routers[0] = UNI_ROUTER;
        routers[1] = AERO_ROUTER;

        routers[2] = SlipstreamRouterRegistry.routerFor(0x5e7BB104d84c7CB9B682AaC2F3d509f5F406809A);

        routers[3] = SlipstreamRouterRegistry.routerFor(0xaDe65c38CD4849aDBA595a4323a8C7DdfE89716a);

        routers[4] = SlipstreamRouterRegistry.routerFor(0xf8f2eB4940CFE7d13603DDDD87f123820Fc061Ef);

        deal(USDC, address(harness), INITIAL_CAPITAL);
        deal(WETH, address(harness), 0.1 ether);
        deal(AERO, address(harness), 10 ether);
        vm.deal(address(harness), 1 ether);

        initialWeth = IERC20(WETH).balanceOf(address(harness));
        initialAero = IERC20(AERO).balanceOf(address(harness));
        initialNative = address(harness).balance;

        ledger.initialize(capital());

        assertPreservedBalances();
        assertCleanAllowances();
    }

    function capital() public view returns (uint256) {
        return IERC20(USDC).balanceOf(address(harness));
    }

    function expectedCapital() external view returns (uint256) {
        return ledger.expectedCapital();
    }

    function totalInput() external view returns (uint256) {
        return ledger.totalInput;
    }

    function totalOutput() external view returns (uint256) {
        return ledger.totalOutput;
    }

    function grossProfit() external view returns (uint256) {
        return ledger.totalGrossProfit;
    }

    function grossLoss() external view returns (uint256) {
        return ledger.totalGrossLoss;
    }

    function ledgerSuccesses() external view returns (uint256) {
        return ledger.successfulExecutions;
    }

    function ledgerFailures() external view returns (uint256) {
        return ledger.failedExecutions;
    }

    function totalExecutions() external view returns (uint256) {
        return ledger.totalExecutions();
    }

    function routerAt(uint256 index) external view returns (address) {
        return routers[index];
    }

    function selectPlan(uint256 seed) internal view returns (T.Plan memory) {
        uint256 choice = seed % 7;
        uint256 deadline = block.timestamp + 60;

        if (choice == 0) {
            return F.aerodromeToSlipstream(deadline);
        }

        if (choice == 1) {
            return F.aerodromeToUniswap(deadline);
        }

        if (choice == 2) {
            return F.slipstreamToAerodrome(deadline);
        }

        if (choice == 3) {
            return F.slipstreamUniswapAerodrome(deadline);
        }

        if (choice == 4) {
            return F.uniswapToAerodrome(deadline);
        }

        if (choice == 5) {
            return F.uniswapAerodromeSlipstream(deadline);
        }

        return F.uniswapToSlipstream(deadline);
    }

    function routerFor(T.Hop memory hop) internal pure returns (address) {
        if (hop.protocol == T.Protocol.UNISWAP_V3) {
            return UNI_ROUTER;
        }

        if (hop.protocol == T.Protocol.AERODROME) {
            return AERO_ROUTER;
        }

        return SlipstreamRouterRegistry.routerFor(hop.factory);
    }

    function installRouter(T.Hop memory hop, P.Mode mode) internal {
        address router = routerFor(hop);

        P mock = new P(hop.factory, mode, hop.expectedAmountOut, 0);

        vm.etch(router, address(mock).code);

        // Fund mock liquidity only.
        // Never reset the harness's balances.
        uint256 available = IERC20(hop.tokenOut).balanceOf(router);

        if (available < hop.expectedAmountOut) {
            deal(hop.tokenOut, router, hop.expectedAmountOut * 10);
        }

        assertEq(P(payable(router)).factory(), hop.factory);

        assertEq(uint256(P(payable(router)).mode()), uint256(mode));
    }

    function configureRouters(T.Plan memory plan, bool reject, uint256 rejectedHop) internal {
        for (uint256 i; i < plan.hops.length; ++i) {
            P.Mode mode = P.Mode.NORMAL;

            if (reject && i == rejectedHop) {
                mode = P.Mode.FORCED_REVERT;
            }

            installRouter(plan.hops[i], mode);
        }
    }

    function setFinalOutput(T.Plan memory plan, uint256 output) internal pure {
        uint256 last = plan.hops.length - 1;

        plan.expectedAmountOut = output;

        plan.hops[last].expectedAmountOut = output;
        plan.hops[last].minAmountOut = output;
    }

    function assertPreservedBalances() public view {
        assertEq(IERC20(WETH).balanceOf(address(harness)), initialWeth, "Persistent WETH balance changed");

        assertEq(IERC20(AERO).balanceOf(address(harness)), initialAero, "Persistent AERO balance changed");

        assertEq(address(harness).balance, initialNative, "Persistent native balance changed");
    }

    function assertCleanAllowances() public view {
        for (uint256 i; i < routers.length; ++i) {
            assertEq(IERC20(USDC).allowance(address(harness), routers[i]), 0, "Residual USDC allowance");

            assertEq(IERC20(WETH).allowance(address(harness), routers[i]), 0, "Residual WETH allowance");

            assertEq(IERC20(AERO).allowance(address(harness), routers[i]), 0, "Residual AERO allowance");
        }
    }

    function executeSuccess(T.Plan memory plan) internal {
        configureRouters(plan, false, 0);

        uint256 beforeBalance = capital();

        T.ReplayResult memory result = harness.simulateCycle(plan);

        uint256 afterBalance = capital();

        assertTrue(result.fullInputConsumed);
        assertTrue(result.quoteMatched);

        assertEq(result.amountIn, plan.amountIn);
        assertEq(result.amountOut, plan.expectedAmountOut);

        assertEq(result.grossProfit, int256(result.amountOut) - int256(result.amountIn));

        assertEq(afterBalance, beforeBalance - result.amountIn + result.amountOut);

        assertEq(result.hops.length, plan.hops.length);

        for (uint256 i; i < plan.hops.length; ++i) {
            assertTrue(result.hops[i].fullInputConsumed);

            assertEq(result.hops[i].pool, plan.hops[i].pool);

            assertEq(result.hops[i].actualAmountIn, plan.hops[i].expectedAmountIn);

            assertEq(result.hops[i].actualAmountOut, plan.hops[i].expectedAmountOut);
        }

        ledger.recordSuccess(result.amountIn, result.amountOut, beforeBalance, afterBalance);

        successfulCalls++;

        if (result.amountOut > result.amountIn) {
            profitableCalls++;
        } else if (result.amountOut < result.amountIn) {
            lossMakingCalls++;
        } else {
            breakEvenCalls++;
        }

        assertPreservedBalances();
        assertCleanAllowances();
    }

    function executeProfit(uint256 routeSeed, uint256 profitSeed) external {
        T.Plan memory plan = selectPlan(routeSeed);

        uint256 profit = bound(profitSeed, 1, 10_000);

        setFinalOutput(plan, plan.amountIn + profit);

        executeSuccess(plan);
    }

    function executeLoss(uint256 routeSeed, uint256 lossSeed) external {
        T.Plan memory plan = selectPlan(routeSeed);

        uint256 loss = bound(lossSeed, 1, 10_000);

        setFinalOutput(plan, plan.amountIn - loss);

        executeSuccess(plan);
    }

    function executeBreakEven(uint256 routeSeed) external {
        T.Plan memory plan = selectPlan(routeSeed);

        setFinalOutput(plan, plan.amountIn);

        executeSuccess(plan);
    }

    function executeRejected(uint256 routeSeed, uint256 hopSeed) external {
        T.Plan memory plan = selectPlan(routeSeed);

        uint256 index = hopSeed % plan.hops.length;

        configureRouters(plan, true, index);

        uint256 beforeBalance = capital();

        try harness.simulateCycle(plan) returns (T.ReplayResult memory) {
            revert("Unexpected successful execution");
        } catch Error(string memory reason) {
            assertEq(reason, "Forced router failure");
        } catch {
            revert("Unexpected rejection reason");
        }

        ledger.recordFailure(beforeBalance, capital());

        failedCalls++;

        assertPreservedBalances();
        assertCleanAllowances();
    }
}

// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";

import {StatefulExecutionHandler} from "./StatefulExecutionHandler.sol";
import {StatefulAccounting} from "./StatefulAccounting.sol";

import {MultiProtocolTypes as T} from "../multiprotocol/MultiProtocolTypes.sol";

import {PoolStateFingerprint} from "../multiprotocol/PoolStateFingerprint.sol";

contract StatefulAllowanceHandler is StatefulExecutionHandler {
    using StatefulAccounting for StatefulAccounting.Ledger;

    address[3] internal monitoredTokens;

    mapping(address => mapping(address => uint256)) public expectedAllowance;

    uint256 public injectionCalls;
    uint256 public cleanupCalls;
    uint256 public affectedRejections;
    uint256 public successfulRetries;
    uint256 public isolatedSuccesses;
    uint256 public cleanSuccesses;

    uint256 public constant MATRIX_SIZE = 15;

    constructor() {
        monitoredTokens[0] = USDC;
        monitoredTokens[1] = WETH;
        monitoredTokens[2] = AERO;

        assertAllowanceModel();
    }

    function tokenAt(uint256 index) external view returns (address) {
        return monitoredTokens[index];
    }

    function allowancePair(uint256 seed) internal view returns (address token, address router) {
        uint256 index = seed % MATRIX_SIZE;

        token = monitoredTokens[index / 5];
        router = routers[index % 5];
    }

    function writeAllowance(address token, address router, uint256 amount) internal {
        vm.prank(address(harness));

        bool approved = IERC20(token).approve(router, amount);

        assertTrue(approved, "Test approval failed");

        expectedAllowance[token][router] = amount;

        assertEq(IERC20(token).allowance(address(harness), router), amount, "Allowance injection mismatch");
    }

    function assertAllowanceModel() public view {
        for (uint256 i; i < monitoredTokens.length; ++i) {
            for (uint256 j; j < routers.length; ++j) {
                address token = monitoredTokens[i];
                address router = routers[j];

                assertEq(
                    IERC20(token).allowance(address(harness), router),
                    expectedAllowance[token][router],
                    "Allowance model mismatch"
                );
            }
        }
    }

    function contaminatedCount() public view returns (uint256 count) {
        for (uint256 i; i < monitoredTokens.length; ++i) {
            for (uint256 j; j < routers.length; ++j) {
                if (expectedAllowance[monitoredTokens[i]][routers[j]] != 0) {
                    count++;
                }
            }
        }
    }

    function allowanceAmount(uint256 seed) internal pure returns (uint256) {
        uint256 choice = seed % 4;

        if (choice == 0) {
            return 1;
        }

        if (choice == 1) {
            return type(uint256).max;
        }

        if (choice == 2) {
            return 123;
        }

        return seed == 0 ? 1 : seed;
    }

    function injectRandomAllowance(uint256 pairSeed, uint256 amountSeed) external {
        (address token, address router) = allowancePair(pairSeed);

        writeAllowance(token, router, allowanceAmount(amountSeed));

        injectionCalls++;

        assertAllowanceModel();
    }

    function clearRandomAllowance(uint256 pairSeed) external {
        (address token, address router) = allowancePair(pairSeed);

        writeAllowance(token, router, 0);

        cleanupCalls++;

        assertAllowanceModel();
    }

    function injectRouteAllowances(uint256 routeSeed, uint256 amountSeed) external {
        T.Plan memory plan = selectPlan(routeSeed);

        uint256 amount = allowanceAmount(amountSeed);

        for (uint256 i; i < plan.hops.length; ++i) {
            writeAllowance(plan.hops[i].tokenIn, routerFor(plan.hops[i]), amount);

            injectionCalls++;
        }

        assertAllowanceModel();
    }

    function routeContaminated(T.Plan memory plan) internal view returns (bool) {
        for (uint256 i; i < plan.hops.length; ++i) {
            T.Hop memory hop = plan.hops[i];

            if (expectedAllowance[hop.tokenIn][routerFor(hop)] != 0) {
                return true;
            }
        }

        return false;
    }

    function clearRouteAllowances(T.Plan memory plan) internal {
        for (uint256 i; i < plan.hops.length; ++i) {
            T.Hop memory hop = plan.hops[i];

            address router = routerFor(hop);

            if (expectedAllowance[hop.tokenIn][router] != 0) {
                writeAllowance(hop.tokenIn, router, 0);

                cleanupCalls++;
            }
        }
    }

    function stateFingerprint(T.Plan memory plan) internal view returns (bytes32 digest) {
        digest = keccak256(
            abi.encode(
                capital(),
                IERC20(WETH).balanceOf(address(harness)),
                IERC20(AERO).balanceOf(address(harness)),
                address(harness).balance
            )
        );

        for (uint256 i; i < monitoredTokens.length; ++i) {
            IERC20 token = IERC20(monitoredTokens[i]);

            for (uint256 j; j < routers.length; ++j) {
                address router = routers[j];

                digest =
                    keccak256(abi.encode(digest, token.balanceOf(router), token.allowance(address(harness), router)));
            }
        }

        for (uint256 i; i < plan.hops.length; ++i) {
            T.Hop memory hop = plan.hops[i];

            digest = keccak256(
                abi.encode(
                    digest,
                    PoolStateFingerprint.fingerprint(hop),
                    IERC20(hop.tokenIn).balanceOf(hop.pool),
                    IERC20(hop.tokenOut).balanceOf(hop.pool)
                )
            );
        }
    }

    function verifyAffectedRejection(T.Plan memory plan) internal {
        assertTrue(routeContaminated(plan), "Expected contaminated route");

        configureRouters(plan, false, 0);

        uint256 beforeBalance = capital();

        bytes32 beforeState = stateFingerprint(plan);

        try harness.simulateCycle(plan) returns (T.ReplayResult memory) {
            revert("Contaminated route succeeded");
        } catch Error(string memory reason) {
            assertEq(reason, "Unexpected existing allowance", "Incorrect rejection reason");
        } catch {
            revert("Unexpected allowance rejection");
        }

        assertEq(stateFingerprint(plan), beforeState, "Rejected route changed monitored state");

        ledger.recordFailure(beforeBalance, capital());

        failedCalls++;
        affectedRejections++;

        assertPreservedBalances();
        assertAllowanceModel();
    }

    function verifyAllowedExecution(T.Plan memory plan) internal {
        assertFalse(routeContaminated(plan), "Route must have clean allowances");

        uint256 contaminationBefore = contaminatedCount();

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

        if (contaminationBefore == 0) {
            cleanSuccesses++;
        } else {
            isolatedSuccesses++;
        }

        assertPreservedBalances();

        assertAllowanceModel();

        assertEq(contaminatedCount(), contaminationBefore, "Unrelated allowances changed");
    }

    function attemptRoute(uint256 routeSeed, uint256 outputSeed) external {
        T.Plan memory plan = selectPlan(routeSeed);

        uint256 adjustment = bound(outputSeed, 0, 10_000);

        uint256 choice = outputSeed % 3;

        if (choice == 0) {
            setFinalOutput(plan, plan.amountIn + adjustment);
        } else if (choice == 1) {
            setFinalOutput(plan, plan.amountIn - adjustment);
        } else {
            setFinalOutput(plan, plan.amountIn);
        }

        if (routeContaminated(plan)) {
            verifyAffectedRejection(plan);
        } else {
            verifyAllowedExecution(plan);
        }
    }

    function rejectAndRetry(uint256 routeSeed, uint256 hopSeed, uint256 amountSeed) external {
        T.Plan memory plan = selectPlan(routeSeed);

        setFinalOutput(plan, plan.amountIn);

        uint256 index = hopSeed % plan.hops.length;

        T.Hop memory hop = plan.hops[index];

        writeAllowance(hop.tokenIn, routerFor(hop), allowanceAmount(amountSeed));

        injectionCalls++;

        uint256 beforeBalance = capital();

        verifyAffectedRejection(plan);

        clearRouteAllowances(plan);

        verifyAllowedExecution(plan);

        successfulRetries++;

        assertEq(capital(), beforeBalance, "Break-even retry changed capital");

        assertAllowanceModel();
    }

    function clearAllAllowances() external {
        for (uint256 i; i < monitoredTokens.length; ++i) {
            for (uint256 j; j < routers.length; ++j) {
                address token = monitoredTokens[i];
                address router = routers[j];

                if (expectedAllowance[token][router] != 0) {
                    writeAllowance(token, router, 0);

                    cleanupCalls++;
                }
            }
        }

        assertAllowanceModel();

        assertEq(contaminatedCount(), 0);
    }
}

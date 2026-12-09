// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {Test} from "forge-std/Test.sol";
import {StdInvariant} from "forge-std/StdInvariant.sol";

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";

import {StatefulAllowanceHandler} from "./helpers/invariants/StatefulAllowanceHandler.sol";

contract MultiProtocolStatefulAllowanceInvariantTest is StdInvariant, Test {
    StatefulAllowanceHandler internal handler;

    function setUp() public {
        require(
            keccak256(bytes(vm.envString("EXECUTION_MODE"))) == keccak256(bytes("simulation")),
            "Simulation mode required"
        );

        require(!vm.envBool("ENABLE_AUTO_EXECUTION"), "Auto execution forbidden");

        require(!vm.envBool("ENABLE_FLASH_LOANS"), "Flash loans forbidden");

        uint256 forkBlock = vm.envUint("BASE_FORK_BLOCK");

        require(forkBlock == 66961043, "Unexpected fork block");

        vm.createSelectFork(vm.envString("BASE_RPC_URL"), forkBlock);

        assertEq(block.chainid, 8453);
        assertEq(block.number, forkBlock);

        handler = new StatefulAllowanceHandler();

        bytes4[] memory selectors = new bytes4[](6);

        selectors[0] = StatefulAllowanceHandler.injectRandomAllowance.selector;

        selectors[1] = StatefulAllowanceHandler.clearRandomAllowance.selector;

        selectors[2] = StatefulAllowanceHandler.injectRouteAllowances.selector;

        selectors[3] = StatefulAllowanceHandler.attemptRoute.selector;

        selectors[4] = StatefulAllowanceHandler.rejectAndRetry.selector;

        selectors[5] = StatefulAllowanceHandler.clearAllAllowances.selector;

        targetContract(address(handler));

        targetSelector(FuzzSelector({addr: address(handler), selectors: selectors}));
    }

    function invariantAllowanceMatrixMatchesModel() public view {
        handler.assertAllowanceModel();
    }

    function invariantCapitalMatchesLedger() public view {
        assertEq(handler.capital(), handler.expectedCapital());
    }

    function invariantGrossAccounting() public view {
        assertEq(handler.totalOutput() + handler.grossLoss(), handler.totalInput() + handler.grossProfit());

        assertEq(handler.capital() + handler.grossLoss(), handler.INITIAL_CAPITAL() + handler.grossProfit());
    }

    function invariantProtectedBalances() public view {
        handler.assertPreservedBalances();
    }

    function invariantExecutionCounters() public view {
        assertEq(handler.successfulCalls(), handler.ledgerSuccesses());

        assertEq(handler.failedCalls(), handler.ledgerFailures());

        assertEq(handler.failedCalls(), handler.affectedRejections());

        assertEq(handler.totalExecutions(), handler.successfulCalls() + handler.failedCalls());
    }

    function invariantSuccessfulExecutionCategories() public view {
        assertEq(handler.successfulCalls(), handler.cleanSuccesses() + handler.isolatedSuccesses());

        assertEq(
            handler.successfulCalls(), handler.profitableCalls() + handler.lossMakingCalls() + handler.breakEvenCalls()
        );
    }

    function invariantContaminationBounds() public view {
        assertLe(handler.contaminatedCount(), handler.MATRIX_SIZE());
    }

    function invariantRetryAccounting() public view {
        assertLe(handler.successfulRetries(), handler.affectedRejections());

        assertLe(handler.successfulRetries(), handler.successfulCalls());
    }

    function testAllFifteenAllowanceCombinations() public {
        for (uint256 i; i < 15; ++i) {
            handler.injectRandomAllowance(i, 1);
        }

        assertEq(handler.contaminatedCount(), 15);

        for (uint256 i; i < 15; ++i) {
            address token = handler.tokenAt(i / 5);

            address router = handler.routerAt(i % 5);

            assertEq(IERC20(token).allowance(address(handler.harness()), router), type(uint256).max);
        }

        handler.assertAllowanceModel();

        handler.clearAllAllowances();

        assertEq(handler.contaminatedCount(), 0);

        handler.assertCleanAllowances();
    }

    function testSingleUnitAllowanceRejection() public {
        handler.rejectAndRetry(0, 0, 0);

        assertEq(handler.affectedRejections(), 1);

        assertEq(handler.successfulRetries(), 1);

        assertEq(handler.contaminatedCount(), 0);
    }

    function testMaximumAllowanceRejection() public {
        handler.rejectAndRetry(1, 1, 1);

        assertEq(handler.affectedRejections(), 1);

        assertEq(handler.successfulRetries(), 1);

        assertEq(handler.contaminatedCount(), 0);
    }

    function testPersistentContamination() public {
        uint256 beforeBalance = handler.capital();

        handler.injectRouteAllowances(3, 1);

        uint256 countBefore = handler.contaminatedCount();

        assertEq(countBefore, 3);

        for (uint256 i; i < 5; ++i) {
            handler.attemptRoute(3, 2);

            assertEq(handler.contaminatedCount(), countBefore);

            assertEq(handler.capital(), beforeBalance);
        }

        assertEq(handler.affectedRejections(), 5);

        handler.clearAllAllowances();

        handler.attemptRoute(3, 2);

        assertEq(handler.successfulCalls(), 1);

        assertEq(handler.capital(), beforeBalance);
    }

    function testUnrelatedAllowanceIsolation() public {
        // AERO -> Slipstream Third allowance.
        // Route zero uses only USDC and WETH.
        handler.injectRandomAllowance(14, 1);

        assertEq(handler.contaminatedCount(), 1);

        handler.attemptRoute(0, 2);

        assertEq(handler.isolatedSuccesses(), 1);

        assertEq(handler.contaminatedCount(), 1);

        handler.assertAllowanceModel();

        handler.clearAllAllowances();

        handler.assertCleanAllowances();
    }

    function testEveryRouteRejectAndRetry() public {
        uint256 beforeBalance = handler.capital();

        for (uint256 i; i < 7; ++i) {
            handler.rejectAndRetry(i, 0, 1);
        }

        assertEq(handler.affectedRejections(), 7);

        assertEq(handler.successfulRetries(), 7);

        assertEq(handler.successfulCalls(), 7);

        assertEq(handler.failedCalls(), 7);

        assertEq(handler.capital(), beforeBalance);

        handler.assertCleanAllowances();
    }

    function testThirdHopAllowanceRollback() public {
        handler.rejectAndRetry(3, 2, 1);

        handler.rejectAndRetry(5, 2, 0);

        assertEq(handler.affectedRejections(), 2);

        assertEq(handler.successfulRetries(), 2);

        handler.assertCleanAllowances();
    }

    function testMultipleContaminatedRouters() public {
        for (uint256 i; i < 15; ++i) {
            handler.injectRandomAllowance(i, 1);
        }

        assertEq(handler.contaminatedCount(), 15);

        for (uint256 i; i < 7; ++i) {
            handler.attemptRoute(i, 2);
        }

        assertEq(handler.affectedRejections(), 7);

        assertEq(handler.successfulCalls(), 0);

        assertEq(handler.contaminatedCount(), 15);

        handler.clearAllAllowances();

        for (uint256 i; i < 7; ++i) {
            handler.attemptRoute(i, 2);
        }

        assertEq(handler.successfulCalls(), 7);

        assertEq(handler.contaminatedCount(), 0);

        handler.assertCleanAllowances();
    }

    function testMixedAllowanceAccounting() public {
        uint256 startingCapital = handler.capital();

        // Gross profit: 300 micro-USDC.
        handler.attemptRoute(0, 300);

        // Gross loss: 100 micro-USDC.
        handler.attemptRoute(1, 100);

        handler.injectRouteAllowances(2, 1);

        handler.attemptRoute(2, 2);

        handler.rejectAndRetry(2, 1, 0);

        handler.clearAllAllowances();

        assertEq(handler.grossProfit(), 300);

        assertEq(handler.grossLoss(), 100);

        assertEq(handler.capital(), startingCapital + 200);

        assertEq(handler.successfulCalls(), 3);

        assertEq(handler.failedCalls(), 2);

        handler.assertCleanAllowances();
    }
}

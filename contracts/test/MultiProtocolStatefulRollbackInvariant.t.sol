// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {Test} from "forge-std/Test.sol";
import {StdInvariant} from "forge-std/StdInvariant.sol";

import {StatefulAllowanceHandler} from "./helpers/invariants/StatefulAllowanceHandler.sol";

import {StatefulRollbackHandler} from "./helpers/invariants/StatefulRollbackHandler.sol";

contract MultiProtocolStatefulRollbackInvariantTest is StdInvariant, Test {
    StatefulRollbackHandler internal handler;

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

        handler = new StatefulRollbackHandler();

        bytes4[] memory selectors = new bytes4[](12);

        selectors[0] = StatefulAllowanceHandler.injectRandomAllowance.selector;

        selectors[1] = StatefulAllowanceHandler.clearRandomAllowance.selector;

        selectors[2] = StatefulAllowanceHandler.injectRouteAllowances.selector;

        selectors[3] = StatefulAllowanceHandler.attemptRoute.selector;

        selectors[4] = StatefulAllowanceHandler.rejectAndRetry.selector;

        selectors[5] = StatefulAllowanceHandler.clearAllAllowances.selector;

        selectors[6] = StatefulRollbackHandler.attemptAdversarial.selector;

        selectors[7] = StatefulRollbackHandler.attemptZeroInput.selector;

        selectors[8] = StatefulRollbackHandler.attemptSecondHopFailure.selector;

        selectors[9] = StatefulRollbackHandler.attemptThirdHopFailure.selector;

        selectors[10] = StatefulRollbackHandler.adversarialRejectAndRetry.selector;

        selectors[11] = StatefulRollbackHandler.repeatedFailures.selector;

        targetContract(address(handler));

        targetSelector(FuzzSelector({addr: address(handler), selectors: selectors}));
    }

    // =========================================
    // INVARIANT 1: CAPITAL
    // =========================================

    function invariantCapitalMatchesLedger() public view {
        assertEq(handler.capital(), handler.expectedCapital());
    }

    // =========================================
    // INVARIANT 2: GROSS ACCOUNTING
    // =========================================

    function invariantGrossAccounting() public view {
        assertEq(handler.totalOutput() + handler.grossLoss(), handler.totalInput() + handler.grossProfit());

        assertEq(handler.capital() + handler.grossLoss(), handler.INITIAL_CAPITAL() + handler.grossProfit());
    }

    // =========================================
    // INVARIANT 3: ALLOWANCES
    // =========================================

    function invariantAllowanceMatrix() public view {
        handler.assertAllowanceModel();

        assertLe(handler.contaminatedCount(), handler.MATRIX_SIZE());
    }

    // =========================================
    // INVARIANT 4: PROTECTED BALANCES
    // =========================================

    function invariantProtectedBalances() public view {
        handler.assertPreservedBalances();
    }

    // =========================================
    // INVARIANT 5: EXECUTION COUNTERS
    // =========================================

    function invariantExecutionCounters() public view {
        assertEq(handler.successfulCalls(), handler.ledgerSuccesses());

        assertEq(handler.failedCalls(), handler.ledgerFailures());

        assertEq(handler.totalExecutions(), handler.successfulCalls() + handler.failedCalls());
    }

    // =========================================
    // INVARIANT 6: FAILURE CATEGORIES
    // =========================================

    function invariantFailureCategories() public view {
        assertEq(handler.failedCalls(), handler.affectedRejections() + handler.adversarialRejections());
    }

    // =========================================
    // INVARIANT 7: ROLLBACK ACCOUNTING
    // =========================================

    function invariantEveryFaultVerified() public view {
        assertEq(handler.rollbackChecks(), handler.adversarialRejections());

        assertEq(handler.totalModeFailures(), handler.adversarialRejections());
    }

    // =========================================
    // INVARIANT 8: HOP FAILURE ACCOUNTING
    // =========================================

    function invariantHopFailureAccounting() public view {
        assertEq(
            handler.adversarialRejections(),
            handler.firstHopFailures() + handler.secondHopFailures() + handler.thirdHopFailures()
        );
    }

    // =========================================
    // INVARIANT 9: PROTOCOL ACCOUNTING
    // =========================================

    function invariantProtocolFailureAccounting() public view {
        assertEq(
            handler.adversarialRejections(),
            handler.uniswapFailures() + handler.aerodromeFailures() + handler.slipstreamFailures()
        );
    }

    // =========================================
    // INVARIANT 10: SUCCESS CATEGORIES
    // =========================================

    function invariantSuccessCategories() public view {
        assertEq(handler.successfulCalls(), handler.cleanSuccesses() + handler.isolatedSuccesses());

        assertEq(
            handler.successfulCalls(), handler.profitableCalls() + handler.lossMakingCalls() + handler.breakEvenCalls()
        );
    }

    // =========================================
    // INVARIANT 11: RECOVERY
    // =========================================

    function invariantRecoveryAccounting() public view {
        assertLe(handler.adversarialRetries(), handler.adversarialRejections());

        assertLe(handler.successfulRetries(), handler.affectedRejections());

        assertLe(handler.adversarialRetries() + handler.successfulRetries(), handler.successfulCalls());
    }

    // =========================================
    // INVARIANT 12: SPECIAL FAILURE COUNTERS
    // =========================================

    function invariantSpecialFailureCounters() public view {
        assertLe(handler.zeroInputFailures(), handler.modeFailures(1));

        assertLe(handler.repeatedFailureSequences() * 2, handler.modeFailures(8));
    }

    // =========================================
    // DETERMINISTIC TESTS
    // =========================================

    function testAllEightAdversarialModes() public {
        uint256 startingCapital = handler.capital();

        for (uint256 mode; mode < 8; ++mode) {
            handler.attemptAdversarial(mode, 1, mode, 123);

            assertEq(handler.modeFailures(mode + 1), 1);

            assertEq(handler.capital(), startingCapital);
        }

        assertEq(handler.adversarialRejections(), 8);
        assertEq(handler.rollbackChecks(), 8);
    }

    function testAllSevenRoutesRollback() public {
        uint256 startingCapital = handler.capital();

        for (uint256 i; i < 7; ++i) {
            handler.attemptAdversarial(i, 0, 7, 0);
        }

        assertEq(handler.adversarialRejections(), 7);
        assertEq(handler.firstHopFailures(), 7);
        assertEq(handler.capital(), startingCapital);
    }

    function testZeroInputAcrossRoutes() public {
        uint256 startingCapital = handler.capital();

        for (uint256 i; i < 7; ++i) {
            handler.attemptZeroInput(i, 0);
        }

        assertEq(handler.zeroInputFailures(), 7);
        assertEq(handler.capital(), startingCapital);
    }

    function testSecondHopRollbackAcrossRoutes() public {
        uint256 startingCapital = handler.capital();

        for (uint256 i; i < 7; ++i) {
            handler.attemptSecondHopFailure(i, 1);
        }

        assertEq(handler.secondHopFailures(), 7);
        assertEq(handler.capital(), startingCapital);
    }

    function testBothTriangleThirdHopRollbacks() public {
        uint256 startingCapital = handler.capital();

        handler.attemptThirdHopFailure(0, 1);
        handler.attemptThirdHopFailure(1, 100);

        assertEq(handler.thirdHopFailures(), 2);
        assertEq(handler.capital(), startingCapital);
    }

    function testAdversarialRecoveryAllRoutes() public {
        uint256 startingCapital = handler.capital();

        for (uint256 i; i < 7; ++i) {
            handler.adversarialRejectAndRetry(i, 1, 123);
        }

        assertEq(handler.adversarialRejections(), 7);
        assertEq(handler.adversarialRetries(), 7);
        assertEq(handler.successfulCalls(), 7);
        assertEq(handler.failedCalls(), 7);
        assertEq(handler.capital(), startingCapital);

        handler.assertCleanAllowances();
    }

    function testUnrelatedAllowancePreserved() public {
        // AERO allowance to Slipstream Third.
        handler.injectRandomAllowance(14, 1);

        uint256 startingCapital = handler.capital();

        handler.attemptAdversarial(0, 1, 7, 0);

        assertEq(handler.contaminatedCount(), 1);

        handler.adversarialRejectAndRetry(0, 1, 100);

        assertEq(handler.contaminatedCount(), 1);
        assertEq(handler.isolatedSuccesses(), 1);
        assertEq(handler.capital(), startingCapital);

        handler.assertAllowanceModel();
    }

    function testRepeatedFailureRecovery() public {
        uint256 startingCapital = handler.capital();

        handler.repeatedFailures(3, 2, 4);

        uint256 failures = handler.adversarialRejections();

        assertEq(failures, 4);

        handler.adversarialRejectAndRetry(3, 2, 10);

        assertEq(handler.adversarialRejections(), failures + 1);

        assertEq(handler.successfulCalls(), 1);
        assertEq(handler.adversarialRetries(), 1);
        assertEq(handler.capital(), startingCapital);
    }

    function testMixedPersistentSecuritySequence() public {
        uint256 startingCapital = handler.capital();

        handler.attemptRoute(0, 300);
        handler.attemptRoute(1, 100);

        handler.injectRouteAllowances(2, 1);
        handler.attemptRoute(2, 2);

        handler.attemptAdversarial(3, 2, 7, 0);

        handler.attemptThirdHopFailure(1, 100);

        handler.adversarialRejectAndRetry(4, 1, 10);

        handler.rejectAndRetry(2, 0, 1);

        handler.clearAllAllowances();

        assertEq(handler.grossProfit(), 300);
        assertEq(handler.grossLoss(), 100);

        assertEq(handler.capital(), startingCapital + 200);

        assertEq(handler.successfulCalls(), 4);
        assertEq(handler.failedCalls(), 5);

        assertEq(handler.affectedRejections(), 2);
        assertEq(handler.adversarialRejections(), 3);
        assertEq(handler.rollbackChecks(), 3);

        handler.assertCleanAllowances();
        handler.assertPreservedBalances();
    }
}

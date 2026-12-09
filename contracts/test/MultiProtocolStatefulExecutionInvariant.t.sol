// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {Test} from "forge-std/Test.sol";
import {StdInvariant} from "forge-std/StdInvariant.sol";

import {StatefulExecutionHandler} from "./helpers/invariants/StatefulExecutionHandler.sol";

contract MultiProtocolStatefulExecutionInvariantTest is StdInvariant, Test {
    StatefulExecutionHandler internal handler;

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

        handler = new StatefulExecutionHandler();

        bytes4[] memory selectors = new bytes4[](4);

        selectors[0] = StatefulExecutionHandler.executeProfit.selector;

        selectors[1] = StatefulExecutionHandler.executeLoss.selector;

        selectors[2] = StatefulExecutionHandler.executeBreakEven.selector;

        selectors[3] = StatefulExecutionHandler.executeRejected.selector;

        targetContract(address(handler));

        targetSelector(FuzzSelector({addr: address(handler), selectors: selectors}));
    }

    function invariantActualCapitalMatchesLedger() public view {
        assertEq(handler.capital(), handler.expectedCapital());
    }

    function invariantActualGrossAccounting() public view {
        assertEq(handler.totalOutput() + handler.grossLoss(), handler.totalInput() + handler.grossProfit());

        assertEq(handler.capital() + handler.grossLoss(), handler.INITIAL_CAPITAL() + handler.grossProfit());
    }

    function invariantExecutionCountersMatch() public view {
        assertEq(handler.successfulCalls(), handler.ledgerSuccesses());

        assertEq(handler.failedCalls(), handler.ledgerFailures());

        assertEq(handler.totalExecutions(), handler.successfulCalls() + handler.failedCalls());
    }

    function invariantExecutionCategoriesMatch() public view {
        assertEq(
            handler.successfulCalls(), handler.profitableCalls() + handler.lossMakingCalls() + handler.breakEvenCalls()
        );
    }

    function invariantProtectedBalancesPreserved() public view {
        handler.assertPreservedBalances();
    }

    function invariantAllRouterAllowancesClean() public view {
        handler.assertCleanAllowances();
    }

    function testDeterministicActualMixedSequence() public {
        uint256 startingCapital = handler.capital();

        handler.executeProfit(0, 100);
        handler.executeLoss(1, 50);
        handler.executeBreakEven(2);

        uint256 beforeRejection = handler.capital();

        handler.executeRejected(3, 2);

        assertEq(handler.capital(), beforeRejection);

        handler.executeProfit(4, 200);

        assertEq(handler.successfulCalls(), 4);
        assertEq(handler.failedCalls(), 1);

        assertEq(handler.profitableCalls(), 2);
        assertEq(handler.lossMakingCalls(), 1);
        assertEq(handler.breakEvenCalls(), 1);

        assertEq(handler.grossProfit(), 300);
        assertEq(handler.grossLoss(), 50);

        assertEq(handler.capital(), startingCapital + 250);

        assertEq(handler.capital(), handler.expectedCapital());

        handler.assertPreservedBalances();
        handler.assertCleanAllowances();
    }

    function testAllSevenRoutesSequentially() public {
        uint256 startingCapital = handler.capital();

        for (uint256 i; i < 7; ++i) {
            handler.executeBreakEven(i);
        }

        assertEq(handler.successfulCalls(), 7);
        assertEq(handler.breakEvenCalls(), 7);
        assertEq(handler.failedCalls(), 0);

        assertEq(handler.capital(), startingCapital);

        handler.assertPreservedBalances();
        handler.assertCleanAllowances();
    }

    function testRecoveryAfterEveryRouteFailure() public {
        uint256 startingCapital = handler.capital();

        for (uint256 i; i < 7; ++i) {
            handler.executeRejected(i, 1);

            assertEq(handler.capital(), startingCapital);

            handler.executeBreakEven(i);

            assertEq(handler.capital(), startingCapital);
        }

        assertEq(handler.successfulCalls(), 7);
        assertEq(handler.failedCalls(), 7);
        assertEq(handler.totalExecutions(), 14);

        handler.assertPreservedBalances();
        handler.assertCleanAllowances();
    }
}

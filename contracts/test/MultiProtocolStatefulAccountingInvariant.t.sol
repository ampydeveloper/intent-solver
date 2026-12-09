// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {Test} from "forge-std/Test.sol";
import {StdInvariant} from "forge-std/StdInvariant.sol";

import {StatefulAccountingHandler} from "./helpers/invariants/StatefulAccountingHandler.sol";

contract MultiProtocolStatefulAccountingInvariantTest is StdInvariant, Test {
    StatefulAccountingHandler internal handler;

    function setUp() public {
        handler = new StatefulAccountingHandler();

        bytes4[] memory selectors = new bytes4[](4);

        selectors[0] = handler.simulateProfit.selector;

        selectors[1] = handler.simulateLoss.selector;

        selectors[2] = handler.simulateBreakEven.selector;

        selectors[3] = handler.simulateRejectedExecution.selector;

        targetSelector(FuzzSelector({addr: address(handler), selectors: selectors}));

        targetContract(address(handler));
    }

    function invariantCapitalAccountingMatches() public view {
        assertEq(handler.capital(), handler.expectedCapital());
    }

    function invariantExecutionCountersMatch() public view {
        assertEq(handler.totalExecutions(), handler.successfulCalls() + handler.failedCalls());

        assertEq(handler.successfulCalls(), handler.ledgerSuccesses());

        assertEq(handler.failedCalls(), handler.ledgerFailures());
    }

    function invariantExecutionCategoriesMatch() public view {
        assertEq(
            handler.successfulCalls(), handler.profitableCalls() + handler.lossMakingCalls() + handler.breakEvenCalls()
        );
    }

    function invariantGrossAccountingMatches() public view {
        assertEq(handler.INITIAL_CAPITAL() + handler.grossProfit(), handler.capital() + handler.grossLoss());
    }

    function invariantInputOutputAccountingMatches() public view {
        assertEq(handler.INITIAL_CAPITAL() + handler.totalOutput(), handler.capital() + handler.totalInput());
    }

    function testDeterministicMixedSequence() public {
        handler.simulateProfit(1_000000, 100000);

        handler.simulateLoss(1_000000, 50000);

        handler.simulateRejectedExecution();

        handler.simulateBreakEven(1_000000);

        assertEq(handler.successfulCalls(), 3);
        assertEq(handler.failedCalls(), 1);

        assertEq(handler.capital(), handler.expectedCapital());

        invariantGrossAccountingMatches();
        invariantInputOutputAccountingMatches();
        invariantExecutionCountersMatch();
        invariantExecutionCategoriesMatch();
    }
}

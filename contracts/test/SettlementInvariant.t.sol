// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {Test} from "forge-std/Test.sol";

import {StdInvariant} from "forge-std/StdInvariant.sol";

import {ProfitGuard} from "../src/ProfitGuard.sol";

contract SettlementAccountingHandler {
    uint256 public constant INITIAL_CAPITAL = 1000 ether;

    uint256 public capital = INITIAL_CAPITAL;

    uint256 public accumulatedProfit;

    uint256 public successfulOperations;

    uint256 public rejectedOperations;

    function validateTransition(uint256 beforeBalance, uint256 afterBalance, uint256 minimumProfit)
        external
        pure
        returns (uint256)
    {
        return ProfitGuard.verifyProfit(beforeBalance, afterBalance, minimumProfit);
    }

    function attemptProfit(uint96 proposedProfit, uint96 minimumProfit) external {
        uint256 nextBalance = capital + uint256(proposedProfit);

        try this.validateTransition(capital, nextBalance, minimumProfit) returns (uint256 verifiedProfit) {
            capital = nextBalance;

            accumulatedProfit += verifiedProfit;

            successfulOperations += 1;
        } catch {
            rejectedOperations += 1;
        }
    }

    function attemptLoss(uint96 proposedLoss) external {
        uint256 loss = 1 + uint256(proposedLoss) % capital;

        uint256 nextBalance = capital - loss;

        try this.validateTransition(capital, nextBalance, 0) returns (uint256 verifiedProfit) {
            capital = nextBalance;

            accumulatedProfit += verifiedProfit;

            successfulOperations += 1;
        } catch {
            rejectedOperations += 1;
        }
    }
}

contract SettlementInvariantTest is StdInvariant, Test {
    SettlementAccountingHandler internal handler;

    function setUp() public {
        handler = new SettlementAccountingHandler();

        bytes4[] memory selectors = new bytes4[](2);

        selectors[0] = handler.attemptProfit.selector;

        selectors[1] = handler.attemptLoss.selector;

        targetContract(address(handler));

        targetSelector(FuzzSelector({addr: address(handler), selectors: selectors}));
    }

    function invariantCapitalNeverDecreases() public view {
        assertGe(handler.capital(), handler.INITIAL_CAPITAL());
    }

    function invariantProfitAccountingMatches() public view {
        assertEq(handler.capital(), handler.INITIAL_CAPITAL() + handler.accumulatedProfit());
    }
}

// SPDX-License-Identifier: GPL-2.0-or-later
pragma solidity ^0.8.28;

import {AdvancedSettlementFixture} from "./helpers/AdvancedSettlementFixture.sol";

import {V3DutchOrder} from "uniswapx/src/lib/V3DutchOrderLib.sol";

contract ExclusiveFillerForkTest is AdvancedSettlementFixture {
    function exclusiveFixture(address filler) internal returns (Fixture memory f, uint256 startBlock) {
        f = freshFixture();

        V3DutchOrder memory order = decodeFixture(f);

        startBlock = block.number + 10;

        order.cosignerData.decayStartBlock = startBlock;

        order.cosignerData.exclusiveFiller = filler;

        order.cosignerData.exclusivityOverrideBps = 0;

        f = resignFixture(f, order);
    }

    function testExclusiveAuthorizedExecutor() public {
        (Fixture memory f,) = exclusiveFixture(address(executor));

        uint256 profit = settle(f);

        assertGe(profit, f.minimumProfit);

        assertTrue(nonceUsed(NONCE));
    }

    function testExclusiveRejectUnauthorizedExecutor() public {
        (Fixture memory f,) = exclusiveFixture(makeAddr("another-exclusive-filler"));

        assertRejectedWithoutLoss(f);
    }

    function testExclusiveAfterPeriodEnds() public {
        (Fixture memory f, uint256 startBlock) = exclusiveFixture(makeAddr("another-exclusive-filler"));

        vm.roll(startBlock + 1);

        uint256 profit = settle(f);

        assertGe(profit, f.minimumProfit);

        assertTrue(nonceUsed(NONCE));
    }

    function testExclusiveRejectedNonceRemainsUnused() public {
        (Fixture memory f, uint256 startBlock) = exclusiveFixture(makeAddr("another-exclusive-filler"));

        assertRejectedWithoutLoss(f);

        assertFalse(nonceUsed(NONCE));

        vm.roll(startBlock + 1);

        settle(f);

        assertTrue(nonceUsed(NONCE));
    }
}

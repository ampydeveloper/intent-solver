// SPDX-License-Identifier: GPL-2.0-or-later
pragma solidity ^0.8.28;

import {AdvancedSettlementFixture} from "./helpers/AdvancedSettlementFixture.sol";

import {V3DutchOrder} from "uniswapx/src/lib/V3DutchOrderLib.sol";

import {CurveBuilder} from "uniswapx/test/util/CurveBuilder.sol";

contract DutchDecayForkTest is AdvancedSettlementFixture {
    uint256 internal constant DECAY_BLOCKS = 10;

    function decayFixture()
        internal
        returns (Fixture memory f, uint256 startBlock, uint256 startOutput, uint256 reduction)
    {
        f = freshFixture();

        V3DutchOrder memory order = decodeFixture(f);

        startBlock = block.number + 5;

        startOutput = f.requiredOutput;

        reduction = startOutput / 100;

        order.cosignerData.decayStartBlock = startBlock;

        order.baseOutputs[0].curve = CurveBuilder.singlePointCurve(uint16(DECAY_BLOCKS), int256(reduction));

        order.baseOutputs[0].minAmount = startOutput - reduction;

        f = resignFixture(f, order);
    }

    function checkDecayAt(uint256 elapsed) internal {
        (Fixture memory f, uint256 startBlock, uint256 startOutput, uint256 reduction) = decayFixture();

        vm.roll(startBlock + elapsed);

        uint256 boundedElapsed = elapsed > DECAY_BLOCKS ? DECAY_BLOCKS : elapsed;

        uint256 expectedOutput = startOutput - reduction * boundedElapsed / DECAY_BLOCKS;

        f = updateRequiredOutput(f, expectedOutput);

        uint256 beforeBalance = weth.balanceOf(swapper);

        uint256 profit = settle(f);

        uint256 actualOutput = weth.balanceOf(swapper) - beforeBalance;

        // Allow one wei for interpolation rounding.

        assertApproxEqAbs(actualOutput, expectedOutput, 1);

        assertGe(profit, f.minimumProfit);

        assertTrue(nonceUsed(NONCE));

        assertAllowancesCleared();

        emit log_named_uint("Elapsed decay blocks", elapsed);

        emit log_named_uint("Expected output", expectedOutput);

        emit log_named_uint("Actual output", actualOutput);
    }

    function testDecayAtStart() public {
        checkDecayAt(0);
    }

    function testDecayAtMidpoint() public {
        checkDecayAt(5);
    }

    function testDecayAtEnd() public {
        checkDecayAt(10);
    }

    function testDecayAfterEnd() public {
        checkDecayAt(20);
    }

    function testDecayBeforeStart() public {
        (Fixture memory f, uint256 startBlock, uint256 startOutput,) = decayFixture();

        vm.roll(startBlock - 1);

        f = updateRequiredOutput(f, startOutput);

        uint256 beforeBalance = weth.balanceOf(swapper);

        settle(f);

        assertEq(weth.balanceOf(swapper) - beforeBalance, startOutput);
    }
}

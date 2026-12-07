// SPDX-License-Identifier: GPL-2.0-or-later
pragma solidity ^0.8.28;

import {AdvancedSettlementFixture} from "./helpers/AdvancedSettlementFixture.sol";

import {V3DutchOrder, V3DutchOutput} from "uniswapx/src/lib/V3DutchOrderLib.sol";

import {CurveBuilder} from "uniswapx/test/util/CurveBuilder.sol";

contract AdvancedSignedSettlementForkTest is AdvancedSettlementFixture {
    function testAdvancedInvalidCosignature() public {
        Fixture memory f = freshFixture();

        V3DutchOrder memory order = decodeFixture(f);

        order.cosignature = new bytes(65);

        f.signed.order = abi.encode(order);

        assertRejectedWithoutLoss(f);
    }

    function testAdvancedWrongCosigner() public {
        Fixture memory f = freshFixture();

        V3DutchOrder memory order = decodeFixture(f);

        uint256 wrongKey = uint256(keccak256("phase6e-wrong-cosigner"));

        bytes32 digest = keccak256(abi.encodePacked(f.orderHash, block.chainid, abi.encode(order.cosignerData)));

        (uint8 v, bytes32 r, bytes32 s) = vm.sign(wrongKey, digest);

        order.cosignature = abi.encodePacked(r, s, v);

        f.signed.order = abi.encode(order);

        assertRejectedWithoutLoss(f);
    }

    function testAdvancedModifiedCosignerData() public {
        Fixture memory f = freshFixture();

        V3DutchOrder memory order = decodeFixture(f);

        // Change signed data without resigning.

        order.cosignerData.decayStartBlock += 1;

        f.signed.order = abi.encode(order);

        assertRejectedWithoutLoss(f);
    }

    function testAdvancedModifiedSwapperOrder() public {
        Fixture memory f = freshFixture();

        V3DutchOrder memory order = decodeFixture(f);

        order.info.nonce += 1;

        // Original signatures are intentionally
        // retained to verify tampering rejection.

        f.signed.order = abi.encode(order);

        assertRejectedWithoutLoss(f);

        assertFalse(nonceUsed(NONCE + 1));
    }

    function testAdvancedMultipleRecipients() public {
        Fixture memory f = freshFixture();

        V3DutchOrder memory order = decodeFixture(f);

        address feeRecipient = makeAddr("protocol-fee-recipient");

        uint256 fee = f.requiredOutput / 100;

        uint256 userOutput = f.requiredOutput - fee;

        V3DutchOutput[] memory outputs = new V3DutchOutput[](2);

        outputs[0] = V3DutchOutput({
            token: address(weth),
            startAmount: userOutput,
            curve: CurveBuilder.emptyCurve(),
            recipient: swapper,
            minAmount: userOutput,
            adjustmentPerGweiBaseFee: 0
        });

        outputs[1] = V3DutchOutput({
            token: address(weth),
            startAmount: fee,
            curve: CurveBuilder.emptyCurve(),
            recipient: feeRecipient,
            minAmount: fee,
            adjustmentPerGweiBaseFee: 0
        });

        order.baseOutputs = outputs;

        order.cosignerData.outputAmounts = new uint256[](2);

        f = resignFixture(f, order);

        uint256 userBefore = weth.balanceOf(swapper);

        uint256 feeBefore = weth.balanceOf(feeRecipient);

        uint256 executorBefore = weth.balanceOf(address(executor));

        uint256 profit = settle(f);

        assertEq(weth.balanceOf(swapper), userBefore + userOutput);

        assertEq(weth.balanceOf(feeRecipient), feeBefore + fee);

        assertEq(weth.balanceOf(address(executor)), executorBefore + profit);

        assertGe(profit, f.minimumProfit);

        assertTrue(nonceUsed(NONCE));

        assertAllowancesCleared();
    }

    function testAdvancedRejectExecutorRecipient() public {
        Fixture memory f = freshFixture();

        V3DutchOrder memory order = decodeFixture(f);

        order.baseOutputs[0].recipient = address(executor);

        f = resignFixture(f, order);

        assertRejectedWithoutLoss(f);
    }

    function testAdvancedNonceRollbackAndRetry() public {
        Fixture memory f = freshFixture();

        uint256 originalMinimum = f.minimumProfit;

        f.minimumProfit = f.quotedOutput * 2;

        assertRejectedWithoutLoss(f);

        assertFalse(nonceUsed(NONCE));

        // Retry the same authorized signed order
        // with its original profit requirement.

        f.minimumProfit = originalMinimum;

        uint256 profit = settle(f);

        assertGe(profit, originalMinimum);

        assertTrue(nonceUsed(NONCE));

        assertAllowancesCleared();
    }
}

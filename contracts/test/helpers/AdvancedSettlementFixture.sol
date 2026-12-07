// SPDX-License-Identifier: GPL-2.0-or-later
pragma solidity ^0.8.28;

import {SignedSettlementForkTest} from "../SignedSettlementFork.t.sol";

import {V3DutchOrder, V3DutchOrderLib, V3DutchOutput} from "uniswapx/src/lib/V3DutchOrderLib.sol";

import {BaseAddresses} from "../../src/BaseAddresses.sol";

abstract contract AdvancedSettlementFixture is SignedSettlementForkTest {
    using V3DutchOrderLib for V3DutchOrder;

    function freshFixture() internal returns (Fixture memory) {
        return createFixture(block.timestamp + 600);
    }

    function decodeFixture(Fixture memory f) internal pure returns (V3DutchOrder memory) {
        return abi.decode(f.signed.order, (V3DutchOrder));
    }

    function resignFixture(Fixture memory f, V3DutchOrder memory order) internal view returns (Fixture memory) {
        f.orderHash = order.hash();

        bytes32 digest = order.cosignerDigest(f.orderHash);

        (uint8 v, bytes32 r, bytes32 s) = vm.sign(cosignerKey, digest);

        order.cosignature = abi.encodePacked(r, s, v);

        f.signed.order = abi.encode(order);

        f.signed.sig = signOrder(swapperKey, BaseAddresses.PERMIT2, order);

        return f;
    }

    function updateRequiredOutput(Fixture memory f, uint256 requiredOutput) internal pure returns (Fixture memory) {
        f.requiredOutput = requiredOutput;

        f.plan.minAmountOut = requiredOutput + f.minimumProfit;

        f.plan.routes[0].hops[0].minAmountOut = f.plan.minAmountOut;

        return f;
    }

    function assertRejectedWithoutLoss(Fixture memory f) internal {
        uint256 swapperInputBefore = usdc.balanceOf(swapper);

        uint256 swapperOutputBefore = weth.balanceOf(swapper);

        uint256 executorInputBefore = usdc.balanceOf(address(executor));

        uint256 executorOutputBefore = weth.balanceOf(address(executor));

        bool nonceBefore = nonceUsed(NONCE);

        vm.expectRevert();

        settle(f);

        assertEq(usdc.balanceOf(swapper), swapperInputBefore);

        assertEq(weth.balanceOf(swapper), swapperOutputBefore);

        assertEq(usdc.balanceOf(address(executor)), executorInputBefore);

        assertEq(weth.balanceOf(address(executor)), executorOutputBefore);

        assertEq(nonceUsed(NONCE), nonceBefore);

        assertEq(uint256(executor.settlementState()), 0);

        assertAllowancesCleared();
    }
}

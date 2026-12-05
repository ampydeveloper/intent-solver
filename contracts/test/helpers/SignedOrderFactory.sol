// SPDX-License-Identifier: GPL-2.0-or-later
pragma solidity ^0.8.28;

import {PermitSignature} from "uniswapx/test/util/PermitSignature.sol";

import {CurveBuilder} from "uniswapx/test/util/CurveBuilder.sol";

import {
    V3DutchOrder,
    V3DutchOrderLib,
    V3DutchInput,
    V3DutchOutput,
    CosignerData
} from "uniswapx/src/lib/V3DutchOrderLib.sol";

import {OrderInfo} from "uniswapx/src/base/ReactorStructs.sol";

import {IReactor} from "uniswapx/src/interfaces/IReactor.sol";

import {IValidationCallback} from "uniswapx/src/interfaces/IValidationCallback.sol";

import {ERC20} from "solmate/src/tokens/ERC20.sol";

import {IUniswapXReactor} from "../../src/interfaces/IUniswapXReactor.sol";

abstract contract SignedOrderFactory is PermitSignature {
    using V3DutchOrderLib for V3DutchOrder;

    // ========================================
    // ORDER PARAMETERS
    // ========================================

    struct OrderParameters {
        address reactor;
        address permit2;

        address tokenIn;
        address tokenOut;

        address swapper;
        address cosigner;

        uint256 amountIn;
        uint256 amountOut;

        uint256 nonce;
        uint256 deadline;

        uint256 swapperKey;
        uint256 cosignerKey;
    }

    // ========================================
    // BUILD SIGNED V3 DUTCH ORDER
    // ========================================

    function buildSignedOrder(OrderParameters memory p)
        internal
        view
        returns (IUniswapXReactor.SignedOrder memory signedOrder, bytes32 orderHash)
    {
        _validateOrderParameters(p);

        V3DutchOrder memory order = _buildOrder(p);

        // Generate the canonical UniswapX order hash.
        orderHash = order.hash();

        require(orderHash != bytes32(0), "Invalid generated order hash");

        // Sign the cosigner data using the test cosigner.
        order.cosignature = _signCosigner(order, orderHash, p.cosignerKey);

        // Generate the Permit2 witness signature
        // using the installed UniswapX test utility.
        bytes memory swapperSignature = signOrder(p.swapperKey, p.permit2, order);

        require(swapperSignature.length == 65, "Invalid swapper signature length");

        require(order.cosignature.length == 65, "Invalid cosigner signature length");

        // Cosigner data and signatures must not
        // change the canonical order hash.
        require(order.hash() == orderHash, "Order hash changed");

        signedOrder = IUniswapXReactor.SignedOrder({order: abi.encode(order), sig: swapperSignature});
    }

    // ========================================
    // CONSTRUCT V3 DUTCH ORDER
    // ========================================

    function _buildOrder(OrderParameters memory p) private view returns (V3DutchOrder memory order) {
        // Generic order information.
        order.info = OrderInfo({
            reactor: IReactor(p.reactor),
            swapper: p.swapper,
            nonce: p.nonce,
            deadline: p.deadline,
            additionalValidationContract: IValidationCallback(address(0)),
            additionalValidationData: bytes("")
        });

        order.cosigner = p.cosigner;

        // Disable base fee adjustments for
        // deterministic fork testing.
        order.startingBaseFee = block.basefee;

        // Fixed input amount without decay.
        order.baseInput = V3DutchInput({
            token: ERC20(p.tokenIn),
            startAmount: p.amountIn,
            curve: CurveBuilder.emptyCurve(),
            maxAmount: p.amountIn,
            adjustmentPerGweiBaseFee: 0
        });

        // One output token, paid directly
        // to the test swapper.
        order.baseOutputs = new V3DutchOutput[](1);

        order.baseOutputs[0] = V3DutchOutput({
            token: p.tokenOut,
            startAmount: p.amountOut,
            curve: CurveBuilder.emptyCurve(),
            recipient: p.swapper,
            minAmount: p.amountOut,
            adjustmentPerGweiBaseFee: 0
        });

        // No exclusive filler restrictions.
        // No cosigner amount overrides.
        uint256[] memory outputAmounts = new uint256[](1);

        outputAmounts[0] = p.amountOut;

        order.cosignerData = CosignerData({
            decayStartBlock: block.number,
            exclusiveFiller: address(0),
            exclusivityOverrideBps: 0,
            inputAmount: p.amountIn,
            outputAmounts: outputAmounts
        });

        order.cosignature = bytes("");
    }

    // ========================================
    // COSIGNER SIGNATURE
    // ========================================

    function _signCosigner(V3DutchOrder memory order, bytes32 orderHash, uint256 privateKey)
        private
        view
        returns (bytes memory signature)
    {
        // Use the installed UniswapX library.
        // Includes the order hash, chain ID,
        // and encoded cosigner data.
        bytes32 digest = V3DutchOrderLib.cosignerDigest(order, orderHash);

        (uint8 v, bytes32 r, bytes32 s) = vm.sign(privateKey, digest);

        signature = abi.encodePacked(r, s, v);

        require(ecrecover(digest, v, r, s) == order.cosigner, "Cosigner signature verification failed");
    }

    // ========================================
    // VALIDATE ORDER PARAMETERS
    // ========================================

    function _validateOrderParameters(OrderParameters memory p) private view {
        require(p.reactor != address(0), "Invalid reactor");

        require(p.reactor.code.length > 0, "Reactor has no code");

        require(p.permit2 != address(0), "Invalid Permit2");

        require(p.permit2.code.length > 0, "Permit2 has no code");

        require(p.tokenIn != address(0), "Invalid input token");

        require(p.tokenOut != address(0), "Invalid output token");

        require(p.tokenIn != p.tokenOut, "Identical tokens");

        require(p.tokenIn.code.length > 0, "Input token has no code");

        require(p.tokenOut.code.length > 0, "Output token has no code");

        require(p.swapper != address(0), "Invalid swapper");

        require(p.cosigner != address(0), "Invalid cosigner");

        require(p.amountIn > 0, "Invalid input amount");

        require(p.amountOut > 0, "Invalid output amount");

        require(p.deadline > block.timestamp, "Order already expired");

        require(p.swapperKey != 0, "Invalid swapper key");

        require(p.cosignerKey != 0, "Invalid cosigner key");

        require(vm.addr(p.swapperKey) == p.swapper, "Swapper key mismatch");

        require(vm.addr(p.cosignerKey) == p.cosigner, "Cosigner key mismatch");
    }
}

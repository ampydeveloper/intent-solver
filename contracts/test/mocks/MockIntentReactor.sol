// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";

import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";

import {IUniswapXReactor, IUniswapXCallback} from "../../src/interfaces/IUniswapXReactor.sol";

contract MockIntentReactor is IUniswapXReactor {
    using SafeERC20 for IERC20;

    enum Mode {
        NORMAL,
        SKIP_CALLBACK,
        DOUBLE_CALLBACK,
        MODIFY_CALLBACK,
        UNDERFUND_INPUT,
        SKIP_SETTLEMENT
    }

    Mode public mode;

    mapping(bytes32 => bool) public usedOrders;

    mapping(bytes32 => bool) public authorizedOrders;

    function setMode(Mode newMode) external {
        mode = newMode;
    }

    // Mock authorization only.
    // This does not implement Permit2.
    function authorizeOrder(bytes calldata encodedOrder) external {
        ResolvedOrder memory order = abi.decode(encodedOrder, (ResolvedOrder));

        require(msg.sender == order.info.swapper, "Unauthorized mock order");

        authorizedOrders[keccak256(encodedOrder)] = true;
    }

    function executeWithCallback(SignedOrder calldata signedOrder, bytes calldata callbackData)
        external
        payable
        override
    {
        ResolvedOrder memory order = abi.decode(signedOrder.order, (ResolvedOrder));

        require(authorizedOrders[keccak256(signedOrder.order)], "Mock order not authorized");

        require(order.info.reactor == address(this), "Wrong mock reactor");

        require(block.timestamp <= order.info.deadline, "Mock order expired");

        require(!usedOrders[order.hash], "Mock order already used");

        usedOrders[order.hash] = true;

        uint256 amount = order.input.amount;

        if (mode == Mode.UNDERFUND_INPUT) {
            amount -= 1;
        }

        IERC20(order.input.token).safeTransferFrom(order.info.swapper, msg.sender, amount);

        ResolvedOrder[] memory orders = new ResolvedOrder[](1);

        orders[0] = order;

        if (mode != Mode.SKIP_CALLBACK) {
            bytes memory data = callbackData;

            if (mode == Mode.MODIFY_CALLBACK) {
                data = abi.encodePacked(callbackData, bytes1(0x01));
            }

            IUniswapXCallback(msg.sender).reactorCallback(orders, data);

            if (mode == Mode.DOUBLE_CALLBACK) {
                IUniswapXCallback(msg.sender).reactorCallback(orders, data);
            }
        }

        if (mode == Mode.SKIP_SETTLEMENT) {
            return;
        }

        if (mode == Mode.SKIP_CALLBACK) {
            return;
        }

        for (uint256 i = 0; i < order.outputs.length; ++i) {
            OutputToken memory output = order.outputs[i];

            IERC20(output.token).safeTransferFrom(msg.sender, output.recipient, output.amount);
        }
    }
}

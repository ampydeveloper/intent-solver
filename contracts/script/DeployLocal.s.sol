// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {Script} from "forge-std/Script.sol";

import {console2} from "forge-std/console2.sol";

import {AtomicIntentExecutor} from "../src/AtomicIntentExecutor.sol";

import {BaseAddresses} from "../src/BaseAddresses.sol";

contract DeployLocal is Script {
    // Public Anvil development account key.
    // NEVER use this key on a public network.

    uint256 internal constant ANVIL_KEY = 0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80;

    function run() external returns (AtomicIntentExecutor executor) {
        require(block.chainid == 8453, "Incorrect chain");

        require(vm.envBool("LOCAL_DEPLOYMENT_CONFIRMED"), "Local deployment not confirmed");

        require(BaseAddresses.UNISWAPX_REACTOR.code.length > 0, "Missing reactor");

        vm.startBroadcast(ANVIL_KEY);

        executor = new AtomicIntentExecutor(
            BaseAddresses.UNISWAPX_REACTOR,
            BaseAddresses.UNISWAP_ROUTER,
            BaseAddresses.AERODROME_ROUTER,
            BaseAddresses.AERODROME_FACTORY
        );

        executor.setAllowedToken(BaseAddresses.USDC, true);

        executor.setAllowedToken(BaseAddresses.WETH, true);

        executor.setAllowedToken(BaseAddresses.AERO, true);

        vm.stopBroadcast();

        console2.log("Atomic executor:", address(executor));

        console2.log("Owner:", executor.owner());

        console2.log("Reactor:", executor.REACTOR());
    }
}

// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {Test} from "forge-std/Test.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";

import {BaseAddresses} from "../src/BaseAddresses.sol";
import {ExecutionTypes} from "../src/ExecutionTypes.sol";

import {ArbitrageSimulationHarness} from "./helpers/ArbitrageSimulationHarness.sol";

contract HistoricalArbitrageReplayTest is Test {
    function testHistoricalReplay() public {
        // Allow the ordinary regression suite to run
        // without requiring a prepared execution plan.
        if (!vm.envOr("HISTORICAL_REPLAY_ENABLED", false)) {
            vm.skip(true);
            return;
        }

        require(
            keccak256(bytes(vm.envString("EXECUTION_MODE"))) == keccak256(bytes("simulation")), "Simulation required"
        );

        require(!vm.envBool("ENABLE_AUTO_EXECUTION"), "Auto execution prohibited");

        require(!vm.envBool("ENABLE_FLASH_LOANS"), "Flash loans prohibited");

        uint256 forkBlock = vm.envUint("BASE_FORK_BLOCK");

        vm.createSelectFork(vm.envString("BASE_RPC_URL"), forkBlock);

        assertEq(block.chainid, 8453);
        assertEq(block.number, forkBlock);

        (ExecutionTypes.SwapHop[] memory hops, uint256 amountIn, uint256 expectedOutput, uint256 deadline) =
            abi.decode(vm.envBytes("HISTORICAL_PLAN_DATA"), (ExecutionTypes.SwapHop[], uint256, uint256, uint256));

        require(hops.length >= 2 && hops.length <= 3, "Invalid hop count");

        require(amountIn > 0 && amountIn <= 10000e6, "Invalid capital");

        address base = BaseAddresses.USDC;

        require(hops[0].tokenIn == base, "Invalid starting token");

        require(hops[hops.length - 1].tokenOut == base, "Invalid ending token");

        ArbitrageSimulationHarness executor = new ArbitrageSimulationHarness(
            BaseAddresses.UNISWAP_ROUTER, BaseAddresses.AERODROME_ROUTER, BaseAddresses.AERODROME_FACTORY
        );

        executor.allowToken(base);

        for (uint256 i; i < hops.length; ++i) {
            executor.allowToken(hops[i].tokenIn);
            executor.allowToken(hops[i].tokenOut);
        }

        deal(base, address(executor), amountIn);

        uint256 beforeBalance = IERC20(base).balanceOf(address(executor));

        uint256[] memory intermediateBalances = new uint256[](hops.length - 1);

        for (uint256 i; i < hops.length - 1; ++i) {
            intermediateBalances[i] = IERC20(hops[i].tokenOut).balanceOf(address(executor));
        }

        uint256 gasBefore = gasleft();

        (uint256 actualOutput, int256 gross) = executor.simulateCycle(hops, amountIn, deadline);

        uint256 measuredGas = gasBefore - gasleft();

        uint256 afterBalance = IERC20(base).balanceOf(address(executor));

        assertEq(afterBalance, beforeBalance - amountIn + actualOutput);

        assertEq(gross, int256(actualOutput) - int256(amountIn));

        for (uint256 i; i < hops.length - 1; ++i) {
            assertEq(IERC20(hops[i].tokenOut).balanceOf(address(executor)), intermediateBalances[i]);
        }

        emit log_named_uint("REPLAY_BLOCK", forkBlock);

        emit log_named_uint("REPLAY_INPUT", amountIn);

        emit log_named_uint("REPLAY_EXPECTED_OUTPUT", expectedOutput);

        emit log_named_uint("REPLAY_ACTUAL_OUTPUT", actualOutput);

        emit log_named_int("REPLAY_GROSS", gross);

        emit log_named_uint("REPLAY_CALL_GAS", measuredGas);
    }
}

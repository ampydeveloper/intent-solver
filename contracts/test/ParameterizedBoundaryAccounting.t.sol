// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {Test} from "forge-std/Test.sol";
import {Math} from "@openzeppelin/contracts/utils/math/Math.sol";

contract ParameterizedBoundaryAccountingTest is Test {
    uint256 constant BPS = 10_000;
    uint256 constant SLIPPAGE_BPS = 50;

    function minimumOutput(uint256 expected) internal pure returns (uint256) {
        return expected - Math.mulDiv(expected, SLIPPAGE_BPS, BPS);
    }

    function validAccounting(
        uint256 expectedInput,
        uint256 actualInput,
        uint256 reportedOutput,
        uint256 actualOutput,
        uint256 minimum
    ) internal pure returns (bool) {
        return expectedInput > 0 && minimum > 0 && actualInput == expectedInput && actualOutput == reportedOutput
            && actualOutput >= minimum;
    }

    function testExactAccounting() public pure {
        assertTrue(validAccounting(1_000_000, 1_000_000, 999_000, 999_000, 995_000));
    }

    function testMinimumBoundary() public pure {
        assertEq(minimumOutput(1_000_000), 995_000);
    }

    function testMaximumIntegerBoundary() public pure {
        uint256 maximum = type(uint256).max;

        assertGt(minimumOutput(maximum), 0);
        assertLe(minimumOutput(maximum), maximum);
    }

    function testFuzzMinimumNeverExceedsExpected(uint256 expected) public pure {
        assertLe(minimumOutput(expected), expected);
    }

    function testFuzzMinimumPositive(uint256 rawExpected) public pure {
        uint256 expected = bound(rawExpected, 1, type(uint256).max);

        assertGt(minimumOutput(expected), 0);
    }

    function testFuzzExactAccounting(uint128 rawInput, uint128 rawOutput) public pure {
        uint256 input = uint256(rawInput) + 1;
        uint256 output = uint256(rawOutput) + 1;

        assertTrue(validAccounting(input, input, output, output, minimumOutput(output)));
    }

    function testFuzzZeroMinimumRejected(uint128 rawInput, uint128 rawOutput) public pure {
        uint256 input = uint256(rawInput) + 1;
        uint256 output = uint256(rawOutput) + 1;

        assertFalse(validAccounting(input, input, output, output, 0));
    }

    function testFuzzZeroInputRejected(uint128 rawOutput) public pure {
        uint256 output = uint256(rawOutput) + 1;

        assertFalse(validAccounting(0, 0, output, output, minimumOutput(output)));
    }
}

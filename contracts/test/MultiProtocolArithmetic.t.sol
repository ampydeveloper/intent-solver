// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {Test} from "forge-std/Test.sol";

import {Math} from "@openzeppelin/contracts/utils/math/Math.sol";

contract MultiProtocolArithmeticTest is Test {
    uint256 internal constant BPS = 10000;

    uint256 internal constant SLIPPAGE_BPS = 50;

    function minimumOutput(uint256 expected) internal pure returns (uint256) {
        return expected - Math.mulDiv(expected, SLIPPAGE_BPS, BPS);
    }

    function testMinimumOutputOneUSDC() public pure {
        assertEq(minimumOutput(1_000000), 995000);
    }

    function testMinimumOutputMaximumCapital() public pure {
        assertEq(minimumOutput(10_000_000000), 9_950_000000);
    }

    function testMinimumOutputOneUnit() public pure {
        assertEq(minimumOutput(1), 1);
    }

    function testMinimumOutputZero() public pure {
        assertEq(minimumOutput(0), 0);
    }

    function testMinimumOutputRounding() public pure {
        assertEq(minimumOutput(199), 199);

        assertEq(minimumOutput(200), 199);

        assertEq(minimumOutput(201), 200);
    }

    function testMaximumSignedInteger() public pure {
        uint256 amount = uint256(type(int256).max);

        uint256 result = minimumOutput(amount);

        assertGt(result, 0);

        assertLt(result, amount);

        assertEq(amount - result, amount / 200);
    }

    function testMaximumUnsignedInteger() public pure {
        uint256 amount = type(uint256).max;

        uint256 result = minimumOutput(amount);

        assertGt(result, 0);

        assertLt(result, amount);

        assertEq(amount - result, amount / 200);
    }

    function testFuzzMatchesLegacyCalculation(uint128 expected) public pure {
        uint256 amount = uint256(expected);

        uint256 legacy = amount - amount * SLIPPAGE_BPS / BPS;

        assertEq(minimumOutput(amount), legacy);
    }

    function testFuzzNeverOverflows(uint256 expected) public pure {
        uint256 result = minimumOutput(expected);

        assertLe(result, expected);

        assertEq(expected - result, expected / 200);
    }

    function testFuzzPositiveOutput(uint256 expected) public pure {
        vm.assume(expected > 0);

        assertGt(minimumOutput(expected), 0);
    }

    function testFuzzMonotonicOutput(uint256 a, uint256 b) public pure {
        if (a <= b) {
            assertLe(minimumOutput(a), minimumOutput(b));
        } else {
            assertGe(minimumOutput(a), minimumOutput(b));
        }
    }
}

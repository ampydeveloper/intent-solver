// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {Test} from "forge-std/Test.sol";

import {FlashLoanReceiver} from "../src/FlashLoanReceiver.sol";

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";

interface IAavePremium {
    function FLASHLOAN_PREMIUM_TOTAL() external view returns (uint128);
}

contract FlashLoanReceiverTest is Test {
    // Aave V3 Base Pool Addresses Provider
    address constant PROVIDER = 0xe20fCBdBfFC4Dd138cE8b2E6FBb6CB49777ad64D;

    // Base USDC
    address constant USDC = 0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913;

    // Base WETH
    address constant WETH = 0x4200000000000000000000000000000000000006;

    FlashLoanReceiver public receiver;

    // Initialize local Base fork
    function setUp() public {
        vm.createSelectFork(vm.envString("BASE_RPC_URL"), vm.envUint("BASE_FORK_BLOCK"));

        assertEq(block.chainid, 8453);

        assertEq(block.chainid, 8453, "Incorrect blockchain network");

        receiver = new FlashLoanReceiver(PROVIDER);

        receiver.setAllowedAsset(USDC, true);

        receiver.setAllowedAsset(WETH, true);
    }

    // Retrieve current Aave premium
    function getPremium(uint256 amount) internal view returns (uint256) {
        uint256 bps = IAavePremium(receiver.POOL()).FLASHLOAN_PREMIUM_TOTAL();

        return (amount * bps + 5000) / 10000;
    }

    // Common flash loan testing function
    function executeLoanTest(address asset, uint256 amount, uint256 extraFunding) internal {
        uint256 premium = getPremium(amount);

        uint256 initialFunding = premium + extraFunding;

        // Simulated token funding on local fork
        deal(asset, address(receiver), initialFunding);

        uint256 initialBalance = IERC20(asset).balanceOf(address(receiver));

        // Request loan
        receiver.requestFlashLoan(asset, amount, premium);

        uint256 finalBalance = IERC20(asset).balanceOf(address(receiver));

        // Only premium should be consumed
        assertEq(finalBalance, initialBalance - premium, "Incorrect final balance");

        // No remaining Pool allowance
        assertEq(IERC20(asset).allowance(address(receiver), receiver.POOL()), 0, "Remaining allowance");

        emit log_named_address("Asset", asset);

        emit log_named_uint("Borrowed amount", amount);

        emit log_named_uint("Flash loan premium", premium);

        emit log_named_uint("Total repayment", amount + premium);

        emit log_named_uint("Final contract balance", finalBalance);
    }

    // TEST 1: Verify Aave Pool connectivity
    function testAavePoolConnection() public view {
        address pool = receiver.POOL();

        assertTrue(pool != address(0), "Invalid Pool address");

        assertTrue(pool.code.length > 0, "Pool contract not found");
    }

    // TEST 2: Borrow 100 USDC
    function testFlashLoan100USDC() public {
        executeLoanTest(USDC, 100e6, 10e6);
    }

    // TEST 3: Borrow 1,000 USDC
    function testFlashLoan1000USDC() public {
        executeLoanTest(USDC, 1000e6, 10e6);
    }

    // TEST 4: Borrow 10,000 USDC
    function testFlashLoan10000USDC() public {
        executeLoanTest(USDC, 10000e6, 20e6);
    }

    // TEST 5: Borrow 1 WETH
    function testFlashLoan1WETH() public {
        executeLoanTest(WETH, 1 ether, 0.01 ether);
    }

    // TEST 6: Reject unauthorized loan request
    function testUnauthorizedLoan() public {
        address stranger = makeAddr("stranger");

        vm.expectRevert(abi.encodeWithSignature("OwnableUnauthorizedAccount(address)", stranger));

        vm.prank(stranger);

        receiver.requestFlashLoan(USDC, 1000e6, 1e6);
    }

    // TEST 7: Reject unexpected callback
    function testUnexpectedCallback() public {
        vm.expectRevert(bytes("No active loan"));

        receiver.executeOperation(USDC, 1000e6, 500000, address(receiver), bytes(""));
    }

    // TEST 8: Reject unsupported assets
    function testUnsupportedAsset() public {
        vm.expectRevert(bytes("Asset not allowed"));

        receiver.requestFlashLoan(address(0x1234), 1000e6, 1e6);
    }

    // TEST 9: Reject zero loan amount
    function testZeroLoanAmount() public {
        vm.expectRevert(bytes("Invalid amount"));

        receiver.requestFlashLoan(USDC, 0, 0);
    }

    // TEST 10: Reject insufficient premium funding
    function testInsufficientFunding() public {
        vm.expectRevert(bytes("Insufficient premium funding"));

        receiver.requestFlashLoan(USDC, 1000e6, 1e6);
    }

    // TEST 11: Reject premium above configured limit
    function testPremiumLimit() public {
        uint256 amount = 1000e6;

        uint256 premium = getPremium(amount);

        if (premium == 0) {
            vm.skip(true);
            return;
        }

        deal(USDC, address(receiver), premium + 10e6);

        vm.expectRevert();

        receiver.requestFlashLoan(USDC, amount, premium - 1);
    }

    // TEST 12: Owner can withdraw tokens
    function testOwnerWithdrawal() public {
        uint256 amount = 100e6;

        deal(USDC, address(receiver), amount);

        uint256 ownerBalanceBefore = IERC20(USDC).balanceOf(address(this));

        receiver.withdrawToken(USDC, amount);

        assertEq(IERC20(USDC).balanceOf(address(receiver)), 0);

        assertEq(IERC20(USDC).balanceOf(address(this)), ownerBalanceBefore + amount);
    }

    // TEST 13: Reject unauthorized withdrawal
    function testUnauthorizedWithdrawal() public {
        address stranger = makeAddr("stranger");

        deal(USDC, address(receiver), 100e6);

        vm.expectRevert(abi.encodeWithSignature("OwnableUnauthorizedAccount(address)", stranger));

        vm.prank(stranger);

        receiver.withdrawToken(USDC, 100e6);
    }

    // TEST 14: Disable borrowing asset
    function testDisableAsset() public {
        receiver.setAllowedAsset(USDC, false);

        assertFalse(receiver.allowedAssets(USDC));

        vm.expectRevert(bytes("Asset not allowed"));

        receiver.requestFlashLoan(USDC, 1000e6, 1e6);
    }

    // TEST 15: Multiple sequential flash loans
    function testMultipleFlashLoans() public {
        executeLoanTest(USDC, 1000e6, 10e6);

        executeLoanTest(USDC, 5000e6, 10e6);
    }

    function testZeroAssetAddress() public {
        vm.expectRevert(bytes("Invalid asset address"));

        receiver.requestFlashLoan(address(0), 1000e6, 1e6);
    }
}

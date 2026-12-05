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

    // =========================================================
    //                         SETUP
    // =========================================================

    function setUp() public {
        string memory rpcUrl = vm.envString("BASE_RPC_URL");

        uint256 forkBlock = vm.envOr("BASE_FORK_BLOCK", uint256(0));

        if (forkBlock == 0) {
            vm.createSelectFork(rpcUrl);
        } else {
            vm.createSelectFork(rpcUrl, forkBlock);
        }

        assertEq(block.chainid, 8453, "Incorrect blockchain network");

        receiver = new FlashLoanReceiver(PROVIDER);

        receiver.setAllowedAsset(USDC, true);
        receiver.setAllowedAsset(WETH, true);
    }

    // =========================================================
    //                      HELPER FUNCTIONS
    // =========================================================

    function getPremium(uint256 amount) internal view returns (uint256) {
        uint256 bps = IAavePremium(receiver.POOL()).FLASHLOAN_PREMIUM_TOTAL();

        return (amount * bps + 5000) / 10000;
    }

    function executeLoanTest(address asset, uint256 amount, uint256 extraFunding) internal {
        uint256 premium = getPremium(amount);

        uint256 initialFunding = premium + extraFunding;

        // Simulated funding on local fork only.
        deal(asset, address(receiver), initialFunding);

        uint256 initialBalance = IERC20(asset).balanceOf(address(receiver));

        receiver.requestFlashLoan(asset, amount, premium);

        uint256 finalBalance = IERC20(asset).balanceOf(address(receiver));

        assertEq(finalBalance, initialBalance - premium, "Incorrect final balance");

        assertEq(IERC20(asset).allowance(address(receiver), receiver.POOL()), 0, "Remaining allowance");

        emit log_named_address("Asset", asset);
        emit log_named_uint("Borrowed amount", amount);
        emit log_named_uint("Flash loan premium", premium);

        emit log_named_uint("Total repayment", amount + premium);

        emit log_named_uint("Final contract balance", finalBalance);
    }

    // =========================================================
    //                  FLASH LOAN INTEGRATION TESTS
    // =========================================================

    // TEST 1
    function testAavePoolConnection() public view {
        address pool = receiver.POOL();

        assertTrue(pool != address(0), "Invalid Pool address");

        assertTrue(pool.code.length > 0, "Pool contract not found");
    }

    // TEST 2
    function testFlashLoan100USDC() public {
        executeLoanTest(USDC, 100e6, 10e6);
    }

    // TEST 3
    function testFlashLoan1000USDC() public {
        executeLoanTest(USDC, 1000e6, 10e6);
    }

    // TEST 4
    function testFlashLoan10000USDC() public {
        executeLoanTest(USDC, 10000e6, 20e6);
    }

    // TEST 5
    function testFlashLoan1WETH() public {
        executeLoanTest(WETH, 1 ether, 0.01 ether);
    }

    // =========================================================
    //                     SECURITY TESTS
    // =========================================================

    // TEST 6
    function testUnauthorizedLoan() public {
        address stranger = makeAddr("stranger");

        vm.expectRevert(abi.encodeWithSignature("OwnableUnauthorizedAccount(address)", stranger));

        vm.prank(stranger);

        receiver.requestFlashLoan(USDC, 1000e6, 1e6);
    }

    // TEST 7
    function testUnexpectedCallback() public {
        vm.expectRevert(bytes("No active loan"));

        receiver.executeOperation(USDC, 1000e6, 500000, address(receiver), bytes(""));
    }

    // TEST 8
    function testUnsupportedAsset() public {
        vm.expectRevert(bytes("Asset not allowed"));

        receiver.requestFlashLoan(address(0x1234), 1000e6, 1e6);
    }

    // TEST 9
    function testZeroLoanAmount() public {
        vm.expectRevert(bytes("Invalid amount"));

        receiver.requestFlashLoan(USDC, 0, 0);
    }

    // TEST 10
    function testInsufficientFunding() public {
        vm.expectRevert(bytes("Insufficient premium funding"));

        receiver.requestFlashLoan(USDC, 1000e6, 1e6);
    }

    // TEST 11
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

    // TEST 12
    function testOwnerWithdrawal() public {
        uint256 amount = 100e6;

        deal(USDC, address(receiver), amount);

        uint256 ownerBalanceBefore = IERC20(USDC).balanceOf(address(this));

        receiver.withdrawToken(USDC, amount);

        assertEq(IERC20(USDC).balanceOf(address(receiver)), 0);

        assertEq(IERC20(USDC).balanceOf(address(this)), ownerBalanceBefore + amount);
    }

    // TEST 13
    function testUnauthorizedWithdrawal() public {
        address stranger = makeAddr("stranger");

        deal(USDC, address(receiver), 100e6);

        vm.expectRevert(abi.encodeWithSignature("OwnableUnauthorizedAccount(address)", stranger));

        vm.prank(stranger);

        receiver.withdrawToken(USDC, 100e6);
    }

    // TEST 14
    function testDisableAsset() public {
        receiver.setAllowedAsset(USDC, false);

        assertFalse(receiver.allowedAssets(USDC));

        vm.expectRevert(bytes("Asset not allowed"));

        receiver.requestFlashLoan(USDC, 1000e6, 1e6);
    }

    // TEST 15
    function testMultipleFlashLoans() public {
        executeLoanTest(USDC, 1000e6, 10e6);

        executeLoanTest(USDC, 5000e6, 10e6);
    }

    // TEST 16
    function testZeroAssetAddress() public {
        vm.expectRevert(bytes("Invalid asset address"));

        receiver.requestFlashLoan(address(0), 1000e6, 1e6);
    }

    // TEST 17
    function testZeroAddressAssetPermission() public {
        vm.expectRevert(bytes("Invalid asset"));

        receiver.setAllowedAsset(address(0), true);
    }

    // TEST 18
    function testZeroAddressWithdrawal() public {
        vm.expectRevert(bytes("Invalid asset address"));

        receiver.withdrawToken(address(0), 100e6);
    }

    // TEST 19
    function testUnauthorizedAssetPermission() public {
        address stranger = makeAddr("stranger");

        vm.expectRevert(abi.encodeWithSignature("OwnableUnauthorizedAccount(address)", stranger));

        vm.prank(stranger);

        receiver.setAllowedAsset(USDC, false);
    }

    // TEST 20
    function testPoolCallbackWithoutActiveLoan() public {
        address pool = receiver.POOL();

        vm.expectRevert(bytes("No active loan"));

        vm.prank(pool);

        receiver.executeOperation(USDC, 1000e6, 500000, address(receiver), bytes(""));
    }

    // TEST 21
    function testRepeatedCallbackAfterRepayment() public {
        uint256 amount = 1000e6;
        uint256 premium = getPremium(amount);

        deal(USDC, address(receiver), premium + 10e6);

        receiver.requestFlashLoan(USDC, amount, premium);

        address pool = receiver.POOL();

        vm.expectRevert(bytes("No active loan"));

        vm.prank(pool);

        receiver.executeOperation(USDC, amount, premium, address(receiver), bytes(""));
    }

    // TEST 22
    function testPremiumFundingProtection() public {
        uint256 amount = 1000e6;
        uint256 premium = getPremium(amount);
        uint256 funding = premium + 20e6;

        deal(USDC, address(receiver), funding);

        receiver.requestFlashLoan(USDC, amount, premium);

        assertEq(IERC20(USDC).balanceOf(address(receiver)), funding - premium, "Unexpected balance loss");

        assertEq(IERC20(USDC).allowance(address(receiver), receiver.POOL()), 0, "Unexpected remaining allowance");
    }
}

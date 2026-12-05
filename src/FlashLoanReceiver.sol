// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

interface IPoolAddressesProvider {
    function getPool() external view returns (address);
}

interface IAavePool {
    function flashLoanSimple(
        address receiverAddress,
        address asset,
        uint256 amount,
        bytes calldata params,
        uint16 referralCode
    ) external;
}

contract FlashLoanReceiver is Ownable, ReentrancyGuard {
    using SafeERC20 for IERC20;

    // Aave Pool Addresses Provider
    IPoolAddressesProvider public immutable ADDRESSES_PROVIDER;

    // Allowed borrowing assets
    mapping(address => bool) public allowedAssets;

    // Temporary flash loan state
    bool private loanActive;
    address private expectedPool;
    address private expectedAsset;
    uint256 private expectedAmount;
    uint256 private maximumPremium;
    uint256 private startingBalance;

    // Events
    event FlashLoanRequested(address indexed asset, uint256 amount);

    event FlashLoanRepaid(address indexed asset, uint256 amount, uint256 premium);

    event AssetPermissionUpdated(address indexed asset, bool allowed);

    event TokenWithdrawn(address indexed asset, uint256 amount);

    // Constructor
    constructor(address provider) Ownable(msg.sender) {
        require(provider != address(0), "Invalid provider");
        require(provider.code.length > 0, "Invalid provider");

        ADDRESSES_PROVIDER = IPoolAddressesProvider(provider);
    }

    // Retrieve current Aave Pool address
    function POOL() public view returns (address) {
        return ADDRESSES_PROVIDER.getPool();
    }

    // Enable or disable borrowing assets
    function setAllowedAsset(address asset, bool allowed) external nonReentrant onlyOwner {
        require(!loanActive, "Loan active");
        require(asset != address(0), "Invalid asset");
        require(asset.code.length > 0, "Invalid asset");

        allowedAssets[asset] = allowed;

        emit AssetPermissionUpdated(asset, allowed);
    }

    // Request a flash loan
    function requestFlashLoan(address asset, uint256 amount, uint256 maxPremium) external nonReentrant onlyOwner {
        require(asset != address(0), "Invalid asset address");
        require(allowedAssets[asset], "Asset not allowed");
        require(amount > 0, "Invalid amount");
        require(!loanActive, "Loan already active");

        address pool = POOL();

        require(pool != address(0), "Invalid Pool");
        require(pool.code.length > 0, "Invalid Pool");

        uint256 balanceBefore = IERC20(asset).balanceOf(address(this));

        require(balanceBefore >= maxPremium, "Insufficient premium funding");

        // Establish authenticated callback state
        expectedPool = pool;
        expectedAsset = asset;
        expectedAmount = amount;
        maximumPremium = maxPremium;
        startingBalance = balanceBefore;

        loanActive = true;

        emit FlashLoanRequested(asset, amount);

        // Aave invokes executeOperation synchronously.
        IAavePool(pool).flashLoanSimple(address(this), asset, amount, bytes(""), 0);

        // Ensure the callback completed successfully.
        require(!loanActive, "Callback not completed");

        // Remove any remaining repayment allowance.
        IERC20(asset).forceApprove(pool, 0);

        // Ensure no more than the permitted premium was lost.
        require(IERC20(asset).balanceOf(address(this)) >= balanceBefore - maxPremium, "Excessive balance loss");
    }

    // Aave flash loan callback
    function executeOperation(address asset, uint256 amount, uint256 premium, address initiator, bytes calldata params)
        external
        returns (bool)
    {
        require(loanActive, "No active loan");

        require(msg.sender == expectedPool, "Unauthorized Pool");

        require(initiator == address(this), "Invalid initiator");

        require(asset == expectedAsset, "Unexpected asset");

        require(amount == expectedAmount, "Unexpected amount");

        require(premium <= maximumPremium, "Premium exceeds limit");

        require(params.length == 0, "Unexpected parameters");

        // Cache required values before clearing storage.
        address pool = expectedPool;
        uint256 balanceBefore = startingBalance;
        uint256 repayment = amount + premium;

        // Consume the callback before token interactions.
        loanActive = false;

        delete expectedPool;
        delete expectedAsset;
        delete expectedAmount;
        delete maximumPremium;
        delete startingBalance;

        uint256 balance = IERC20(asset).balanceOf(address(this));

        require(balance >= balanceBefore + amount, "Unexpected received balance");

        /*
         * Future execution integration:
         *
         * Authorized intent settlement
         * DEX swap execution
         * Multi-hop routing
         * Split-order routing
         * Minimum profit verification
         *
         * Currently this contract supports borrowing
         * and repayment only.
         */

        require(balance >= repayment, "Insufficient repayment");

        // Approve Aave to collect principal plus premium.
        IERC20(asset).forceApprove(pool, repayment);

        emit FlashLoanRepaid(asset, amount, premium);

        return true;
    }

    // Retrieve contract token balance
    function getTokenBalance(address asset) external view returns (uint256) {
        require(asset != address(0), "Invalid asset address");

        return IERC20(asset).balanceOf(address(this));
    }

    // Withdraw tokens to contract owner
    function withdrawToken(address asset, uint256 amount) external nonReentrant onlyOwner {
        require(!loanActive, "Loan active");
        require(asset != address(0), "Invalid asset address");

        IERC20(asset).safeTransfer(owner(), amount);

        emit TokenWithdrawn(asset, amount);
    }
}

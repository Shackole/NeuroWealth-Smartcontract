# NeuroWealth Vault Error Message Style Guide

> **Full error-code reference**: [`docs/ERROR_CODES.md`](docs/ERROR_CODES.md)
> contains every `VaultError` variant with its numeric code, category
> (User / Agent / Owner / System), description, trigger conditions, and
> resolution steps, plus a copy-ready TypeScript `VAULT_ERROR_MAP` for
> frontend consumers (Issue #13).

This document defines the standardized error codes and legacy wording for
failures in the NeuroWealth Vault contract.

## Error Message Philosophy

Error messages should be:
- **Clear**: Users and developers should understand what went wrong
- **Consistent**: Same concepts use the same wording throughout
- **Concise**: Short but descriptive, avoiding unnecessary words
- **Actionable**: When possible, indicate what can be done to fix the issue

## Contract Error Format

Contract failures should use the central `VaultError` enum in
[`VaultError`](neurowealth-vault/contracts/vault/src/lib.rs#L185) and fail with Soroban contract errors, for example:

```rust
panic_with_error!(&env, VaultError::AmountMustBePositive);
```

Tests for these failures should assert the emitted contract error code, for
example:

```rust
#[should_panic(expected = "Error(Contract, #37)")]
```

## Legacy Message Format

All error messages follow this pattern:
```
vault: <category> <description>
```

Where:
- `vault:` - Prefix indicating the error source
- `<category>` - Error category (e.g., "amount", "auth", "state")
- `<description>` - Brief, specific description

## Contract Error Codes

First confirm the vault emitted the error. Token and protocol contracts can
use the same numbers. Match the deployed revision and entrypoint before
choosing an action. Each number links to its Rust definition.

The source assigns **77–79** twice. Use the operation and diagnostics to
distinguish the two rows for each number. If uncertain, report the contract
ID, method, code and transaction hash instead of retrying automatically.

[Associated constants](neurowealth-vault/contracts/vault/src/lib.rs#L335-L352)
such as `NegativeMin` and `MinimumDepositTooLow` resolve to 47.
The current enum has no distinct codes 1–3, 26–27, 51–61 or 83.
Preserve unknown codes for investigation.

| Code | Variant | Caller action |
| ---: | --- | --- |
| [4](neurowealth-vault/contracts/vault/src/lib.rs#L187) | `AlreadyInitialized` | Read the existing configuration and skip initialization. |
| [5](neurowealth-vault/contracts/vault/src/lib.rs#L189) | `UnauthorizedDeployer` | Use the designated deployer. |
| [6](neurowealth-vault/contracts/vault/src/lib.rs#L191) | `SharesToMintMustBePositive` | Preview a larger deposit that mints at least one unit. |
| [7](neurowealth-vault/contracts/vault/src/lib.rs#L193) | `InsufficientLiquidity` | Reduce the withdrawal or wait for liquidity. |
| [8](neurowealth-vault/contracts/vault/src/lib.rs#L195) | `InsufficientShares` | Refresh the holder balance and request fewer shares. |
| [9](neurowealth-vault/contracts/vault/src/lib.rs#L197) | `NoAssetsToWithdraw` | Check asset totals before redeeming. |
| [10](neurowealth-vault/contracts/vault/src/lib.rs#L199) | `SharesToBurnMustBePositive` | Preview a positive withdrawal. |
| [11](neurowealth-vault/contracts/vault/src/lib.rs#L201) | `InsufficientSharesForAmount` | Reduce the amount to the redeemable balance. |
| [12](neurowealth-vault/contracts/vault/src/lib.rs#L203) | `NoSharesToWithdraw` | Check the signing account and its shares. |
| [13](neurowealth-vault/contracts/vault/src/lib.rs#L205) | `NoLiquidityAvailable` | Wait for liquidity to return. |
| [14](neurowealth-vault/contracts/vault/src/lib.rs#L207) | `NoAssetsToReturn` | Check the asset value of the position. |
| [15](neurowealth-vault/contracts/vault/src/lib.rs#L209) | `NoSharesToBurn` | Refresh redeemable shares before retrying. |
| [16](neurowealth-vault/contracts/vault/src/lib.rs#L211) | `MinOutMustBeNonNegative` | Set a nonnegative output floor. |
| [17](neurowealth-vault/contracts/vault/src/lib.rs#L213) | `UnsupportedProtocol` | Choose a supported protocol. |
| [18](neurowealth-vault/contracts/vault/src/lib.rs#L215) | `BlendPoolNotConfigured` | Ask the owner to configure Blend. |
| [19](neurowealth-vault/contracts/vault/src/lib.rs#L217) | `OnlyOwnerCanPause` | Use the owner account to pause. |
| [20](neurowealth-vault/contracts/vault/src/lib.rs#L219) | `OnlyOwnerCanUnpause` | Use the owner account to resume. |
| [21](neurowealth-vault/contracts/vault/src/lib.rs#L221) | `NotPaused` | Refresh pause state and skip redundant unpause. |
| [22](neurowealth-vault/contracts/vault/src/lib.rs#L223) | `OnlyOwnerCanEmergencyPause` | Request emergency pause from the owner. |
| [23](neurowealth-vault/contracts/vault/src/lib.rs#L225) | `TvlCapCannotBeNegative` | Set a nonnegative TVL cap. |
| [24](neurowealth-vault/contracts/vault/src/lib.rs#L227) | `UserDepositCapCannotBeNegative` | Set a nonnegative user cap. |
| [25](neurowealth-vault/contracts/vault/src/lib.rs#L229) | `TvlCapBelowUserDepositCap` | Raise the TVL cap or lower the user cap. |
| [28](neurowealth-vault/contracts/vault/src/lib.rs#L231) | `OnlyOwnerCanConfigurePool` | Request pool configuration from the owner. |
| [29](neurowealth-vault/contracts/vault/src/lib.rs#L233) | `CallerIsNotPendingOwner` | Accept with the pending owner account. |
| [30](neurowealth-vault/contracts/vault/src/lib.rs#L235) | `OnlyAgentCanUpdateTotalAssets` | Submit through the configured agent. |
| [31](neurowealth-vault/contracts/vault/src/lib.rs#L237) | `TotalAssetsDecreaseNotAllowed` | Reconcile the loss and check decrease policy. |
| [32](neurowealth-vault/contracts/vault/src/lib.rs#L239) | `DecreaseExceedsMaximumAllowedBps` | Review the loss against the configured basis-point bound. |
| [33](neurowealth-vault/contracts/vault/src/lib.rs#L241) | `InsufficientBalanceForAssets` | Reconcile the report with actual holdings. |
| [34](neurowealth-vault/contracts/vault/src/lib.rs#L243) | `CallerIsNotOwner` | Request the operation from the owner. |
| [35](neurowealth-vault/contracts/vault/src/lib.rs#L245) | `Paused` | Wait for unpause before normal operations. |
| [36](neurowealth-vault/contracts/vault/src/lib.rs#L247) | `NotInitialized` | Verify the vault ID and initialization. |
| [37](neurowealth-vault/contracts/vault/src/lib.rs#L249) | `AmountMustBePositive` | Supply a positive raw amount. |
| [38](neurowealth-vault/contracts/vault/src/lib.rs#L251) | `BelowMinimumDeposit` | Increase to the current minimum. |
| [39](neurowealth-vault/contracts/vault/src/lib.rs#L253) | `MaximumDepositExceeded` | Reduce to the transaction maximum. |
| [40](neurowealth-vault/contracts/vault/src/lib.rs#L255) | `ExceedsUserDepositCap` | Check remaining user capacity. |
| [41](neurowealth-vault/contracts/vault/src/lib.rs#L257) | `ExceedsTvlCap` | Wait for vault capacity or reduce the deposit. |
| [42](neurowealth-vault/contracts/vault/src/lib.rs#L259) | `MinOutNotMet` | Refresh the quote and review slippage before resubmitting. |
| [43](neurowealth-vault/contracts/vault/src/lib.rs#L261) | `RebalanceCooldownActive` | Wait for the cooldown to expire. |
| [44](neurowealth-vault/contracts/vault/src/lib.rs#L263) | `ApprovalTtlTooLow` | Increase approval lifetime to the permitted minimum. |
| [45](neurowealth-vault/contracts/vault/src/lib.rs#L265) | `ApprovalTtlTooHigh` | Reduce approval lifetime to the permitted maximum. |
| [46](neurowealth-vault/contracts/vault/src/lib.rs#L267) | `DexPoolNotConfigured` | Ask the owner to configure the DEX pool. |
| [47](neurowealth-vault/contracts/vault/src/lib.rs#L269) | `InvalidStrategy` | Check strategy inputs and operation-specific aliases. |
| [48](neurowealth-vault/contracts/vault/src/lib.rs#L276) | `TimelockAlreadyPending` | Inspect the pending change before scheduling another. |
| [49](neurowealth-vault/contracts/vault/src/lib.rs#L278) | `NoTimelockPending` | Schedule a change first. |
| [50](neurowealth-vault/contracts/vault/src/lib.rs#L280) | `TimelockNotExpired` | Wait for the execution ledger. |
| [62](neurowealth-vault/contracts/vault/src/lib.rs#L282) | `DeployerCannotBeZeroAddress` | Supply a valid deployer. |
| [63](neurowealth-vault/contracts/vault/src/lib.rs#L284) | `OwnerCannotBeZeroAddress` | Supply a valid owner. |
| [64](neurowealth-vault/contracts/vault/src/lib.rs#L286) | `AgentCannotBeZeroAddress` | Supply a valid agent. |
| [65](neurowealth-vault/contracts/vault/src/lib.rs#L288) | `UsdcTokenCannotBeZeroAddress` | Supply the correct token contract ID. |
| [66](neurowealth-vault/contracts/vault/src/lib.rs#L290) | `MaximumDepositExceedsCeiling` | Lower the maximum to the absolute ceiling. |
| [67](neurowealth-vault/contracts/vault/src/lib.rs#L292) | `MigrationPaused` | Wait for migration to resume. |
| [68](neurowealth-vault/contracts/vault/src/lib.rs#L294) | `InvalidMigrationTarget` | Confirm the target vault with the owner. |
| [69](neurowealth-vault/contracts/vault/src/lib.rs#L296) | `NoSharesToMigrate` | Check the source share balance. |
| [70](neurowealth-vault/contracts/vault/src/lib.rs#L298) | `SharesAlreadyLocked` | Check the existing lock before locking again. |
| [71](neurowealth-vault/contracts/vault/src/lib.rs#L300) | `LockPeriodNotEnded` | Wait until unlock. |
| [72](neurowealth-vault/contracts/vault/src/lib.rs#L302) | `InvalidLockDuration` | Choose a supported lock term. |
| [73](neurowealth-vault/contracts/vault/src/lib.rs#L304) | `InsufficientUnlockedShares` | Reduce the amount to available unlocked shares. |
| [74](neurowealth-vault/contracts/vault/src/lib.rs#L306) | `EmergencyWithdrawalNotAllowed` | Use normal withdrawal while unpaused. |
| [75](neurowealth-vault/contracts/vault/src/lib.rs#L308) | `HoldingPeriodNotElapsed` | Wait out the holding period since the last deposit. |
| [76](neurowealth-vault/contracts/vault/src/lib.rs#L310) | `InvalidHoldingPeriod` | Choose a nonnegative holding period. |
| [77](neurowealth-vault/contracts/vault/src/lib.rs#L314) | `InvalidAllocation` | Keep each leg and the sum within 10,000 bps. |
| [77](neurowealth-vault/contracts/vault/src/lib.rs#L321) | `RateLimitExceeded` | Wait for the rate window to reset. |
| [78](neurowealth-vault/contracts/vault/src/lib.rs#L323) | `InvalidRateLimitCategory` | Select a supported rate-limit category. |
| [78](neurowealth-vault/contracts/vault/src/lib.rs#L316) | `MultiProtocolNotEnabled` | Use single-protocol operations or request multi-protocol mode. |
| [79](neurowealth-vault/contracts/vault/src/lib.rs#L325) | `InvalidRateLimitConfig` | Use a nonzero window for an enabled limit. |
| [79](neurowealth-vault/contracts/vault/src/lib.rs#L318) | `MultiProtocolEnabledError` | Use the multi-protocol entrypoint. |
| [80](neurowealth-vault/contracts/vault/src/lib.rs#L327) | `BatchSizeExceeded` | Split the batch into smaller calls. |
| [81](neurowealth-vault/contracts/vault/src/lib.rs#L329) | `ProtocolAdapterNotConfigured` | Ask the owner to configure the adapter. |
| [82](neurowealth-vault/contracts/vault/src/lib.rs#L331) | `ProtocolNotWhitelisted` | Select an approved protocol. |

## Error Categories

### Amount Errors
Format: `vault: amount <description>`

Used for:
- Invalid amounts (zero, negative)
- Amounts exceeding limits
- Insufficient balances

Examples:
- `vault: amount must be positive`
- `vault: amount exceeds maximum`
- `vault: insufficient balance`

### Authorization Errors
Format: `vault: <role> <description>`

Used for:
- Missing permissions
- Incorrect caller role
- Unauthorized access attempts

Examples:
- `vault: only owner can pause`
- `vault: only agent can rebalance`
- `vault: caller is not the owner`

### State Errors
Format: `vault: <state> <description>`

Used for:
- Contract state violations
- Invalid operation sequences
- Configuration issues

Examples:
- `vault: already initialized`
- `vault: paused`
- `vault: not initialized.`

### Validation Errors
Format: `vault: <field> <description>`

Used for:
- Input validation failures
- Parameter constraints
- Business rule violations

Examples:
- `vault: below minimum deposit`
- `vault: exceeds TVL cap`
- `vault: insufficient shares`

### Protocol Errors
Format: `vault: <protocol> <description>`

Used for:
- External protocol failures
- Integration issues
- Protocol-specific errors

Examples:
- `vault: blend pool not configured`
- `vault: unsupported protocol`
- `vault: protocol call failed`

## Standardized Messages

### Core Operations

#### Deposit Errors
- `vault: amount must be positive`
- `vault: below minimum deposit`
- `vault: maximum deposit exceeded`
- `vault: exceeds user deposit cap`
- `vault: exceeds TVL cap`
- `vault: paused`

#### Withdraw Errors
- `vault: amount must be positive`
- `vault: insufficient shares`
- `vault: insufficient liquidity`
- `vault: paused`

#### Share/Asset Conversions
- `vault: shares to mint must be positive`
- `vault: shares to burn must be positive`
- `vault: insufficient shares for requested amount`

### Administrative Errors

#### Pause/Unpause
- `vault: only owner can pause`
- `vault: only owner can unpause`
- `vault: only agent can emergency pause`

#### Ownership Transfer
- `vault: caller is not the owner`
- `vault: no pending owner`
- `vault: no pending owner to cancel`

#### Configuration
- `vault: already initialized`
- `vault: minimum deposit must be at least 1 USDC`
- `vault: maximum deposit must be >= minimum`

### Protocol Integration

#### Blend Protocol
- `vault: blend pool not configured`
- `vault: unsupported protocol`

## Wording Guidelines

### Use Simple Language
- ✅ `vault: amount must be positive`
- ❌ `vault: the provided amount is not greater than zero`

### Be Specific but Concise
- ✅ `vault: only owner can pause`
- ❌ `vault: pause operation restricted to owner role only`

### Use Consistent Terminology
- Always use "owner" for contract owner
- Always use "agent" for AI agent
- Always use "user" for regular users
- Use "deposit" and "withdraw" consistently
- Use "assets" and "shares" consistently

### Avoid Technical Jargon
- ✅ `vault: insufficient balance`
- ❌ `vault: account has insufficient token balance`

### Include Context When Helpful
- ✅ `vault: below minimum deposit`
- ❌ `vault: invalid amount`

## Current Error Messages Audit

### Messages That Follow Standard
- `vault: already initialized` ✅
- `vault: paused` ✅
- `vault: only owner can pause` ✅
- `vault: only owner can unpause` ✅
- `vault: only agent can emergency pause` ✅
- `vault: caller is not the owner` ✅
- `vault: only agent can update total assets` ✅
- `vault: blend pool not configured` ✅
- `vault: unsupported protocol` ✅

### Messages That Need Updates
- `vault: minimum deposit must be at least 1 USDC` → `vault: minimum deposit too low`
- `vault: maximum deposit must be >= minimum` → `vault: maximum deposit below minimum`
- `vault: exceeds TVL cap` ✅ (already follows standard)
- `vault: exceeds user deposit cap` ✅ (already follows standard)

## Implementation Guidelines

### When Adding New Errors

1. Check if an existing message covers the case
2. Add a new `VaultError` variant with the next stable numeric code
3. Choose the appropriate category and legacy wording for documentation
4. Keep legacy wording under 50 characters when possible
5. Update tests to use the exact contract error code

### When Updating Existing Errors

1. Update the `VaultError` mapping in the contract
2. Update all test expectations to the contract error code
3. Update this documentation
4. Consider backward compatibility for external integrators

## Testing Requirements

All error messages must have corresponding tests that:
1. Trigger the error condition
2. Verify the exact contract error code
3. Use `#[should_panic(expected = "...")]` attribute

Example:
```rust
#[test]
#[should_panic(expected = "Error(Contract, #37)")]
fn test_deposit_zero_amount_panics() {
    // Test code that triggers the error
}
```

## Migration Process

When updating error messages:
1. Update the contract code
2. Update all affected tests
3. Update this documentation
4. Communicate changes to external integrators
5. Consider deprecation period for breaking changes

## Review Checklist

Before finalizing error messages:
- [ ] Uses a stable `VaultError` code
- [ ] Legacy wording follows `vault: <category> <description>` format
- [ ] Uses consistent terminology
- [ ] Is clear and actionable
- [ ] Has corresponding tests
- [ ] Is documented in this guide
- [ ] Is under 50 characters when possible

This style guide ensures that all error messages in the NeuroWealth Vault are consistent, clear, and maintainable.

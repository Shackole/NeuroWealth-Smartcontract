# Reconciling repeated deposits

**Illustrative inputs.** Start both alternatives with 3,000,000 asset units
and 2,000,000 share units (3/2 assets per share). Assume no intervening
activity or yield, the default minimum of 1,000,000 asset units, and that
all authorization, cap and rate checks pass. All numbers are raw integers.

**Contract rules.** In the [vault source](../neurowealth-vault/contracts/vault/src/lib.rs),
`preview_deposit_to_shares` and `deposit` use `convert_to_shares_internal`.
With positive totals A (assets) and S (shares), divide the product of deposit
D and S by A. Write the result as `D × S = q × A + r` with `0 ≤ r < A`.
Deposit rejects zero minted shares. On success it adds q shares and all D
assets. The remainder is a way to audit the division. No separate credit
carries forward. A preview alone leaves the totals unchanged.

## Three deposits of 1,000,000

| Step | A before | S before | D × S | Quotient q | Remainder r | A after | S after |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 3,000,000 | 2,000,000 | 2,000,000,000,000 | 666,666 | 2,000,000 | 4,000,000 | 2,666,666 |
| 2 | 4,000,000 | 2,666,666 | 2,666,666,000,000 | 666,666 | 2,000,000 | 5,000,000 | 3,333,332 |
| 3 | 5,000,000 | 3,333,332 | 3,333,332,000,000 | 666,666 | 2,000,000 | 6,000,000 | 3,999,998 |

For example, step 2 gives 666,666 × 4,000,000 + 2,000,000 =
2,666,666,000,000. The three mints total 3 × 666,666 = 1,999,998.

## One deposit of 3,000,000

Reset to the original totals. The product is 3,000,000 × 2,000,000 =
6,000,000,000,000. Dividing by 3,000,000 gives q = 2,000,000 and r = 0.
Final totals are 6,000,000 assets and 4,000,000 shares.

Both paths add the same assets. The single deposit mints **two more share
units** (2,000,000 − 1,999,998). To reconcile an account, replay successful
deposits in ledger order using the actual pre-deposit totals and sum the
quotients. Adding remainders would mix different denominators.

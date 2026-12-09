# Finance rules

The single source for money, date and boundary rules in BROC finance. Every rule has at least one automated test, and code comments refer to rules by their id (FR-xx).

## Amounts, currency and dates

- **FR-01 Amounts.** Integers in the currency's minor unit (cents for BRL). `bigint` in the database, a safe integer in TypeScript. Never floats. User input such as `245,90` is converted at the edge by `parseMoneyInput`.
- **FR-02 Currency.** Every amount carries an ISO 4217 code, and decimals come from the currency (BRL 2, JPY 0, KWD 3). BRL is the only currency in use today. Converting between currencies is not supported.
- **FR-03 Four dates.** `purchase_date`, `competence_month`, `due_date` and `settled_date`. Competence comes from the purchase date and only changes by an explicit user action.
- **FR-04 Time zone.** Defaults to `America/Sao_Paulo`, stored on the household and passed as a parameter to every date function. Calendar dates are `date` (YYYY-MM-DD); instants are `timestamptz` (UTC).

## Two views

- **FR-05 Spending (default).** Grouped by purchase month. R$ 1.200 in six installments counts R$ 1.200 in the purchase month.
- **FR-06 Cash.** Grouped by due and settled dates: what actually leaves each month.
- **FR-07 Commitments.** Future installments never count as spending. They only show in Commitments and in the cash view.

## Cards, statements and installments

- **FR-08 Statement.** Each credit card has `closing_day` and `due_day`. A purchase after closing goes on the next statement. Spending stays in the purchase month.
- **FR-09 Statement payment.** A transfer from the paying account to the card liability. Never an expense.
- **FR-10 Partial payment.** The rest rolls over to the next statement. Revolving interest, when logged, is a fee (FR-12).
- **FR-11 Installments.** One purchase (the full expense) and N installments (commitments). Each installment inherits card, category and owner.
- **FR-12 Fees.** Interest, annual fees, IOF and fines are `fee` expenses in the "Financial charges" category, counted in the month they happen.
- **FR-13 Installment cents.** The total is split in whole cents and leftover cents go to the first installments, one at a time (R$ 100,00 in 3x = 33,34 + 33,33 + 33,33). The sum always equals the total.
- **FR-14 Refunds.** A `refund` movement linked to the original (`reverses_id`). For installment purchases, unbilled installments are cancelled.
- **FR-15 Cashback.** `cashback` income. It doesn't reduce the original spending.

## Transfers, benefits and boundaries

- **FR-16 Transfers** between household accounts are a pair of entries. Never income or expense.
- **FR-17 Household boundary.** Every account held by a member or holder belongs to the household. Pix between them is a transfer; Pix to someone outside is an expense; Pix from outside is income.
- **FR-18 Benefit (VR/VA).** A `benefit` account with `restricted = true`. The monthly top-up is `benefit_credit`, never salary. It accepts expenses in any category.
- **FR-19 Availability.** "Free money" sums unrestricted accounts. The benefit balance shows apart. They are never summed without a label.
- **FR-20 Salary.** `salary` income on the receiving account, optionally recurring.

## Who recorded, who paid, whose it is

Every movement has four separate roles.

- **FR-21 Recorded by.** The signed-in user. Comes from the session and can't be edited.
- **FR-22 Made by.** The holder who made the purchase (`performed_by_holder_id`).
- **FR-23 Instrument.** What was used to pay (`instrument_id`). The account comes from the instrument.
- **FR-24 Belongs to.** `individual` (with `owner_member_id`) or `shared` (the whole household). There is no debt math between members.
- **FR-25 Example.** A R$ 245,90 grocery purchase made by Leo with the Sofisa additional card and logged by Ana: recorded by Ana, made by Leo, instrument "Sofisa additional", belongs to shared.
- **FR-26 Visibility.** Every member sees every movement.

## Isolation and integrity

- **FR-27 Isolation.** Every business table has `workspace_id`. Postgres Row-Level Security enforces it on top of the application filter.
- **FR-28 Soft delete** (`deleted_at`) with an audit trail. Rows are only removed for real when an account or household is deleted.
- **FR-29 Idempotency.** Imports and quick entries carry an idempotency key, so resending never duplicates.
- **FR-30 No stored balance.** An account balance is the sum of its entries, never an editable field. Corrections are `adjustment` entries.
- **FR-31 Historical purchases** created by the importer don't count as spending, only in cash and commitments.

## Open questions

- A purchase on the closing day lands on the statement that closes that month (`statementMonth`). To be confirmed against more real statements.
- Additional cards: which statement a purchase belongs to when the credit account is the main holder's. The model covers it; the flow needs more real use.
- Fees and revolving interest are logged by hand.

# Financial data integrity (checklist)

_Use whenever code reads, writes, calculates, displays or changes money amounts or transaction states._


## Core invariants
- Store money as integer minor units (for example paise) or a correctly configured decimal type; never persist binary floating-point money.
- Store currency alongside amounts. Do not assume all records are INR unless the product rules and schema confirm it.
- Define whether amounts are gross/net, inclusive/exclusive of fees, and which side is debit/credit.
- A displayed balance must be derived from a documented source of truth, not independently edited in multiple places.
- Never silently edit or delete a completed financial event. Use explicit reversal/adjustment entries with references and audit history.
- Use database transactions for multi-row financial state changes where supported.
- Enforce authorization and ownership on the server for every account and transaction.
- Validate amount > 0 where appropriate, limits, precision, currency, and permitted state transitions.

## Transaction lifecycle
Model states explicitly, such as initiated, pending, succeeded, failed, cancelled, reversed, and disputed where relevant. Do not mark a transaction successful merely because a frontend request returned or a user clicked a button. Trust verified server/provider callbacks and reconcile their authenticity and idempotency.

## Idempotency and concurrency
- Use idempotency keys for retryable financial requests.
- Enforce uniqueness at the database boundary where appropriate.
- Handle duplicate webhooks and repeated submissions safely.
- Use locking, atomic updates, or serializable/appropriate isolation to prevent double-spend and race conditions.
- Design retries so they cannot create duplicate transfers, savings contributions, or ledger entries.

## Ledger and audit trail
Prefer append-only, auditable financial events for actual money movement. Define account, debit, credit, transaction reference, timestamp, status, and source. For double-entry designs, each journal entry must balance per currency. Keep immutable event history and trace corrections to the original event.

## External payment providers
Do not invent provider integration details. Verify provider documentation, webhook signature checks, idempotency behavior, settlement/reversal semantics, and sandbox-vs-production configuration. Keep secrets server-side. Do not expose payment credentials to browser/mobile clients.

## Testing checklist
Include tests for:
- Exact decimal/minor-unit arithmetic and rounding
- Zero, negative, very large, and precision-boundary amounts
- Duplicate requests and duplicate webhooks
- Concurrent requests and race conditions
- Pending, failed, reversed, and delayed provider responses
- Unauthorized access to another user's records
- Reconciliation between ledger and displayed balance
- Time zone and date-boundary behavior

Do not claim that a wallet is a real stored-value facility or that payment flows are live unless the underlying regulated arrangement and provider integration have been verified.

# Epoint payment and CJ fulfillment readiness

## Current guardrails

- Store checkout is held by `shopmix_checkout_hold`; no order or payment is accepted.
- The Epoint helper only builds signed request data and validates a signed callback candidate. It is not wired to a checkout route and cannot create a payment on its own.
- The CJ fulfillment helper refuses work unless an operator explicitly enables both checkout and fulfillment, a payment is verified, the amount and currency match the stored order, and a durable `claimOnce` wins for `shopmix-order:<orderId>`.
- No provider credentials, payment, or CJ order were used by the tests.

## Epoint integration contract

Use Epoint's official `POST https://epoint.az/api/1/request` API. Its request is form-encoded `data` and `signature`; `data` is Base64 JSON and the signature is Base64 of the raw SHA-1 digest of `private_key + data + private_key`. Keep both merchant keys server-only. Epoint's published payment fields support AZN; the current store catalogue is USD, so a deliberate FX and rounding policy is required before enabling any payment route. Do not silently convert.

The callback is a POST containing `data` and `signature`. Validate the signature using constant-time comparison, decode only after successful validation, and match `order_id`, `operation_code=100`, `status=success`, and the exact amount against an immutable pending-payment snapshot. The browser success redirect is not payment evidence. Confirm the transaction with Epoint `POST /api/1/get-status` before recording it as paid. Enforce unique Epoint transaction and internal order IDs so callback retries cannot duplicate state transitions.

Official references: [Epoint payment request](https://developer.epoint.az/az/checkout/request), [callbacks](https://developer.epoint.az/az/callbacks), and [payment status](https://developer.epoint.az/az/status).

## CJ automation contract

Do not make any CJ order request from a browser, admin preview, unpaid event, or callback redirect. A future worker should consume a durable outbox row created in the same DB transaction that records an Epoint status confirmed by the status API. Before submitting, recheck product/variant availability, destination shipping, current CJ costs and the saved address. Claim one unique fulfillment key per internal order in a DB transaction; preserve provider order IDs and retry only idempotent states. Send the order to CJ only after the internal payment snapshot is confirmed, the checkout hold is intentionally removed, and the operator has enabled fulfillment. Never auto-pay CJ from account balance without separate authorization.

CJ's standard order API includes `shopping/order/createOrder`, `confirmOrder`, and order-detail/status APIs. The separate private-inventory flow has its own confirmation, warehouse, freight and `createOrder` requirements; do not mix the two. Use only the live response's current logistics and cost data, not the old audit CSV.

Official reference: [CJ Shopping API](https://developers.cjdropshipping.com/en/api/api2/api/shopping_new.html).

## Product review snapshot

The values in the previous CJ audit are one-unit estimates from 2026-12-24. They are not live quotes, exclude payment fees, tax, ads and returns, and do not authorize publishing. The 11 catalogue candidates and 5 conditional drafts are listed in the task report; all remain drafts pending a fresh live quote and operator approval.

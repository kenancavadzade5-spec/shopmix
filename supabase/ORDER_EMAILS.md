# ShopMix order emails

## Activation

1. Apply `20261224200000_order_emails.sql` after the existing migrations in the approved target database. The migration itself sends no emails. It queues future order inserts and qualifying status changes without replaying historical orders.
2. Verify the sending domain in Resend. Create a sending-only key for that domain.
3. Set these variables in the **dedicated worker's server-side secret store**. Never put them in browser variables, a public repository or client components. Use a separate Supabase secret key for this worker. It has elevated database privileges.

| Variable | Purpose |
| --- | --- |
| `RESEND_API_KEY` | Resend sending key |
| `RESEND_FROM` | Verified sender, e.g. `ShopMix <orders@example.com>` |
| `SITE_URL` | Canonical HTTPS storefront origin for My orders links |
| `SUPABASE_URL` | Hosted project URL, e.g. `https://PROJECT_REF.supabase.co` |
| `SUPABASE_SECRET_KEY` | Server secret starting with `sb_secret_` for the project above |

4. When live delivery is authorized, run **one continuously supervised process** from the project root on Node.js 22.9+ with `npm run mail:worker`. Starting this process enables real sending, including pending events. The Next.js build, development server, API server and automated tests do not start it. The command also supports a private local `.env.local` file. Restart the worker after rotating credentials.

## Delivery rules

The order owner’s confirmed Supabase Auth email determines the destination. Checkout form data and marketing preferences do not determine the recipient. Events without a verified mailbox are skipped. A mailbox change before sending prevents delivery to either address.

| Database change | Notification |
| --- | --- |
| Order inserted | Order received, pending confirmation |
| Status becomes Confirmed | Order confirmed |
| Status becomes Shipped | Order shipped |
| Status becomes Delivered | Order delivered |
| Status becomes Cancelled | Order cancelled |

Delivery preserves the original order currency and line prices. No billing or refund event is inferred. A unique order/event pair prevents repeat notifications including status reversals. Accepted messages keep the Resend ID and drop their snapshot. Account deletion cascades through orders and pending emails.

## Monitoring and recovery

The worker checks for work every ten seconds when idle. A two-minute lease protects each claim. Earlier jobs for the same order run first. Transient failures retry with exponential backoff, up to eight attempts. Retries use the same [Resend idempotency key](https://resend.com/docs/dashboard/emails/idempotency-keys). Uncertain jobs stop retrying after 23 hours from the first claim. Check the Resend activity log before any manual recovery. Provider acceptance does not confirm inbox delivery.

For an authorized operator, this read-only query reports queue counts without exposing customer data.

```sql
select count(*) filter (where sent_at is not null) as accepted,
       count(*) filter (where failed_at is not null) as failed,
       count(*) filter (where sent_at is null and failed_at is null) as pending
from shopmix_private.order_emails;
```

## Offline tests

Run `node --test tests/order-email.test.mjs`. Resend and database responses are simulated. For isolated PostgreSQL validation, use the in-memory test command in [ADMIN.md](ADMIN.md). No real provider token, recipient, or project is needed.

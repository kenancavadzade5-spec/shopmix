# ShopMix admin setup

## Before activation

Keep production unchanged until the operator approves the specific migration batch, target project and account. Never put email addresses, real UUIDs, backups or keys in Git.

1. Compare remote history and SQL with the first five local migrations. Expected versions are 20261217093354, 20261217101859, 20261217102044, 20261217112759 and 20261217114418. Do not replay them. Stop on any drift.
2. Confirm a recent recoverable platform backup covering Auth and the database. Keep an encrypted application export outside the repository. Verify its checksum and restore it in isolation. A partial account export cannot restore Supabase Auth, sessions or project configuration. Back up Storage objects separately if used.
3. Rehearse the upgrade on the restored copy. Confirm products, profiles, wishlists, carts, promotions, orders, account ownership and RLS. Check the prior order details and original prices before and after. Pause writes during cutover and refresh the backup if data changed.
4. Review the pending migration list in this exact order. Use a migration runner that records each version. Stop at the first failure and roll back the failed transaction. Keep writes paused and reconcile history before resuming. Restoring a platform backup requires separate approval and a plan for writes after the snapshot.

| Version | Expected change |
| --- | --- |
| 20261224090000 | Admin membership and product identity. Keep authenticated USAGE for account deletion, deny CREATE and direct membership access. |
| 20261224120000 | Existing products retain AZN. New prices default to USD. Check the admin RPC reports USD. |
| 20261224150000 | Private CJ inventory and stock triggers. |
| 20261224180000 | Catalog and discounts. Check code constraints and existing campaigns. |
| 20261224200000 | Order email outbox. Keep the mail worker stopped until separately authorized. |

Keep shopmix_private outside the exposed Data API schemas. Check that a regular user cannot list or modify admins. Test account deletion only on a disposable fixture in isolation.

## Grant access after separate approval

Configure SITE_URL for the correct HTTPS origin. Sign in through Google. In Supabase Authentication → Users verify the approved email, Google identity and exact UUID independently. A trusted operator must replace both placeholders below privately. Run only in the approved project. Require exactly one returned UUID matching the intended account. If no row returns, check existing membership and identity before proceeding.

```sql
insert into shopmix_private.admins(user_id)
select u.id from auth.users u
where u.id = '<verified-user-uuid>'::uuid
  and lower(u.email) = lower('<approved-email>')
  and u.email_confirmed_at is not null
  and u.deleted_at is null
  and (u.banned_until is null or u.banned_until < now())
  and exists (
    select 1 from auth.identities i
    where i.user_id = u.id and i.provider = 'google'
      and lower(i.identity_data->>'email') = lower(u.email)
  )
on conflict do nothing returning user_id;
```

Open /admin with the verified account. Confirm an ordinary account gets no panel and the API denies access. To revoke only this membership after authorization, use the verified UUID.

```sql
delete from shopmix_private.admins where user_id = '<verified-user-uuid>'::uuid;
```

Admins manage all products and fulfillment statuses. Prices are stored as integer USD cents for new products after applying `20261224120000_usd_pricing.sql`. Legacy products keep their AZN price until an administrator explicitly supplies a USD price. Old order snapshots without currency remain AZN. Product images come from the application's public directory. Deleting removes wishlist references. Products in carts must be unpublished instead. Order snapshots stay intact. Status updates do not process payments. Customers lists registered profiles.

## Enable Add to Cart

In Admin → Products → Edit enter an explicitly approved dollar price under Price (USD), select Published in store and Save changes. Leaving a legacy price blank keeps AZN. Verify the public catalog, guest cart, authenticated cart and checkout quote agree in USD. Verify old orders are unchanged. CJ variants also require stock. Test writes on staging only unless separately approved. Online payment remains unavailable.

## Local verification

Run `node --test tests/*.test.mjs` and `npm run build`. For the isolated database suite install `@electric-sql/pglite` under a temporary npm prefix, then run `node tests/admin-db.mjs <prefix>`. The script creates an in-memory database, applies the migrations and discards the database on exit. It uses no project credentials.

## CJdropshipping

Apply `20261224150000_cj_import.sql` after the USD migration in the intended environment. The migration creates a private cost and inventory table, a membership-checked RPC and stock checks on cart changes and order requests.

Set `CJ_API_KEY` in the server secret manager, or locally in the ignored `.env.local` file. Restart Next.js after changing it. Never use a NEXT_PUBLIC_ prefix. A server-managed `CJ_ACCESS_TOKEN`, if supplied, takes precedence and must be rotated externally. With an API key the process caches the access token until just before expiry. Requests are paced per server process. Coordinate rate limits across replicas for multi-instance deployments.

In Admin → CJdropshipping, look up a product by PID, product SKU or variant SKU. Select one variant and cover image. Enter the two-letter origin country and a representative US ZIP, then check inventory and shipping. Choose the carrier and enter a USD sale price. Import as a draft or publish. Repeat for other variants. Images are served through the restricted image proxy and depend on the original CDN remaining accessible.

Estimated unit profit = sale price − CJ purchase cost − quoted shipping for one unit to the selected ZIP. The estimate excludes discounts and other fees. The customer's US delivery fee stays zero. Review & update fetches fresh supplier details before saving. Sync stock refreshes the inventory snapshot for the selected origin. Zero stock unpublishes the item. Restocking requires an explicit publish decision. No background sync or inventory reservations are performed.

There is no CJ order submission endpoint, payment capture or automatic fulfillment. Never use a ShopMix order status as proof of payment.

References: [Authentication](https://developers.cjdropshipping.com/en/api/api2/api/auth.html), [Products and inventory](https://developers.cjdropshipping.com/en/api/api2/api/product.html), [Freight](https://developers.cjdropshipping.com/en/api/api2/api/logistic.html), [Rate limits](https://developers.cjdropshipping.com/en/api/start/limit.html).

## Discounts

Apply `20261224180000_discounts.sql` after the USD migration to enable Admin → Discounts. Existing promo codes are preserved. The initial usage count is zero because the previous schema had no usage counters. The storefront uses the public catalog RPC, which returns only published products and current sale prices.

Choose a USD product for an automatic sale, or create an order code. One sale rule per product and one code per order are supported. Use a whole percentage from 1 to 100 or a positive dollar amount. A product discount applies to each unit. Its minimum is checked against the regular USD subtotal. Codes apply after sales and use the resulting subtotal for their minimum. Savings are capped at the eligible price.

Start times are inclusive and end times exclusive. The form uses the browser's local time zone. Usage limits are shared across customers. A successful order request consumes one use per applied rule, including unpaid requests. Cart quotes do not consume uses. Pausing or editing preserves the counter. Deleting removes the rule and counter, while past orders retain their original snapshots.

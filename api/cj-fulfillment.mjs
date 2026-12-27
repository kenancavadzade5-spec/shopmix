export function canSubmitCJOrder({enabled=false,checkoutOpen=false,paymentVerified=false,paymentStatus,
  paymentAmountCents,orderAmountCents,paymentCurrency,orderCurrency,orderId}) {
  if (enabled!==true || checkoutOpen!==true) return {ok:false,reason:'checkout_or_fulfillment_disabled'}
  if (paymentVerified!==true || paymentStatus!=='success') return {ok:false,reason:'payment_not_verified'}
  if (!Number.isSafeInteger(paymentAmountCents) || paymentAmountCents<=0 ||
      paymentAmountCents!==orderAmountCents || paymentCurrency!==orderCurrency)
    return {ok:false,reason:'payment_snapshot_mismatch'}
  if (typeof orderId!=='string' || !/^[A-Za-z0-9_-]{1,200}$/.test(orderId))
    return {ok:false,reason:'invalid_order_id'}
  return {ok:true,idempotencyKey:`shopmix-order:${orderId}`}
}

// `claimOnce` must be backed by a unique DB key/transaction. A caller must not
// submit to CJ unless it wins that durable claim and the gate above succeeds.
export async function submitPaidCJOrder(input,{claimOnce,submit}) {
  const gate=canSubmitCJOrder(input)
  if (!gate.ok) return gate
  if (typeof claimOnce!=='function' || typeof submit!=='function')
    return {ok:false,reason:'fulfillment_adapter_missing'}
  const claimed=await claimOnce(gate.idempotencyKey)
  if (!claimed) return {ok:false,reason:'already_claimed'}
  await submit({orderId:input.orderId,idempotencyKey:gate.idempotencyKey})
  return {ok:true,idempotencyKey:gate.idempotencyKey}
}

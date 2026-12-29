import {createHash, timingSafeEqual} from 'node:crypto'

const endpoint='https://epoint.az/api/1/request'

function cents(value) {
  if (!Number.isSafeInteger(value) || value<=0) throw new Error('Invalid payment amount.')
  return `${Math.floor(value/100)}.${String(value%100).padStart(2,'0')}`
}

export function epointSignature(data,privateKey) {
  if (typeof data!=='string' || !data || typeof privateKey!=='string' || !privateKey)
    throw new Error('Epoint credentials or data are missing.')
  return createHash('sha1').update(privateKey+data+privateKey,'utf8').digest('base64')
}

export function buildEpointRequest({amountCents,orderId,publicKey,privateKey,language='az',
  resultUrl,successUrl,errorUrl}) {
  if (typeof orderId!=='string' || !/^[A-Za-z0-9_-]{1,200}$/.test(orderId))
    throw new Error('Invalid payment order ID.')
  if (typeof publicKey!=='string' || !publicKey || typeof privateKey!=='string' || !privateKey)
    throw new Error('Epoint credentials are not configured.')
  if (!['az','en','ru'].includes(language)) throw new Error('Invalid payment language.')
  const urls=[resultUrl,successUrl,errorUrl]
  if (urls.some(value=>{
    try { const url=new URL(value); return url.protocol!=='https:' || url.username || url.password }
    catch { return true }
  })) throw new Error('Payment return URLs must use HTTPS.')
  const payload={public_key:publicKey,amount:cents(amountCents),currency:'AZN',language,order_id:orderId,
    result_url:resultUrl,success_redirect_url:successUrl,error_redirect_url:errorUrl}
  const data=Buffer.from(JSON.stringify(payload),'utf8').toString('base64')
  return {endpoint,contentType:'application/x-www-form-urlencoded',data,
    signature:epointSignature(data,privateKey)}
}

// This validates a signed notification only. Callers must still confirm the
// transaction with Epoint's Get Status API and compare the stored order snapshot.
export function validateEpointNotification({data,signature,privateKey,expectedOrderId,expectedAmountCents}) {
  if (typeof data!=='string' || !/^[A-Za-z0-9+/]+={0,2}$/.test(data) || data.length>16384)
    return null
  let expected
  try { expected=epointSignature(data,privateKey) } catch { return null }
  const left=Buffer.from(expected,'base64'),right=Buffer.from(String(signature||''),'base64')
  if (left.length!==right.length || !timingSafeEqual(left,right)) return null
  let payload
  try {
    const decoded=Buffer.from(data,'base64')
    if (decoded.toString('base64')!==data) return null
    payload=JSON.parse(decoded.toString('utf8'))
  } catch { return null }
  if (!payload || payload.order_id!==expectedOrderId || payload.status!=='success' ||
      payload.operation_code!=='100' || typeof payload.transaction!=='string' || !payload.transaction)
    return null
  const amount=typeof payload.amount==='number' ? String(payload.amount) : payload.amount
  if (typeof amount!=='string' || !/^\d{1,9}(\.\d{1,2})?$/.test(amount)) return null
  const [whole,decimal='']=amount.split('.')
  const actual=Number(whole)*100+Number(decimal.padEnd(2,'0'))
  if (actual!==expectedAmountCents) return null
  return {orderId:payload.order_id,amountCents:actual,currency:'AZN',transaction:payload.transaction,
    rrn:typeof payload.rrn==='string'?payload.rrn:null}
}

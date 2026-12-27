import test from 'node:test'
import assert from 'node:assert/strict'
import {buildEpointRequest,epointSignature,validateEpointNotification} from '../api/epoint.mjs'
import {canSubmitCJOrder,submitPaidCJOrder} from '../api/cj-fulfillment.mjs'

test('Epoint request signing stays server-side and enforces AZN and HTTPS',()=>{
  const request=buildEpointRequest({amountCents:2499,orderId:'order-1',publicKey:'merchant-test',
    privateKey:'test-only',resultUrl:'https://shop.example/api/epoint/result',
    successUrl:'https://shop.example/payment/success',errorUrl:'https://shop.example/payment/error'})
  assert.equal(request.endpoint,'https://epoint.az/api/1/request')
  assert.equal(request.contentType,'application/x-www-form-urlencoded')
  const payload=JSON.parse(Buffer.from(request.data,'base64').toString())
  assert.equal(payload.currency,'AZN')
  assert.equal(payload.amount,'24.99')
  assert.equal(request.signature,epointSignature(request.data,'test-only'))
  assert.throws(()=>buildEpointRequest({amountCents:0,orderId:'x',publicKey:'p',privateKey:'k',
    resultUrl:'https://a.test',successUrl:'https://a.test',errorUrl:'https://a.test'}))
  assert.throws(()=>buildEpointRequest({amountCents:100,orderId:'x',publicKey:'p',privateKey:'k',
    resultUrl:'http://a.test',successUrl:'https://a.test',errorUrl:'https://a.test'}))
})

test('Epoint callback notification is signature and stored-snapshot bound',()=>{
  const privateKey='test-only'
  const payload={order_id:'order-1',status:'success',operation_code:'100',amount:'24.99',transaction:'te-test'}
  const data=Buffer.from(JSON.stringify(payload)).toString('base64')
  const signature=epointSignature(data,privateKey)
  const input={data,signature,privateKey,expectedOrderId:'order-1',expectedAmountCents:2499}
  assert.equal(validateEpointNotification(input).currency,'AZN')
  assert.equal(validateEpointNotification({...input,expectedAmountCents:2500}),null)
  assert.equal(validateEpointNotification({...input,signature:'bad'}),null)
  assert.equal(validateEpointNotification({...input,expectedOrderId:'other'}),null)
  assert.equal(validateEpointNotification({...input,data:`${data}!`}),null)
})

test('CJ fulfillment cannot run until checkout and a matching verified payment are enabled',async()=>{
  const paid={enabled:true,checkoutOpen:true,paymentVerified:true,paymentStatus:'success',
    paymentAmountCents:2499,orderAmountCents:2499,paymentCurrency:'AZN',orderCurrency:'AZN',orderId:'order-1'}
  assert.equal(canSubmitCJOrder({...paid,enabled:false}).ok,false)
  assert.equal(canSubmitCJOrder({...paid,checkoutOpen:false}).ok,false)
  assert.equal(canSubmitCJOrder({...paid,paymentVerified:false}).ok,false)
  assert.equal(canSubmitCJOrder({...paid,paymentCurrency:'AZN',orderCurrency:'USD'}).ok,false)
  let called=0
  const claimOnce=async key=>{assert.equal(key,'shopmix-order:order-1');return true}
  const submit=async()=>{called++}
  assert.equal((await submitPaidCJOrder({...paid,enabled:false},{claimOnce,submit})).ok,false)
  assert.equal(called,0)
  assert.equal((await submitPaidCJOrder(paid,{claimOnce,submit})).ok,true)
  assert.equal(called,1)
  assert.equal((await submitPaidCJOrder(paid,{claimOnce:async()=>false,submit})).reason,'already_claimed')
  assert.equal(called,1)
})

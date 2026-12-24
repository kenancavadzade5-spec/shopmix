import {test} from 'node:test'
import assert from 'node:assert/strict'
import {orderNumber, shipment, statusColor} from '../app/profile/order-info.mjs'

test('the short number is derived from the order ID', ()=>{
  assert.equal(orderNumber('abcdef12-0000-0000-0000-000000000000'),'#ABCDEF12')
})

test('order status never creates tracking data', ()=>{
  assert.deepEqual(shipment({status:'Delivered'}),{carrier:'',number:'',status:'',url:''})
  assert.equal(statusColor('Pending confirmation'),'amber')
  assert.equal(statusColor('Unknown'),'blue')
})

test('carrier links require HTTPS and no embedded credentials', ()=>{
  for (const url of ['javascript:alert(1)','http://example.org','https://name@example.org','/local'])
    assert.equal(shipment({tracking_url:url}).url,'')
  const url='https://example.org/'
  assert.equal(shipment({tracking:{url}}).url,url)
})

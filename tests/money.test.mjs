import test from 'node:test'
import assert from 'node:assert/strict'
import {currencyOf, price, money, usdCents, isUsdQuote} from '../app/money.mjs'

test('untagged legacy snapshots and AZN products never inherit USD',()=>{
  assert.equal(money(15900,currencyOf({total:15900})), '159.00 AZN')
  assert.equal(price({cents:15900,currency:'AZN'}),'159.00 AZN')
  assert.equal(price({cents:15900}),'159.00 AZN')
  assert.equal(price({cents:1295,currency:'USD'}),'$12.95 USD')
  assert.equal(money(100,'EUR'),'Price unavailable')
})

test('USD admin prices require exact positive cents',()=>{
  assert.equal(usdCents('0.01'),1)
  assert.equal(usdCents('19.9'),1990)
  assert.equal(usdCents('19.99'),1999)
  for(const value of ['','1e2','-1','0','0.001','21474836.48']) assert.throws(()=>usdCents(value))
})

test('checkout requires explicit USD tags on quote and every item',()=>{
  const items=[{currency:'USD'}]
  assert.ok(isUsdQuote({currency:'USD',items}))
  assert.ok(!isUsdQuote({items}))
  assert.ok(!isUsdQuote({currency:'USD',items:[...items,{currency:'AZN'}]}))
  assert.ok(!isUsdQuote({currency:'USD',items:[{}]}))
})

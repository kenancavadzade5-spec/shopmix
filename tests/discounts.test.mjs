import test from 'node:test'
import assert from 'node:assert/strict'
import {guestPrices} from '../app/money.mjs'

test('guest cart uses the server sale price only when the regular subtotal qualifies',()=>{
  const sale={currency:'USD',original_cents:1299,cents:999,minimum_cents:2000,qty:1}
  assert.equal(guestPrices([sale])[0].cents,1299)
  assert.equal(guestPrices([sale,{cents:701,qty:1}])[0].cents,999)
  assert.equal(guestPrices([{...sale,qty:2,cents:0}])[0].cents,0)
  assert.equal(sale.cents,999)
})

import {test} from 'node:test'
import assert from 'node:assert/strict'
import {resumeCart} from '../app/(purchase)/resume-cart.mjs'

function storage() {
  const data = new Map([['cart','{"1":2}']])
  return {getItem:key=>data.get(key),removeItem:key=>data.delete(key),data}
}

test('resume merges guest quantities even with an empty account cart', async ()=>{
  const local=storage()
  const quote={items:[{id:1,qty:3}],total:1200}
  const result=await resumeCart({items:[]},local,async payload=>{
    assert.deepEqual(payload,{op:'merge',items:{1:2}})
    return quote
  })
  assert.equal(result,quote)
  assert.equal(local.getItem('cart'),undefined)
  assert.equal(await resumeCart(result,local,assert.fail),quote)
})

test('guest, failed or partial merge and concurrent edits preserve local items', async ()=>{
  const local=storage()
  await resumeCart({guest:true},local,assert.fail)
  await assert.rejects(resumeCart({},local,async()=>{throw Error('offline')}),/offline/)
  await assert.rejects(resumeCart({},local,async()=>({items:[]})),/Incomplete/)
  assert.equal(local.getItem('cart'),'{"1":2}')
  await resumeCart({},local,async()=>{
    local.data.set('cart','{"1":4}')
    return {items:[{id:1,qty:2}]}
  })
  assert.equal(local.getItem('cart'),'{"1":4}')
})

test('cart merges visible lines without discarding unavailable items',async()=>{
  const local=storage()
  local.setItem=(k,v)=>local.data.set(k,v)
  local.data.set('cart','{"1":2,"7":3}')
  await resumeCart({},local,async payload=>{
    assert.deepEqual(payload.items,{1:2})
    return {items:[{id:1,qty:2}]}
  },{1:2})
  assert.equal(local.getItem('cart'),'{"7":3}')
})

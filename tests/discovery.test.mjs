import test from 'node:test'
import assert from 'node:assert/strict'
import {matching,under,recentItems} from '../app/discovery.mjs'
const item={id:1,name:'Café – Phone-Stand',category:'Kitchen',currency:'USD',cents:1499}
test('words across name and department in any order',()=>{
  assert.deepEqual(matching([item],'stand CAFE kit phone'),[item])
  assert.deepEqual(matching([item],'stand watch'),[])
  assert.deepEqual(matching([item],'---'),[])
})
test('strict budget excludes conditional prices and other currencies',()=>{
  assert.ok(under(item,15))
  assert.ok(!under({...item,cents:1500},15))
  assert.ok(!under({...item,original_cents:2500,minimum_cents:5000},15))
  assert.ok(!under({...item,currency:'AZN'},15))
})
test('recent keeps six unique current items in viewing order',()=>{
  const items=Array.from({length:7},(_,id)=>({id}))
  assert.deepEqual(recentItems(items,[8,6,6,5,4,3,2,1,0]).map(x=>x.id),[6,5,4,3,2,1])
  assert.deepEqual(recentItems(items,null),[])
})

test('recommendations prefer shared category and words and omit unavailable items',async()=>{
  const {related}=await import('../app/discovery.mjs')
  const rows=[item,{...item,id:2,name:'Cup'},{...item,id:3,name:'Phone mount'},{...item,id:4,in_stock:false},{...item,id:5,category:'Other'}]
  assert.deepEqual(related(rows,item).map(x=>x.id),[3,2,5])
})

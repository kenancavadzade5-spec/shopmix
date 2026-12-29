import test from 'node:test'
import assert from 'node:assert/strict'
import {syncCJSnapshot} from '../api/cj-sync.mjs'

test('six-hour sync refreshes only CJ stock, cost and the same carrier rate',async()=>{
  const rows=[
    {pid:'p1',vid:'v1',sku:'S1',origin:'CN',zip:'90001',carrier:'Carrier A',stock:5,cost:100,
      shipping:400,cents:2000,published:false,version:'1'},
    {pid:'p2',vid:'v2',sku:'S2',origin:'CN',zip:'90001',carrier:'Carrier B',stock:4,cost:200,
      shipping:500,cents:3000,published:false,version:'2'},
    {pid:'p3',vid:'v3',sku:'S3',origin:'CN',zip:'90001',carrier:'Carrier C',stock:1,cost:300,
      shipping:600,cents:4000,published:false,version:'3'}
  ]
  const updates=[]
  const result=await syncCJSnapshot(rows,{
    lookup:async(_key,pid)=>({pid,variants:[{vid:`v${pid.slice(1)}`,sku:`S${pid.slice(1)}`,cost:250}]}),
    quote:async(vid)=>vid==='v1'?{stock:9,methods:[{carrier:'Carrier A',shipping:450}]}:
      vid==='v2'?{stock:0,methods:[]}:{stock:2,methods:[{carrier:'Different carrier',shipping:700}]},
    update:async payload=>updates.push(payload)
  })
  assert.deepEqual(result,{total:3,synced:2,zeroStock:1,skipped:1,failed:0})
  assert.deepEqual(updates,[
    {op:'sync',vid:'v1',origin:'CN',version:'1',stock:9,cost:250,shipping:450,carrier:'Carrier A'},
    {op:'sync',vid:'v2',origin:'CN',version:'2',stock:0,cost:250,shipping:500,carrier:'Carrier B'}
  ])
  assert.ok(updates.every(row=>!('cents' in row) && !('published' in row)))
})

test('a transient CJ failure skips only that product and leaves its saved values alone',async()=>{
  const updates=[]
  const result=await syncCJSnapshot([
    {pid:'p1',vid:'v1',sku:'S1',origin:'CN',zip:'90001',carrier:'Carrier A',version:'1'},
    {pid:'p2',vid:'v2',sku:'S2',origin:'CN',zip:'90001',carrier:'Carrier B',version:'2'}
  ],{
    lookup:async(_key,pid)=>{if(pid==='p1')throw Error('private supplier details');return{pid,variants:[{vid:'v2',sku:'S2',cost:200}]}},
    quote:async()=>({stock:3,methods:[{carrier:'Carrier B',shipping:500}]}),
    update:async payload=>updates.push(payload)
  })
  assert.deepEqual(result,{total:2,synced:1,zeroStock:0,skipped:0,failed:1})
  assert.equal(updates.length,1)
  assert.equal(updates[0].vid,'v2')
})

import test from 'node:test'
import assert from 'node:assert/strict'
import {adminRPC} from '../app/admin/rpc.mjs'
import {imageURL,cjRequest} from '../app/admin/cj.mjs'

test('CJ CDN input is restricted to image files over HTTPS',()=>{
  assert.equal(imageURL('https://cf.cjdropshipping.com/photo.jpg'),'https://cf.cjdropshipping.com/photo.jpg')
  for (const value of ['http://cf.cjdropshipping.com/a.jpg','https://other.example/a.jpg',
    'https://cf.cjdropshipping.com/a.svg','https://cf.cjdropshipping.com:8443/a.jpg'])
    assert.equal(imageURL(value),undefined)
})

test('non-admin requests cannot spend CJ API quota',async t=>{
  const mock=t.mock.method(global,'fetch',async url=>{
    assert.match(url,/supabase.co\/rest\/v1\/rpc\/shopmix_admin$/)
    return Response.json({},{status:403})
  })
  assert.equal((await adminRPC('member',{op:'cjLookup',key:'pid',value:'test'})).status,403)
  assert.equal(mock.mock.callCount(),1)
})

test('CJ credentials, product and freight are server-verified; only a local product is saved',async t=>{
  const oldKey=process.env.CJ_API_KEY
  const oldToken=process.env.CJ_ACCESS_TOKEN
  delete process.env.CJ_ACCESS_TOKEN
  process.env.CJ_API_KEY='local-test-key'
  t.after(()=>{
    if(oldKey===undefined)delete process.env.CJ_API_KEY
    else process.env.CJ_API_KEY=oldKey
    if(oldToken!==undefined)process.env.CJ_ACCESS_TOKEN=oldToken
  })
  const paths=[]
  let disconnect=false
  let inventory
  t.mock.method(global,'fetch',async(url,opts)=>{
    const target=new URL(url)
    if (disconnect) {
      disconnect=false
      throw new TypeError('sensitive network details')
    }
    assert.equal(target.origin,'https://developers.cjdropshipping.com')
    const path=target.pathname.split('/v1/')[1]
    paths.push(path)
    const ok=data=>Response.json({code:200,result:true,data})
    if(path==='authentication/getAccessToken'){
      assert.deepEqual(JSON.parse(opts.body),{apiKey:'local-test-key'})
      return ok({accessToken:'local-token',accessTokenExpiryDate:'2099-01-01T00:00:00Z'})
    }
    assert.equal(opts.headers['CJ-Access-Token'],'local-token')
    assert.equal(opts.redirect,'error')
    if (path==='product/query') return ok({pid:'p1',productNameEn:'Demo',productImageSet:['https://cf.cjdropshipping.com/a.jpg'],
      variants:[{vid:'v1',variantSku:'SKU1',variantKey:'Blue',variantSellPrice:'10.25'}]})
    if (path==='product/stock/queryByVid') {
      if (inventory) return ok(inventory)
      const attempt=paths.filter(p=>p===path).length
      if (attempt===2) throw new DOMException('timeout','TimeoutError')
      if (attempt===3) return Response.json({code:1602001,result:false})
      return ok([{countryCode:'US',totalInventoryNum:50},{countryCode:'CN',totalInventoryNum:4}])
    }
    if (path==='product/variant/queryByVid') {
      assert.equal(target.searchParams.get('vid'),'v1')
      assert.equal(target.searchParams.get('features'),'enable_inventory')
      return ok({vid:'v1',pid:'p1',inventories:[{countryCode:'CN',totalInventory:4},{countryCode:'US',totalInventory:80}]})
    }
    assert.equal(path,'logistic/freightCalculate')
    assert.deepEqual(JSON.parse(opts.body),{startCountryCode:'CN',endCountryCode:'US',zip:'10001',products:[{vid:'v1',quantity:1}]})
    return ok([null,{logisticName:' ',totalPostageFee:0},{logisticName:'Example',totalPostageFee:4.25,logisticPrice:4},{logisticName:'Missing cost'}])
  })
  const product=await (await cjRequest({op:'cjLookup',key:'pid',value:'p1'})).json()
  assert.equal(product.variants[0].cost,1025)
  assert.doesNotMatch(JSON.stringify(product),/local-token|local-test-key/)
  const input={vid:'v1',pid:'p1',sku:'SKU1',origin:'CN',zip:'10001',carrier:'Example',
    photo:'cj-image/a.jpg',name:'Demo · Blue',category:'Test',cents:2100,published:false,version:'1'}
  const quote=await (await cjRequest({...input,op:'cjQuote'})).json()
  assert.equal(quote.stock,4)
  assert.equal(quote.methods.length,1)
  assert.equal(quote.methods[0].shipping,425)
  const request={...input,op:'cjImport',pid:'p1',cost:1025,shipping:425,carrier:'Example',photo:product.images[0],stock:999,cents:2100}
  let saved, writes=0
  disconnect=true
  const warnings=t.mock.method(console,'warn',()=>{})
  const response=await cjRequest(request,row=>{writes++;saved=row;return Response.json({id:1})})
  assert.equal(writes,1)
  assert.deepEqual(warnings.mock.calls[0].arguments,['[CJ]','product/query','network failure'])
  assert.equal(response.status,200)
  assert.equal(saved.stock,4)
  assert.equal(saved.cents-saved.cost-saved.shipping,650)
  const stale=await cjRequest({...request,cost:1},assert.fail)
  assert.equal(stale.status,422)
  assert.ok(paths.filter(p=>p==='product/variant/queryByVid').length>=2)
  const conflict=await cjRequest(request,()=>Response.json({code:'PT409'},{status:409}))
  assert.match((await conflict.json()).error,/Import conflict/)
  const errors=t.mock.method(console,'error',()=>{})
  const uncertain=await cjRequest(request,()=>{writes++;throw new TypeError('sensitive details')})
  assert.equal(writes,2)
  assert.match((await uncertain.json()).error,/confirm the save/)
  assert.deepEqual(errors.mock.calls[0].arguments,['[CJ]','database save','TypeError'])
  const missing=await cjRequest({...input,op:'cjSync',pid:undefined},assert.fail)
  assert.equal(missing.status,422)
  inventory=[{countryCode:'CN',vid:'v1',totalInventoryNum:0}]
  const zero=await cjRequest({...input,op:'cjSync'},row=>Response.json(row))
  assert.equal((await zero.json()).stock,0)
  inventory=[{countryCode:'CN',vid:'v1',totalInventoryNum:4}]
  const sync=await cjRequest({...input,op:'cjSync'},row=>Response.json(row))
  assert.equal(sync.status,200)
  const synced=await sync.json()
  assert.equal(synced.op,'save')
  assert.equal(synced.stock,4)
  assert.equal(synced.cost,1025)
  assert.equal(synced.shipping,425)
  assert.equal(synced.cents,2100)
  assert.equal(synced.published,false)
  assert.equal(paths.filter(p=>p==='authentication/getAccessToken').length,1)
  assert.ok(paths.every(p=>!p.includes('order')))
})

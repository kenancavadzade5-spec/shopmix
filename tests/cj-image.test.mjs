import test from 'node:test'
import assert from 'node:assert/strict'
import {GET} from '../app/cj-image/[key]/route.js'

const image=url=>GET(null,{params:Promise.resolve({key:Buffer.from(url).toString('base64url')})})

test('CJ images reject external hosts, oversize bodies and upstream failures',async t=>{
  const url='https://cf.cjdropshipping.com/item.png'
  const request=t.mock.method(global,'fetch',async()=>{throw new Error('offline')})
  assert.equal((await image('https://example.org/item.png')).status,404)
  assert.equal(request.mock.callCount(),0)
  assert.equal((await image(url)).status,502)
  const headers={'content-type':'image/png'}
  let cancelled=false
  request.mock.mockImplementation(async()=>new Response(new ReadableStream({
    cancel(){cancelled=true}
  }),{headers:{...headers,'content-length':'9000000'}}))
  assert.equal((await image(url)).status,413)
  assert.ok(cancelled)
  request.mock.mockImplementation(async()=>new Response(new Uint8Array(8388609),{headers}))
  assert.equal((await image(url)).status,413)
  request.mock.mockImplementation(async()=>new Response('image',{headers}))
  const res=await image(url)
  assert.equal(res.status,200)
  assert.equal(res.headers.get('x-content-type-options'),'nosniff')
})

import test from 'node:test'
import assert from 'node:assert/strict'
import {orderEmail} from '../api/order-email.mjs'
import {mailConfig,processOne} from '../api/mail-queue.mjs'

const env={
  SUPABASE_URL:'https://local-fixture.supabase.co', SUPABASE_SECRET_KEY:'sb_secret_test',
  RESEND_API_KEY:'test-only-resend', RESEND_FROM:'ShopMix <orders@example.test>',
  SITE_URL:'https://example.test'
}
const config=mailConfig(env)
function fixture(event='received'){
  return {
    lease:'local-lease',expires_at:new Date(Date.now()+120000).toISOString(),
    order_id:'a1b2c3d4-0000-4000-8000-123456789abc',event,
    snapshot:{
      ordered_at:'2026-10-31T02:00:00.000Z',email:'customer@example.test',recipient:'Alex <script> & Co',
      details:{currency:'USD',subtotal:4000,delivery:0,discount:500,total:3500,code:'SAVE5',
        items:[{name:'Travel bag <img src=x>',qty:2,cents:2000}]}
    }
  }
}

test('five distinct English notifications include a wordmark, order details and a text alternative',()=>{
  const subjects=new Set()
  for(const event of ['received','confirmed','shipped','delivered','cancelled']){
    const message=orderEmail(fixture(event),config)
    subjects.add(message.subject)
    assert.deepEqual(message.to,['customer@example.test'])
    assert.match(message.html,/aria-label="ShopMix.com"/)
    assert.match(message.html,/Alex &lt;script&gt; &amp; Co/)
    assert.doesNotMatch(message.html,/<script>|<img src=x>/)
    for (const value of ['#A1B2C3D4','Travel bag','2 × $20.00 USD','SAVE5','$35.00 USD','Free','https://example.test/profile?orders=1']) {
      assert.ok(message.html.includes(value))
      assert.ok(message.text.includes(value))
    }
    assert.doesNotMatch(message.html,/test-only-resend|sb_secret|payment successful|refund issued/i)
  }
  assert.equal(subjects.size,5)
})

test('legacy orders retain AZN and unsafe snapshots fail closed',()=>{
  const job=fixture()
  delete job.snapshot.details.currency
  job.snapshot.details.delivery=500
  job.snapshot.details.total=4000
  assert.match(orderEmail(job,config).html,/40.00 AZN/)
  job.snapshot.email='first@example.test,second@example.test'
  assert.throws(()=>orderEmail(job,config))
  assert.throws(()=>mailConfig({...env,RESEND_API_KEY:''}))
  assert.throws(()=>mailConfig({...env,SITE_URL:'http://example.test'}))
})

function fakeQueue(job,reply) {
  const sent=[],finished=[]
  async function transport(url,options){
    const data=JSON.parse(options.body)
    assert.equal(options.redirect,'error')
    if(url==='https://api.resend.com/emails') {
      assert.equal(options.headers.Authorization,'Bearer '+config.key)
      assert.equal(options.headers.apikey,undefined)
      sent.push({key:options.headers['Idempotency-Key'],body:options.body})
      return reply()
    }
    assert.equal(options.headers.apikey,config.secret)
    assert.equal(options.headers.Authorization,undefined)
    if(url===config.db+'/rest/v1/rpc/shopmix_claim_email') return Response.json(job)
    assert.equal(url,config.db+'/rest/v1/rpc/shopmix_finish_email')
    finished.push(data)
    return Response.json(true)
  }
  return {sent,finished,transport}
}

test('a timeout followed by a retry reuses exactly the same Resend key and payload',async()=>{
  const job=fixture('shipped')
  const first=fakeQueue(job,()=>{throw Error('simulated timeout')})
  assert.equal(await processOne(config,first.transport),'retry')
  assert.equal(first.finished[0].retry,true)
  const next=fakeQueue({...job,lease:'new'},()=>Response.json({id:'local-id'}))
  assert.equal(await processOne(config,next.transport),'accepted')
  assert.deepEqual(first.sent,next.sent)
  assert.equal(next.sent[0].key,'shopmix/order/'+job.order_id+'/shipped')
  assert.deepEqual(next.finished,[{ticket:'new',provider:'local-id',failure:null,retry:false}])
})

test('only transient provider failures are retried',async()=>{
  for (const [status,expected] of [[429,'retry'],[503,'retry'],[422,'failed'],[409,'failed']]){
    const mock=fakeQueue(fixture(),()=>Response.json({message:'redacted'},{status}))
    assert.equal(await processOne(config,mock.transport),expected)
    assert.equal(mock.finished[0].failure,'resend_'+status)
  }
})

test('idle, invalid and stale jobs never reach the mail provider',async()=>{
  const idle=fakeQueue(null,assert.fail)
  assert.equal(await processOne(config,idle.transport),'idle')
  const invalid=fakeQueue(fixture('other'),assert.fail)
  assert.equal(await processOne(config,invalid.transport),'failed')
  assert.equal(invalid.sent.length,0)
  const stale=fakeQueue({...fixture(),expires_at:new Date(0).toISOString()},assert.fail)
  await assert.rejects(processOne(config,stale.transport),/Expired/)
  assert.equal(stale.sent.length,0)
})

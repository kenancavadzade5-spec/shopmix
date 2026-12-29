import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {PGlite} from '@electric-sql/pglite'
import {answer,openAI} from '../app/api/shopmix-ai/engine.mjs'
import {demoState} from '../app/api/shopmix-ai/usage.mjs'
const items=['Phone stand','Dog brush','Cup','Cup set'].map((name,i)=>({id:i+1,name,category:i<2?'Home':'Kitchen',currency:'USD',cents:(i+1)*1000,stock:[true,null,false,true][i]}))
const ask=(message,ids,select)=>answer({message,ids},items,select)
test('budget, stock and unknown products',async()=>{
  assert.deepEqual((await ask('Under $20')).products.map(x=>x.id),[1])
  assert.deepEqual((await ask('in stock under $25')).products.map(x=>x.id),[1])
  assert.deepEqual((await ask('Kitchen')).products.map(x=>x.id),[4])
  assert.equal((await ask('unicorn')).products.length,0)
  assert.equal((await ask('dog brush')).products[0].stock,'Stock unconfirmed')
})
test('comparison and policies',async()=>{
  assert.match((await ask('Compare these two',[1,2])).text,/10.00 USD/)
  assert.equal((await ask('Compare phone stand and dog brush')).products.length,2)
  assert.equal((await ask('Shipping costs')).link,'/shipping')
  assert.equal((await ask('Returns')).link,'/refund')
})
test('provider cannot inject unlisted, unavailable or over-budget rows',async()=>{
  const r=await ask('under $25',[],async()=>[888,3,4,1,1])
  assert.deepEqual(r.products.map(x=>x.id),[1])
  assert.equal((await ask('Phone stand',[],async()=>{throw Error()})).fallback,true)
})
test('responses request is server-only, structured and parsed',async t=>{
  t.mock.method(globalThis,'fetch',async(url,init)=>{
    assert.equal(url,'https://api.openai.com/v1/responses')
    const body=JSON.parse(init.body)
    assert.equal(body.store,false)
    assert.equal(body.text.format.strict,true)
    return Response.json({output:[{content:[{type:'output_text',text:'{"language":"en","query":"brush","ids":[2]}'}]}]})
  })
  assert.deepEqual((await openAI('brush',items,[])).ids,[2])
})
test('demo minute and daily limits, disabled state and rollover',()=>{
  const use=demoState(),claim={op:'claim',visitor:'x'}
  for(let i=0;i<8;i++)assert.equal(use(claim,0).used,i+1)
  assert.equal(use(claim,0).status,429)
  use({op:'save',limit:8,enabled:true},0)
  assert.equal(use(claim,60000).status,429)
  assert.equal(use(claim,86400000).used,1)
  use({op:'save',limit:8,enabled:false})
  assert.equal(use(claim).status,403)
})
test('database gate restricts roles, hides draft stock and atomically caps daily usage',async()=>{
  const db=new PGlite()
  try{
    await db.exec(`create role anon;create role authenticated;create role service_role;create schema shopmix_private;
      create table public.products(id integer,published boolean);
      create table shopmix_private.cj_variants(product_id integer,stock integer,stock_checked_at timestamptz);
      insert into products values(1,true),(2,false),(3,true);
      insert into shopmix_private.cj_variants values(1,2,now()),(2,9,now()),(3,0,now());
    `)
    await db.exec(readFileSync(new URL('../supabase/migrations/20261229180000_shopmix_ai.sql',import.meta.url),'utf8'))
    const run=async payload=>(await db.query('select public.shopmix_ai($1::jsonb) as data',[JSON.stringify({scope:'preview',...payload})])).rows[0].data
    await db.exec('set role anon')
    await assert.rejects(run({op:'read'}))
    await db.exec('reset role;set role service_role')
    assert.deepEqual(await run({op:'stock'}),{1:true,3:false})
    await run({op:'save',enabled:true,limit:1})
    const claim={op:'claim',visitor:'x'}
    assert.equal((await run(claim)).used,1)
    assert.equal((await run(claim)).status,429)
    await run({op:'save',enabled:false,limit:2})
    assert.equal((await run(claim)).status,403)
  }finally{await db.close()}
})

test('inclusive range and budget constraints on contextual comparison',async()=>{
  assert.deepEqual((await ask('between $15 and $25')).products.map(x=>x.id),[2])
  assert.deepEqual((await ask('Compare first two',[1,2,4])).products.map(x=>x.id),[1,2])
})

test('latest language, exact prices and stock labels across turns',async t=>{
  const replies=[
    {language:'az',query:'compare these two',ids:[1,2]},
    {text:'{item} {price} daha ucuzdur.',available:'Stokda var',unknown:'Stok təsdiqlənməyib'},
    {language:'tr',query:'returns',ids:[]},
    {text:'Önce bizimle iletişime geçin.',policyLabel:'İade koşulları'},
    {language:'en',query:'under $15',ids:[1,2]}
  ]
  t.mock.method(globalThis,'fetch',async()=>Response.json({output:[{content:[{type:'output_text',text:JSON.stringify(replies.shift())}]}]}))
  const a=await answer({message:'İkisini müqayisə et',ids:[1,2]},items,openAI)
  assert.equal(a.text,'Phone stand $10.00 USD daha ucuzdur.')
  assert.equal(a.products[1].stock,'Stok təsdiqlənməyib')
  const b=await answer({message:'İade nasıl yapılır?',language:a.language},items,openAI)
  assert.equal(b.link,'/refund')
  assert.equal(b.policyLabel,'İade koşulları')
  const c=await answer({message:'under $15',language:b.language},items,openAI)
  assert.equal(c.language,'en')
  assert.equal(c.products.length,1)
})

test('Turkish and Azerbaijani switch immediately despite previous language',async()=>{
  const {explicitLanguage}=await import('../app/api/shopmix-ai/engine.mjs')
  assert.equal(explicitLanguage('İade nasıl yapılır?'),'tr')
  assert.equal(explicitLanguage('İkisini müqayisə et'),'az')
  assert.equal(explicitLanguage('25 doların altında bir telefon standı önerir misin?'),'tr')
  assert.equal(explicitLanguage('25 dollardan ucuz telefon altlığı var?'),'az')
  assert.equal(explicitLanguage('Under $20'),null)
})

test('standalone greetings are conversational in demo and live without recommendations',async()=>{
  for(const [message,language] of [['Salam! 😊','az'],['Merhaba','tr'],['Hello','en'],['Привет','ru']]){
    for(const provider of [null,openAI]){
      const result=await answer({message},items,provider)
      assert.equal(result.language,language)
      assert.equal(result.products.length,0)
      assert.ok(result.text.endsWith('?'))
    }
  }
})
test('small talk uses recent conversation but product requests stay catalog-backed',async t=>{
  const history=[['customer','Salam'],['assistant','Salam! Necəsən?']]
  const replies=[
    {language:'az',query:'chat',dialogue:'Yaxşıyam, təşəkkür edirəm!',ids:[]},
    {language:'en',query:'phone stand',dialogue:'not used',ids:[1]}
  ]
  t.mock.method(globalThis,'fetch',async(url,init)=>{
    assert.deepEqual(JSON.parse(JSON.parse(init.body).input).history,history)
    return Response.json({output:[{content:[{type:'output_text',text:JSON.stringify(replies.shift())}]}]})
  })
  const a=await answer({message:'Yaxşıyam, sən?',history},items,openAI)
  assert.equal(a.text,'Yaxşıyam, təşəkkür edirəm!')
  assert.deepEqual(a.products,[])
  const b=await answer({message:'Hi, I need a phone stand',history},items,openAI)
  assert.equal(b.products[0].name,'Phone stand')
  assert.notEqual(b.text,'not used')
})

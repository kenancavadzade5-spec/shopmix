import test from 'node:test'
import assert from 'node:assert/strict'
import {origin,pageMetadata,productMetadata,productSchema,sitemapEntries,policyMetadata} from '../app/seo.mjs'

const item={id:101,slug:'travel-bag',name:'Travel bag',category:'Accessories',photo:'bag.png',currency:'USD',cents:1250}

test('preview pages cannot be indexed, including product pages',()=>{
  const old=process.env.VERCEL_ENV
  try {
    process.env.VERCEL_ENV='preview'
    for (const page of [pageMetadata('/'),productMetadata(item)]) assert.equal(page.robots.index,false)
  } finally {
    if(old===undefined) delete process.env.VERCEL_ENV
    else process.env.VERCEL_ENV=old
  }
})

test('only public pages are indexable and every page has distinct social metadata',()=>{
  const paths=['/','/login','/profile','/admin','/wishlist','/cart','/checkout','/payment']
  const titles=new Set()
  for(const path of paths) {
    const page=pageMetadata(path)
    assert.equal(page.robots.index,path==='/')
    assert.equal(page.robots.follow,path==='/')
    assert.equal(page.alternates.canonical,new URL(path,origin).href)
    assert.equal(page.openGraph.url,page.alternates.canonical)
    assert.equal(page.openGraph.title,page.title.absolute)
    assert.ok(page.description && page.openGraph.description===page.description)
    assert.ok(page.openGraph.images[0].url.startsWith(origin.origin+'/'))
    titles.add(page.title.absolute)
  }
  assert.equal(titles.size,paths.length)
})

test('product canonical, schema, OG and image sitemap refer to the same public item',()=>{
  const page=productMetadata(item)
  const schema=productSchema(item)
  const entries=sitemapEntries([item,{...item,slug:'draft',published:false}])
  assert.equal(entries.length,6)
  assert.equal(entries.at(-1).url,page.alternates.canonical)
  assert.deepEqual(entries.at(-1).images,schema.image)
  assert.equal(schema.url,page.openGraph.url)
  assert.equal(schema.image[0],page.openGraph.images[0].url)
  assert.equal(schema.offers.price,'12.50')
  assert.equal(schema.offers.priceCurrency,'USD')
  assert.equal(schema.aggregateRating,undefined)
})

test('policies stay available without published products and draft copy stays private',()=>{
  const entries=sitemapEntries([{...item,published:false}])
  assert.equal(entries.length,5)
  for(const key of ['shipping','refund','privacy','terms']) {
    const page=policyMetadata(key)
    assert.ok(entries.some(p=>p.url===page.alternates.canonical))
    assert.ok(page.description)
  }
  const draft={...item,seo_title:'Travel organizer',description:'Bag details',seo_description:'Travel summary'}
  assert.match(productMetadata(draft).title.absolute,/Travel organizer/)
  assert.equal(productMetadata(draft).description,'Travel summary')
  assert.equal(productSchema(draft).description,'Bag details')
})

test('conditional discounts and legacy prices are not advertised as unconditional USD deals',()=>{
  assert.equal(productSchema({...item,currency:'AZN'}).offers,undefined)
  assert.equal(productSchema({...item,minimum_cents:5000,original_cents:1550}).offers.price,'15.50')
  assert.equal(productSchema({...item,cents:0}).offers.price,'0.00')
})

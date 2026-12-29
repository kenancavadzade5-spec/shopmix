// Server-only supplier client. Storefront code must never import this module.
const base = 'https://developers.cjdropshipping.com/api2.0/v1/'
const identifier = value => typeof value === 'string' && /^[A-Za-z0-9_. -]{1,200}$/.test(value)
class CJError extends Error {}
class CJStockUnavailable extends CJError {}
function requireValue(ok, message) {
  if (!ok) throw new CJError(message)
}

let cached, pending
let nextSlot=0
async function call(path, token, body, retry=true) {
  // Use CJ's lowest account limit. Bound the queue so bursts fail quickly.
  const now=Date.now()
  const delay=Math.max(0,nextSlot-now)
  requireValue(delay<5000,'CJ is busy. Retry in a few seconds.')
  nextSlot=now+delay+1050
  if (delay) await new Promise(resolve=>setTimeout(resolve,delay))
  const endpoint=path.split('?')[0]
  let result, status
  try {
    const response = await fetch(base + path, {
      method:body ? 'POST' : 'GET', cache:'no-store', redirect:'error',
      signal:AbortSignal.timeout(12000),
      headers:{'Content-Type':'application/json', ...(token ? {'CJ-Access-Token':token} : {})},
      body:body ? JSON.stringify(body) : undefined
    })
    status=response.status
    if (status===401) cached=undefined
    requireValue(response.ok, 'CJ is unavailable. Check API access and rate limits.')
    result=await response.json()
  } catch(error) {
    // Never log URLs, headers, request bodies or supplier error text.
    const reason=error instanceof SyntaxError ? 'invalid JSON' :
      error?.name==='TimeoutError' ? 'timeout' : error instanceof CJError ? status : 'network failure'
    console.warn('[CJ]',endpoint,reason)
    if (endpoint==='product/stock/queryByVid' && (!(error instanceof CJError) || status>=500))
      throw new CJStockUnavailable('CJ variant inventory is unavailable.')
    if (retry && ['product/query','product/variant/queryByVid','logistic/freightCalculate'].includes(endpoint)
        && (status>=500 || !(error instanceof CJError)))
      return call(path,token,body,false)
    if (error instanceof CJError) throw error
    throw new CJError(`CJ ${endpoint} failed (${reason}). Refresh and try again.`)
  }
  if (endpoint==='product/stock/queryByVid' && result?.code===1602001)
    throw new CJStockUnavailable('CJ could not find inventory by variant ID.')
  requireValue(result?.result === true && result.code===200 && result.data != null,
    'CJ rejected the request. Check the identifier, account permissions and shipping route.')
  return result.data
}

async function token() {
  if (process.env.CJ_ACCESS_TOKEN) return process.env.CJ_ACCESS_TOKEN
  const apiKey=process.env.CJ_API_KEY
  requireValue(apiKey, 'Configure CJ_API_KEY on the server before importing.')
  if (cached?.until > Date.now()) return cached.value
  if (!pending) pending=call('authentication/getAccessToken',null,{apiKey}).then(data=>{
    requireValue(data.accessToken,'CJ authentication failed.')
    cached={value:data.accessToken,until:Date.parse(data.accessTokenExpiryDate)-300000}
    return cached.value
  }).finally(()=>{pending=undefined})
  return pending
}

export function imageURL(value) {
  try {
    const url=new URL(value)
    if (url.protocol==='https:' && !url.port && !url.username && !url.password &&
        ['cf.cjdropshipping.com','cbu01.alicdn.com'].includes(url.hostname) &&
        /\.(jpe?g|webp|png|avif)$/i.test(url.pathname) && url.href.length<=1000)
      return url.href
  } catch {}
}
function imagePath(url) {
  return 'cj-image/'+Buffer.from(url).toString('base64url')
}
function cents(value) {
  if (!/^\d{1,7}(\.\d+)?$/.test(String(value))) return null
  // Round fractional supplier cents up rather than understating cost.
  const [whole,fraction='']=String(value).split('.')
  return Number(whole)*100 + Number(fraction.padEnd(2,'0').slice(0,2)) + Number(/[1-9]/.test(fraction.slice(2)))
}

export async function lookup(key,value) {
  requireValue(['pid','productSku','variantSku'].includes(key) && identifier(value),'Enter a CJ product ID or SKU.')
  const row=await call('product/query?'+new URLSearchParams({[key]:value}),await token())
  requireValue(identifier(row.pid) && Array.isArray(row.variants),'No CJ variants found.')
  const images=[...new Set([row.bigImage,...(Array.isArray(row.productImageSet)?row.productImageSet:[])]
    .map(imageURL).filter(Boolean))].slice(0,24).map(imagePath)
  const variants=row.variants.filter(v=>identifier(v?.vid)).map(v=>{
    const image=imageURL(v.variantImage)
    return {vid:v.vid,sku:v.variantSku,label:v.variantKey || v.variantNameEn || v.variantSku,
      cost:cents(v.variantSellPrice),photo:image ? imagePath(image) : null}
  })
  requireValue(variants.length,'No CJ variants found.')
  return {pid:row.pid,name:row.productNameEn || row.productSku,category:row.categoryName || '',images,variants}
}

export async function inventory(vid,origin,pid) {
  requireValue(identifier(vid) && /^[A-Z]{2}$/.test(origin),'Invalid warehouse origin.')
  const access=await token()
  let rows
  try {
    rows=await call('product/stock/queryByVid?'+new URLSearchParams({vid}),access)
  } catch(error) {
    if (!(error instanceof CJStockUnavailable)) throw error
    const variant=await call('product/variant/queryByVid?'+new URLSearchParams({vid,features:'enable_inventory'}),access)
    requireValue(variant?.vid===vid && (!pid || variant.pid===pid),'CJ variant mismatch.')
    requireValue(Array.isArray(variant.inventories) && variant.inventories.length,'CJ did not confirm inventory for this variant.')
    rows=variant.inventories.map(item=>({countryCode:item?.countryCode,totalInventoryNum:item?.totalInventory}))
  }
  // A missing or unrelated response must never unpublish a product as zero stock.
  requireValue(Array.isArray(rows),'CJ did not return warehouse inventory.')
  const warehouses=rows.filter(r=>r?.countryCode===origin && (!r.vid || r.vid===vid))
  requireValue(warehouses.length,'CJ did not confirm stock for this warehouse and variant.')
  requireValue(warehouses.every(r=>Number.isSafeInteger(r.totalInventoryNum) && r.totalInventoryNum>=0),'CJ stock is unavailable.')
  const stock=warehouses.reduce((sum,r)=>sum+r.totalInventoryNum,0)
  requireValue(stock<=2147483647,'CJ stock is outside the supported range.')
  return stock
}

export async function freight(origin,zip,products) {
  const access=await token()
  const rates=await call('logistic/freightCalculate',access,{
    startCountryCode:origin,endCountryCode:'US',zip,products
  })
  requireValue(Array.isArray(rates),'CJ freight is unavailable.')
  const methods=rates.filter(rate=>typeof rate?.logisticName==='string' && rate.logisticName.trim()).map(rate=>{
    let shipping=cents(rate.totalPostageFee)
    if (rate.totalPostageFee==null) {
      const parts=[rate.logisticPrice,rate.taxesFee??0,rate.clearanceOperationFee??0,rate.tariff??0].map(cents)
      if (!parts.includes(null)) shipping=parts.reduce((sum,n)=>sum+n,0)
    }
    return {carrier:rate.logisticName,shipping,days:rate.logisticAging}
  }).filter(m=>m.carrier && m.shipping!==null).sort((a,b)=>a.shipping-b.shipping)
  return methods
}

export async function quote(vid,origin,zip,pid) {
  requireValue(/^\d{5}$/.test(zip),'Enter a US ZIP code.')
  const stock=await inventory(vid,origin,pid)
  return {stock,methods:stock?await freight(origin,zip,[{vid,quantity:1}]):[]}
}

export async function wallet() {
  const {amount}=await call('shopping/pay/getBalance',await token())
  requireValue(/^\d+(\.\d+)?$/.test(String(amount))&&Number.isFinite(Number(amount)),'Invalid CJ balance.')
  return {amount:String(amount),currency:'USD',checkedAt:new Date().toISOString()}
}

export async function cjDetail(orderId) {
  return call('shopping/order/getOrderDetail?'+new URLSearchParams({orderId}),await token())
}

export async function createUnpaidOrder(body) {
  requireValue(process.env.CJ_FULFILLMENT_LIVE==='true' && body.payType===3,'Live fulfillment disabled.')
  return call('shopping/order/createOrderV2',await token(),body,false)
}

export async function cjRequest(input,save) {
  let stage='product lookup'
  try {
    if (input.op==='cjLookup') return Response.json(await lookup(input.key,input.value))
    const {vid,origin,zip}=input
    if (input.op==='cjSync' || input.op==='cjUnpublish') {
      const sync=input.op==='cjSync'
      stage='inventory'
      if (!sync) {
        stage='database save'
        return await save({op:'unpublish',vid,origin,version:input.version})
      }
      requireValue(identifier(input.pid) && /^\d{5}$/.test(zip) && identifier(input.carrier),
        'Refresh this CJ product before syncing stock and cost.')
      const product=await lookup('pid',input.pid)
      const variant=product.variants.find(item=>item.vid===vid)
      requireValue(variant && variant.sku===input.sku && variant.cost!==null,
        'CJ variant or supplier price changed. Review the product before syncing.')
      stage='stock and shipping'
      const {stock,methods}=await quote(vid,origin,zip,product.pid)
      if (!stock) {
        stage='database save'
        return await save({op:'sync',vid,origin,version:input.version,stock:0})
      }
      const method=methods.find(item=>item.carrier===input.carrier)
      requireValue(method,'The saved shipping method is no longer available. Review rates before syncing.')
      stage='database save'
      return await save({op:'save',pid:product.pid,vid,sku:variant.sku,variant:variant.label,
        photo:input.photo,name:input.name,category:input.category,cents:input.cents,
        published:input.published===true,origin,zip,stock,cost:variant.cost,
        shipping:method.shipping,carrier:method.carrier,version:input.version})
    }
    if (input.op==='cjQuote') stage='stock and shipping'
    if (input.op==='cjQuote') return Response.json(await quote(vid,origin,zip))
    requireValue(input.op==='cjImport','Invalid CJ operation.')
    const product=await lookup('pid',input.pid)
    const variant=product.variants.find(v=>v.vid===vid)
    requireValue(variant && variant.cost!==null && variant.sku,'Variant price unavailable.')
    requireValue([...product.images,variant.photo].filter(Boolean).includes(input.photo),'Select a valid CJ image.')
    stage='stock and shipping'
    const {stock,methods}=await quote(vid,origin,zip,product.pid)
    const method=methods.find(m=>m.carrier===input.carrier && m.shipping===input.shipping)
    requireValue(variant.cost===input.cost && method && stock>0,'CJ cost, stock or shipping changed. Refresh the quote.')
    stage='database save'
    const response=await save({
      op:'save',pid:product.pid,vid,sku:variant.sku,variant:variant.label,photo:input.photo,
      name:input.name,category:input.category,cents:input.cents,published:input.published,
      origin,zip,stock,cost:variant.cost,shipping:method.shipping,carrier:method.carrier,
      version:input.version
    })
    if (!response.ok) {
      const {code}=await response.clone().json().catch(()=>({})) || {}
      console.warn('[CJ] database save',response.status,/^[A-Z0-9]{5}$/.test(code) ? code : 'unknown')
      if (code==='PT409' || code==='23505')
        return Response.json({error:'Import conflict. Refresh the imported variants and edit the existing entry if listed.'},{status:422})
    }
    return response
  } catch (error) {
    if (!(error instanceof CJError)) console.error('[CJ]',stage,error instanceof TypeError ? 'TypeError' : 'unexpected failure')
    return Response.json({error:error instanceof CJError ? error.message :
      stage==='database save' ? 'Could not confirm the save. Refresh imported variants before retrying.' :
      `CJ ${stage} failed. Refresh and try again.`},{status:422})
  }
}

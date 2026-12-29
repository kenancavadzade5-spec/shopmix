// Pure validation and a local simulator. No supplier, database or network imports.
const states=new Set('AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY'.split(' '))
function check(ok,code){if(!ok)throw Error(code)}
const field=(value,min,max)=>typeof value==='string'&&value.trim().length>=min&&value.length<=max&&!/[\x00-\x1f]/.test(value)
const money=n=>Number.isSafeInteger(n)&&n>=0

export function validate(job){
  const a=job.address
  check(a?.country==='US'&&states.has(a.state)&&typeof a.zip==='string'&&/^\d{5}$/.test(a.zip)&&a.zip!=='00000'
    &&field(a.name,2,50)&&field(a.city,2,50)&&field(a.street,5,400)
    &&typeof a.phone==='string'&&/^(?:\+?1)?[2-9]\d{2}[2-9]\d{6}$/.test(a.phone),'invalid_address')
  check(Array.isArray(job.lines)&&job.lines.length>0&&job.lines.length<=200,'invalid_items')
  const seen=new Set()
  for(const l of job.lines){
    check(field(l.sku,1,200)&&field(l.vid,1,200)&&field(l.pid,1,200)&&!seen.has(l.vid),'invalid_sku')
    seen.add(l.vid)
    check(Number.isInteger(l.qty)&&l.qty>0&&l.qty<=99,'invalid_quantity')
    check(money(l.cost)&&l.cost>0&&/^[A-Z]{2}$/.test(l.origin)&&l.origin===job.lines[0].origin
      &&field(l.carrier,1,50)&&l.carrier===job.lines[0].carrier,'incompatible_route')
  }
  check(money(job.shipping),'invalid_freight')
}

export async function prepare(job,provider){
  validate(job)
  const {address:a,lines}=job
  const products=[]
  for(const l of lines){
    const product=await provider.lookup('variantSku',l.sku)
    const variant=product.variants.find(v=>v.vid===l.vid&&v.sku===l.sku)
    check(product.pid===l.pid&&variant,'sku_mismatch')
    check(variant.cost===l.cost,'cost_changed')
    const stock=await provider.inventory(l.vid,l.origin,l.pid)
    check(Number.isSafeInteger(stock)&&stock>=l.qty,'insufficient_stock')
    products.push({vid:l.vid,quantity:l.qty})
  }
  const {origin,carrier}=lines[0]
  const rates=await provider.freight(origin,a.zip,products)
  check(rates.some(r=>r.carrier===carrier&&r.shipping===job.shipping),'freight_changed')
  return {orderNumber:'SM-'+job.id,payType:3,shippingZip:a.zip,shippingCountryCode:'US',
    shippingCountry:'United States',shippingProvince:a.state,shippingCity:a.city,
    shippingAddress:a.street,shippingCustomerName:a.name,shippingPhone:a.phone,
    fromCountryCode:origin,logisticName:carrier,products}
}

export const fixture={country:'US',state:'CA',city:'San Francisco',zip:'94105',street:'123 Example Street',name:'Test Shopper',phone:'+14155550123'}
export const scenarios=['success','stock','freight','sku','payment','timeout']
export async function simulate(input,prior){
  const {id,scenario,automatic}=input
  check(/^[0-9a-f-]{36}$/.test(id)&&scenarios.includes(scenario)&&typeof automatic==='boolean','invalid_test')
  if(prior)check(['ready','created','shipped','failed'].includes(prior.state),'already_completed')
  const events=[]
  const record=(state,code)=>{events.push({state,code});return state}
  const job={id,address:{...fixture,...input.address},shipping:425,lines:[{sku:input.sku,vid:'SIM-VID',pid:'SIM-PID',qty:input.qty,cost:800,origin:'US',carrier:'Test Ground'}]}
  const result={id,automatic,scenario,sku:input.sku,qty:input.qty,address:job.address,events,state:prior?.state||'new',cj:prior?.cj,tracking:prior?.tracking}
  try{
    if(!result.cj){
      check(scenario!=='payment','payment_unverified')
      await prepare(job,{
        lookup:async()=>({pid:'SIM-PID',variants:[{vid:'SIM-VID',sku:scenario==='sku'?'OTHER':'TEST-SKU-01',cost:800}]}),
        inventory:async()=>scenario==='stock'?0:12,
        freight:async()=>[{carrier:'Test Ground',shipping:scenario==='freight'?600:425}]
      })
      record('ready','simulated_payment_verified')
      record('ready','address_sku_stock_freight_checked')
      if(!automatic&&prior?.state!=='ready')return {...result,state:'ready'}
      result.cj='TEST-CJ-'+id
      result.state=record('created','simulated_order')
      if(scenario==='timeout')return {...result,state:record('uncertain','response_lost')}
      if(!automatic)return result
    }
    if(result.state==='created'){
      result.tracking='TEST-'+id.slice(0,12)
      result.state=record('shipped','simulated_tracking')
      if(!automatic)return result
    }
    result.state=record('delivered','simulated_delivery')
  }catch(e){result.state=record('failed',e.message)}
  return result
}

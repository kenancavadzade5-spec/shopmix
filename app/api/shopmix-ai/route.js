import {createHash} from 'node:crypto'
import {adminRPC} from '../../admin/rpc.mjs'
import {answer,openAI} from './engine.mjs'
import {demoState} from './usage.mjs'

const base='https://vcgtmonpbeleckvpszjd.supabase.co/rest/v1/rpc/'
const publishable='sb_publishable_nzqvQAv8PkV-Risk834AKA_jrzgylAC'
const secret=process.env.SHOPMIX_AI_DB_KEY
const live=!!process.env.OPENAI_API_KEY
const demo=globalThis.shopmixAIDemo??=demoState()
const scope=process.env.VERCEL_ENV||'development'
const json=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store'}})
async function control(payload){
  if(!secret){
    if(live||scope==='production')throw Error('Missing durable quota store')
    return payload.op==='stock'?{}:demo(payload)
  }
  const res=await fetch(base+'shopmix_ai',{method:'POST',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(5000),
    headers:{apikey:secret,'Content-Type':'application/json',...(secret.startsWith('ey')?{Authorization:'Bearer '+secret}:{})},
    body:JSON.stringify({payload:{...payload,scope}})})
  if(!res.ok)throw Error('settings')
  return res.json()
}
async function catalog(){
  const rows=[]
  for(let offset=0;offset<10000;offset+=100){
    const res=await fetch(base+'shopmix_storefront?order=id&limit=100&offset='+offset,{
      headers:{apikey:publishable},cache:'no-store',redirect:'error',signal:AbortSignal.timeout(5000)})
    if(!res.ok)throw Error('catalog')
    const page=await res.json()
    rows.push(...page)
    if(page.length<100)break
  }
  return rows
}
export async function GET(){
  try{return json({enabled:(await control({op:'read'})).enabled,demo:!live})}
  catch{return json({enabled:false},503)}
}
export async function POST(req){
  try{
    if(req.headers.get('origin')!==new URL(req.url).origin||!req.headers.get('content-type')?.startsWith('application/json'))return json({},403)
    if(Number(req.headers.get('content-length'))>8192)return json({},413)
    const raw=await req.text()
    if(raw.length>8192)return json({},413)
    const input=JSON.parse(raw)
    if(input?.admin===true){
      const prefix=process.env.NODE_ENV==='development'?'sm-':'__Host-sm-'
      const token=req.cookies.get(prefix+'access')?.value
      if(!token)return json({},401)
      const check=await adminRPC(token,{op:'check'})
      if(!check.ok||(await check.json())?.allowed!==true)return json({},403)
      const {limit,enabled}=input
      if(input.save&&(!Number.isInteger(limit)||limit<1||limit>10000||typeof enabled!=='boolean'))return json({},400)
      const stats=await control(input.save?{op:'save',enabled,limit}:{op:'read'})
      return json({...stats,demo:!live,temporary:!secret})
    }
    const message=typeof input?.message==='string'?input.message.trim():''
    if(!message||message.length>350)return json({},400)
    const ids=Array.isArray(input.ids)?input.ids.filter(Number.isSafeInteger).slice(0,3):[]
    const history=Array.isArray(input.history)?input.history.slice(-6)
      .filter(m=>Array.isArray(m)&&['customer','assistant'].includes(m[0])&&typeof m[1]==='string')
      .map(([role,text])=>[role,text.slice(0,180)]):[]
    const ip=process.env.VERCEL?req.headers.get('x-vercel-forwarded-for')||req.headers.get('x-real-ip'):'local'
    const visitor=createHash('sha256').update(String(ip)+new Date().toISOString().slice(0,10)).digest('hex')
    const gate=await control({op:'claim',visitor})
    if(gate.status)return json({},gate.status)
    const [rows,stock]=await Promise.all([catalog(),control({op:'stock'})])
    const result=await answer({message,ids,history,language:typeof input.language==='string'&&/^[a-z]{2,3}$/.test(input.language)?input.language:''},rows.map(x=>({...x,stock:stock[x.id]})),live?openAI:null)
    return json({...result,demo:!live||!!result.fallback})
  }catch(e){return json({},e instanceof SyntaxError?400:503)}
}

import {profile} from './profile.mjs'
import {createServer} from 'node:http'
const {SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY,PORT=10000}=process.env
if(!SUPABASE_URL||!SUPABASE_PUBLISHABLE_KEY) throw Error('Missing catalog configuration')
let loading
async function products(){
 if(!loading)loading=fetch(SUPABASE_URL+'/rest/v1/rpc/shopmix_catalog?order=id&limit=100',{
 headers:{apikey:SUPABASE_PUBLISHABLE_KEY},signal:AbortSignal.timeout(5000)
 }).then(async r=>{
 if(!r.ok)throw Error('Catalog unavailable')
 return JSON.stringify(await r.json())
 }).finally(()=>{loading=null})
 return loading
}
createServer(async(req,res)=>{
 res.setHeader('Content-Type','application/json')
 res.setHeader('X-Content-Type-Options','nosniff')
 res.setHeader('Content-Security-Policy',"default-src 'none'; frame-ancestors 'none'")
 if(req.url==='/profile')return profile(req,res)
 if(req.method!=='GET'&&req.method!=='HEAD')return res.writeHead(405,{Allow:'GET, HEAD'}).end()
 if(req.url==='/health')return res.end('{"ok":true}')
 if(req.url!=='/products')return res.writeHead(404).end()
 try{
 const body=await products()
 res.writeHead(200,{'Cache-Control':'no-store'}).end(body)
 }catch{res.writeHead(503).end('{"error":"Catalog unavailable"}')}
}).listen(Number(PORT),'0.0.0.0')

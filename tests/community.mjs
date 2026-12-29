import {PGlite} from '@electric-sql/pglite'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
const db=new PGlite()
await db.exec(`create role anon; create role authenticated; create schema shopmix_private; create schema auth;
create table auth.users(id uuid primary key,email text);
create function auth.uid() returns uuid language sql as $$ select nullif(current_setting('test.uid',true),'')::uuid $$;
create function auth.jwt() returns jsonb language sql as $$select '{}'::jsonb$$;
create table public.products(id integer primary key,name text,published boolean);
create table public.shopmix_orders(user_id uuid,status text,details jsonb);
create table shopmix_private.admins(user_id uuid);
insert into public.products values(1,'Test',true);
insert into auth.users values('00000000-0000-0000-0000-000000000001','test@example.com');
set test.uid='00000000-0000-0000-0000-000000000001';`)
await db.exec(await readFile(new URL('../supabase/migrations/20261229090000_product_reviews.sql',import.meta.url),'utf8'))
async function rpc(op,fields={}){return (await db.query('select public.shopmix_community($1) as result',[JSON.stringify({op,product:1,kind:'review',page:0,...fields})])).rows[0].result}
await assert.rejects(rpc('feedback'))
await assert.rejects(rpc('submit',{stars:6}))
await rpc('submit',{stars:4,message:'Useful'})
await rpc('submit',{kind:'complaint',message:'Private'})
await rpc('submit',{kind:'question',message:'Size?'})
assert.equal((await rpc('read')).posts.length,0)
await db.exec('insert into shopmix_private.admins values(auth.uid())')
for(const row of await rpc('feedback')){
 const publish=rpc('moderate',{id:row.id,state:'published',reply:'Answer'})
 if(row.kind==='complaint')await assert.rejects(publish)
 else await publish
}
assert.equal((await rpc('read')).posts[0].verified,false)
await db.exec(`insert into public.shopmix_orders values(auth.uid(),'Delivered','{"items":[{"id":1}]}')`)
assert.equal((await rpc('read')).posts[0].verified,true)
assert.equal((await rpc('read',{kind:'question'})).posts[0].reply,'Answer')
await rpc('saveSpecs',{specs:'Size: M'})
assert.equal((await rpc('read')).specs,'Size: M')
await db.exec("set test.uid=''; set role anon")
await assert.rejects(rpc('mine'))
await assert.rejects(rpc('submit',{stars:5}))
assert.equal((await rpc('read',{kind:'complaint'})).posts.length,0)
assert.deepEqual((await rpc('read')).counts,[0,1,0,0,0])
await db.close()
console.log('Community checks passed')
import test from 'node:test'
import assert from 'node:assert/strict'
import {readProfile} from '../app/profile/read.mjs'

const user={id:'owner',email:'owner@example.test',email_confirmed_at:'now',
  identities:[{provider:'google'}],user_metadata:{full_name:'Example User',isAdmin:true}}
const row={user_id:user.id,first_name:'Example',last_name:'User',isAdmin:true}

function mockProfile(t,{identity=user,rows=[row],check=()=>Response.json({},{status:403}),create}={}) {
  const calls=[]
  t.mock.method(global,'fetch',async (url,options)=>{
    const path=new URL(url).pathname
    calls.push([path,options])
    if (path==='/auth/v1/user') return Response.json(identity)
    if (path==='/rest/v1/rpc/shopmix_admin') return check()
    if (path==='/rest/v1/profiles') return options.method==='GET' ? Response.json(rows) : create(options)
    throw Error('Unexpected request')
  })
  return calls
}

test('profile uses the same uncached session for all checks and ignores forged admin fields',async t=>{
  const calls=mockProfile(t)
  const response=await readProfile('fixture')
  assert.equal(response.status,200)
  const data=await response.json()
  assert.equal(data.isAdmin,false)
  assert.equal(data.user_id,undefined)
  assert.equal(data.email,user.email)
  assert.equal(calls.length,3)
  for (const [,opts] of calls) {
    assert.equal(opts.headers.Authorization,'Bearer fixture')
    assert.equal(opts.cache,'no-store')
    assert.equal(opts.redirect,'error')
  }
  assert.deepEqual(JSON.parse(calls.find(([path])=>path.endsWith('shopmix_admin'))[1].body),{payload:{op:'check'}})
})

for(const [reason,check,allowed] of [
  ['verified admin',()=>Response.json({allowed:true}),true],
  ['invalid role',()=>Response.json({allowed:'true'}),false],
  ['unavailable permission service',()=>{throw Error('offline')},false]
]) test(reason,async t=>{
  mockProfile(t,{check})
  assert.equal((await (await readProfile('fixture')).json()).isAdmin,allowed)
})

test('never expose a mismatched profile or unverified identity',async t=>{
  assert.equal((await readProfile(null)).status,401)
  for (const [opts,status] of [
    [{rows:[{...row,user_id:'other'}]},503],
    [{identity:{...user,email_confirmed_at:null}},403],
    [{identity:{...user,identities:[]}},403]
  ]) {
    mockProfile(t,opts)
    const res=await readProfile('fixture')
    assert.equal(res.status,status)
    assert.deepEqual(await res.json(),{})
    t.mock.restoreAll()
  }
})

test('rendering is read-only and initialization tolerates simultaneous sign-ins',async t=>{
  const rows=[]
  const calls=mockProfile(t,{rows,create:()=>{
    rows.push(row)
    return Response.json({},{status:409})
  }})
  assert.equal((await readProfile('fixture')).status,404)
  assert.equal(calls.length,3)
  const response=await readProfile('fixture',{initialize:true})
  assert.equal(response.status,200)
  const inserts=calls.filter(([path,opts])=>path.endsWith('profiles') && opts.method==='POST')
  assert.equal(inserts.length,1)
  assert.deepEqual(JSON.parse(inserts[0][1].body),{first_name:'Example',last_name:'User'})
})

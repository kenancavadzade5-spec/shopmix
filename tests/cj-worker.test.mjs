import test from 'node:test'
import assert from 'node:assert/strict'
import {scheduleCJ} from '../api/cj-worker.mjs'

test('UTC schedule survives failure, skips overlapping slots and stops',async t=>{
  const period=21600000
  t.mock.timers.enable({apis:['Date','setTimeout'],now:period-10})
  t.mock.method(console,'error',()=>{})
  let calls=0,finish
  const stop=scheduleCJ(async()=>{
    if (++calls===1) throw Error()
    await new Promise(resolve=>{finish=resolve})
  })
  t.mock.timers.tick(9)
  assert.equal(calls,0)
  t.mock.timers.tick(1)
  await Promise.resolve()
  assert.equal(calls,1)
  t.mock.timers.tick(period)
  assert.equal(calls,2)
  t.mock.timers.tick(period)
  assert.equal(calls,2)
  stop()
  finish()
  await new Promise(resolve=>setImmediate(resolve))
  t.mock.timers.tick(period)
  assert.equal(calls,2)
})

import {setTimeout as delay} from 'node:timers/promises'
import {mailConfig,processOne} from './mail-queue.mjs'
import {scheduleCJ,runCJ} from './cj-worker.mjs'

const config=mailConfig(process.env)
let running=true
const stopCJ=scheduleCJ(()=>runCJ(config))
for (const signal of ['SIGINT','SIGTERM']) process.once(signal,()=>{
  running=false
  stopCJ()
})

while (running) {
  let pause=10000
  try {
    const result=await processOne(config,fetch)
    if (result!=='idle') {
      console.log('Order email:',result)
      pause=1000
    }
  } catch {
    // No recipient, provider response, credentials or email content in logs.
    console.error('Order email queue unavailable. Retrying.')
  }
  if (running) await delay(pause)
}

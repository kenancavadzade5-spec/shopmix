import {money, currencyOf} from '../app/money.mjs'
import {orderNumber} from '../app/profile/order-info.mjs'

const messages = {
  received: ['We received your order', 'Pending confirmation',
    'Thanks for shopping with us. We’ll review your order and email you when it’s confirmed. This is an order request, not a payment receipt.'],
  confirmed: ['Your order is confirmed', 'Confirmed',
    'We’ve confirmed your order. We’ll send another update when it ships.'],
  shipped: ['Your order has shipped', 'Shipped',
    'Your order is on its way. Visit My orders for the latest delivery information and any available tracking details.'],
  delivered: ['Your order was delivered', 'Delivered',
    'Your order has been marked as delivered. Thank you for choosing ShopMix. You can review the details in your account.'],
  cancelled: ['Your order was cancelled', 'Cancelled',
    'Your order has been cancelled. The summary below shows the original order details for your records.']
}

const entities = {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}
const escape = value => String(value).replace(/[&<>"']/g,char=>entities[char])
const clean = value => String(value).replace(/[\r\n\t]+/g,' ').trim()
const amount = (value,currency) => {
  if (!Number.isSafeInteger(value) || value<0) throw Error('Invalid order amount')
  return money(value,currency)
}

export function orderEmail(job, {from,site}) {
  const {event,order_id:id,snapshot}=job
  if (!Object.hasOwn(messages,event) || !/^[a-f0-9-]{36}$/i.test(id)) throw Error('Invalid event')
  const {email,recipient,ordered_at,details}=snapshot
  if (!/^[^\s@,;<>]+@[^\s@,;<>]+$/.test(email) || !Array.isArray(details.items) || !details.items.length)
    throw Error('Invalid order')
  const currency=currencyOf(details)
  if (!['AZN','USD'].includes(currency)) throw Error('Invalid currency')
  const [heading,status,copy]=messages[event]
  const ref=orderNumber(id)
  const date=new Intl.DateTimeFormat('en-US',{dateStyle:'long',timeZone:'UTC'}).format(new Date(ordered_at))
  const url=new URL('/profile?orders=1',site).href
  const greeting=recipient ? 'Hi '+clean(recipient)+',' : 'Hello,'
  const lines=details.items.map(item=>{
    if (!Number.isSafeInteger(item.qty) || item.qty<1 || !item.name || (item.currency && item.currency!==currency))
      throw Error('Invalid item')
    return [clean(item.name),item.qty+' × '+amount(item.cents,currency),amount(item.qty*item.cents,currency)]
  })
  const totals=[
    ['Subtotal',amount(details.subtotal,currency)],
    ['Shipping',details.delivery===0 ? 'Free' : amount(details.delivery,currency)]
  ]
  if (details.discount>0) totals.push(['Discount'+(details.code?' · '+clean(details.code):''),'−'+amount(details.discount,currency)])
  const total=amount(details.total,currency)
  const text=[
    'ShopMix.com',heading,'Order '+ref+' · '+date+' · '+status,'',greeting,copy,'',
    ...lines.map(([name,qty,sum])=>name+' — '+qty+' = '+sum),'',
    ...totals.map(([label,value])=>label+': '+value),'Order total: '+total,'',
    'View my orders: '+url,'Order reference: '+id,
    'This service email relates to your ShopMix order.'
  ].join('\n')

  const html=`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;background:#f1f5f9;color:#101d35;font:15px/1.55 Inter,Arial,sans-serif">
<div style="display:none;max-height:0;overflow:hidden">${heading} · ${ref}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 10px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:white;border:1px solid #dfe7f2;border-radius:16px;text-align:left">
<tr><td style="padding:22px 24px;border-bottom:1px solid #e1e8f0">
<a href="${escape(site)}" aria-label="ShopMix.com" style="text-decoration:none;font-size:27px;letter-spacing:-1px;font-weight:800;color:#101d35">ShopMix<span style="color:#0759d9">.com</span></a>
</td></tr>
<tr><td style="padding:24px">
<span style="color:${event==='cancelled'?'#9f261d':'#0759d9'};font-size:13px;font-weight:bold">${status}</span>
<h1 style="font-size:25px;line-height:1.25;margin:8px 0">${heading}</h1>
<p style="color:#52657f;margin:0 0 22px">Order ${ref} &nbsp;·&nbsp; ${date}</p>
<p>${escape(greeting)}<br>${copy}</p>
<h2 style="font-size:17px;margin:26px 0 6px">Order summary</h2>
<table width="100%" cellpadding="0" cellspacing="0" style="font-size:14px;table-layout:fixed">
${lines.map(([name,qty,sum])=>`<tr>
<td width="62%" style="border-top:1px solid #e1e8f0;padding:12px 6px 12px 0;overflow-wrap:anywhere"><b>${escape(name)}</b><br><span style="color:#52657f;font-size:13px">${qty}</span></td>
<td align="right" style="border-top:1px solid #e1e8f0;overflow-wrap:anywhere">${sum}</td></tr>`).join('')}
${totals.map(([label,value])=>`<tr><td style="padding:5px 0;color:#52657f;overflow-wrap:anywhere">${escape(label)}</td><td align="right">${value}</td></tr>`).join('')}
<tr><td style="border-top:1px solid #e1e8f0;padding:14px 0"><b>Order total</b></td>
<td align="right" style="border-top:1px solid #e1e8f0;color:#0759d9;font-weight:bold">${total}</td></tr>
</table>
<p style="margin:16px 0"><a href="${escape(url)}" style="display:inline-block;background:#0759d9;color:white;padding:13px 24px;text-decoration:none;font-weight:bold;border-radius:9px">View my orders →</a></p>
<p style="font-size:12px;color:#52657f;overflow-wrap:anywhere">Order reference: ${id}</p>
</td></tr></table>
<p style="font-size:12px;color:#52657f">This service email relates to your ShopMix order.</p>
</td></tr></table></body></html>`
  return {from,to:[email],subject:heading+' · ShopMix '+ref,html,text}
}

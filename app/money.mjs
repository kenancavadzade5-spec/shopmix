// Rows and order snapshots written before the USD migration have no currency.
export const currencyOf = record => record?.currency ?? 'AZN'

export function money(cents, currency) {
  if (!Number.isSafeInteger(cents) || !['USD','AZN'].includes(currency)) return 'Price unavailable'
  const value = (cents / 100).toFixed(2)
  return currency === 'USD' ? '$' + value + ' USD' : value + ' AZN'
}

export function price(item) {
  return money(item.cents, currencyOf(item))
}

export function usdCents(input) {
  if (!/^\d{1,8}(?:\.\d{1,2})?$/.test(input)) throw Error('Enter a USD price with up to two decimal places.')
  const [whole, fraction=''] = input.split('.')
  const cents = Number(whole)*100 + Number(fraction.padEnd(2,'0'))
  if (cents < 1 || cents > 2147483647) throw Error('Price must be between $0.01 and $21,474,836.47.')
  return cents
}

export function isUsdQuote(quote) {
  return quote?.currency === 'USD' && Array.isArray(quote.items) &&
    quote.items.every(item => item.currency === 'USD')
}

export function guestPrices(lines) {
  const regular = lines.reduce((sum,x)=>sum+(x.original_cents ?? x.cents)*x.qty,0)
  return lines.map(item=>{
    if (item.original_cents==null) return item
    const cents = regular>=item.minimum_cents ? item.cents : item.original_cents
    return {...item,cents,minimum_cents:0}
  })
}

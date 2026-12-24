import {money,price} from './money.mjs'

export default function ProductPrice({item}) {
  if (item.currency!=='USD' || !(item.original_cents>item.cents)) return price(item)
  return <span className="salePrice">
    <s>{money(item.original_cents,'USD')}</s>
    <span>{price(item)}</span>
    {item.minimum_cents>0 && <span className="saleMinimum">On orders of {money(item.minimum_cents,'USD')}+</span>}
  </span>
}

export async function syncCJSnapshot(rows,{lookup,quote,update}) {
  const summary={total:rows.length,synced:0,zeroStock:0,skipped:0,failed:0}
  for (const row of rows) {
    try {
      const product=await lookup('pid',row.pid)
      const variant=product.variants.find(item=>item.vid===row.vid && item.sku===row.sku)
      if (!variant || variant.cost===null) {
        summary.skipped++
        continue
      }
      const latest=await quote(row.vid,row.origin,row.zip,product.pid)
      if (latest.stock>0) {
        const method=latest.methods.find(item=>item.carrier===row.carrier)
        if (!method) {
          summary.skipped++
          continue
        }
        await update({op:'sync',vid:row.vid,origin:row.origin,version:row.version,
          stock:latest.stock,cost:variant.cost,shipping:method.shipping,carrier:method.carrier})
        summary.synced++
      } else {
        await update({op:'sync',vid:row.vid,origin:row.origin,version:row.version,
          stock:0,cost:variant.cost,shipping:row.shipping,carrier:row.carrier})
        summary.synced++
        summary.zeroStock++
      }
    } catch {
      summary.failed++
    }
  }
  return summary
}

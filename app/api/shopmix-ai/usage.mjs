export function demoState(){
  let state={enabled:true,limit:200,used:0,total:0}
  let day,minute
  const hits=new Map()
  return ({op,visitor,enabled,limit},now=Date.now())=>{
    if(day!==Math.floor(now/86400000)){day=Math.floor(now/86400000);state.used=0}
    if(minute!==Math.floor(now/60000)){minute=Math.floor(now/60000);hits.clear()}
    if(op==='save')state={...state,enabled,limit}
    if(op==='claim'){
      if(!state.enabled)return {status:403}
      const n=hits.get(visitor)||0
      if(n>=8||state.used>=state.limit)return {status:429}
      hits.set(visitor,n+1)
      state.used++
      state.total++
    }
    return {...state}
  }
}

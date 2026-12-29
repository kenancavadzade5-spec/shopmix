import {useState} from 'react'
import s from './panel.module.css'

export default function Feedback({rows,editingSpecs,api,refresh}){
 const [error,setError]=useState('')
 const [saving,setSaving]=useState(false)
 async function save(e,row){
   e.preventDefault()
   const fields=Object.fromEntries(new FormData(e.currentTarget))
   const body=editingSpecs?{op:'saveSpecs',product:row.id,...fields}:{op:'moderate',id:row.id,...fields}
   setSaving(true)
   setError('')
   try{
     await api('',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
     refresh()
   }catch(err){setError(err.message)}
   finally{setSaving(false)}
 }
 return <>
   {error&&<p role="alert">{error}</p>}
   {!rows.length&&<p className={s.blank}>No entries yet.</p>}
   {rows.map(row=>{
     const privateNote=['complaint','suggestion'].includes(row.kind)
     return <form className={s.feedback} key={row.id} onSubmit={e=>save(e,row)}>
       <strong>{row.name}</strong>
       {editingSpecs?<label>Specifications · one per line, e.g. Material: Cotton
         <textarea name="specs" maxLength={1000} defaultValue={row.specs||''}/>
       </label>:<>
         <small>{row.kind.toUpperCase()} · {row.email} · {new Date(row.created_at).toLocaleDateString()} · {row.state}</small>
         {row.stars&&<b>{row.stars} / 5</b>}
         <p>{row.message}</p>
         {row.photo&&<img width="240" src={'data:image/jpeg;base64,'+row.photo} alt="Customer submission"/>}
         <label>{privateNote?'Private response':'Public response when published'}
           <textarea name="reply" maxLength={800} defaultValue={row.reply}/>
         </label>
         <select name="state" aria-label="Status" defaultValue={row.state}>
           <option value="pending">Pending</option>
           {privateNote?<option value="resolved">Resolved</option>:<option value="published">Published</option>}
           <option value="hidden">Hidden</option>
         </select>
       </>}
       <button disabled={saving}>Save changes</button>
     </form>
   })}
 </>
}
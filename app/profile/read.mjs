import {supabaseRequest} from '../admin/rpc.mjs'

const failure=status=>Response.json({}, {status})

// Never grant access from Google metadata, an email address or a client flag.
async function checkAdmin(access) {
  try {
    const response=await supabaseRequest(access,'rest/v1/rpc/shopmix_admin',{payload:{op:'check'}},2500)
    return response.ok && (await response.json())?.allowed===true
  } catch {
    return false
  }
}

export async function readProfile(access,{initialize=false}={}) {
  if (!access) return failure(401)
  try {
    // profiles.own_read limits the query to auth.uid(). Verify ownership again below.
    const rows=()=>supabaseRequest(access,'rest/v1/profiles?select=user_id,first_name,last_name,phone,address,notifications&limit=1',undefined,6000)
    const [auth,profile,admin]=await Promise.all([
      supabaseRequest(access,'auth/v1/user',undefined,6000),rows(),checkAdmin(access)
    ])
    if (!auth.ok) return failure([401,403].includes(auth.status) ? 401 : 503)
    const user=await auth.json()
    if (!user.id || !user.email || !user.email_confirmed_at ||
        !user.identities?.some(identity=>identity.provider==='google')) return failure(403)
    if (!profile.ok) return failure(profile.status===401 ? 401 : 503)
    let [row]=await profile.json()
    // Rendering must remain read-only. The cookie-aware route handles first sign-in.
    if (!row && !initialize) return failure(404)
    if (!row) {
      const full=user.user_metadata?.full_name
      const [first,...rest]=(typeof full==='string' && full.trim() || user.email.split('@')[0]).split(/\s+/)
      let created=await supabaseRequest(access,'rest/v1/profiles',{
        first_name:first.slice(0,80),last_name:rest.join(' ').slice(0,80)
      },6000)
      if (created.status===409) created=await rows()
      if (!created.ok) return failure(503)
      ;[row]=await created.json()
    }
    if (row?.user_id!==user.id) return failure(503)
    const {first_name,last_name,phone,address,notifications}=row
    return Response.json({first_name,last_name,phone,address,notifications,email:user.email,isAdmin:admin})
  } catch {
    return failure(503)
  }
}

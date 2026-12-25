// This endpoint only accepts requests signed by the academy server.
// The verify keys are public, one per website; each private signing key lives
// only in that website's Vercel settings. Remove a line to cut a website off.
import {createClient} from 'npm:@supabase/supabase-js@2.120.1'
const bytes=(v:string)=>Uint8Array.from(atob(v),c=>c.charCodeAt(0))
// Empty on purpose: every request is refused until this academy's own key is
// added (node scripts/new-keys.mjs prints one).
const trusted:string[]=[]
const keys=await Promise.all(trusted.map(k=>crypto.subtle.importKey('spki',bytes(k),{name:'Ed25519'},false,['verify'])))
const signed=async(auth:string,text:string)=>{
 for(const key of keys)if(await crypto.subtle.verify({name:'Ed25519'},key,bytes(auth),new TextEncoder().encode(text)))return true
 return false
}
const db=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,{auth:{persistSession:false,autoRefreshToken:false}})
const deny=(status=403)=>new Response(null,{status})
Deno.serve(async req=>{
 try{
  if(req.method!=='POST')return deny(405)
  const auth=req.headers.get('x-academy-signature'),at=req.headers.get('x-academy-time')
  if(!auth||!at||!Number.isSafeInteger(Number(at))||Math.abs(Date.now()-Number(at))>45000)return deny()
  const raw=await req.text()
  if(raw.length>6500000||!await signed(auth,'academy-server\n'+at+'\n'+raw))return deny()
  const {action,payload}=JSON.parse(raw)
  if(action==='snapshot'||action==='commit'||action==='apply'){
   const {data,error}=action==='snapshot'?await db.rpc('academy_snapshot'):await db.rpc(action==='apply'?'academy_apply':'academy_commit',{payload})
   if(error)return deny(502)
   return Response.json(data,{headers:{'cache-control':'no-store'}})
  }
  if(action==='revision'){
   const {data,error}=await db.rpc('academy_revision')
   if(error)return deny(502)
   return Response.json(data,{headers:{'cache-control':'no-store'}})
  }
  if(action==='events'){
   const {data,error}=await db.rpc('academy_events_for',{recipient:payload.recipient,include_audit:payload.include_audit===true,limit_count:payload.limit_count})
   if(error)return deny(502)
   return Response.json(data,{headers:{'cache-control':'no-store'}})
  }
  if(action==='history'){
   const {data,error}=await db.rpc('academy_archive_read',{courses:payload.courses,learners:payload.learners,older_than:payload.older_than,limit_count:payload.limit_count})
   if(error)return deny(502)
   return Response.json(data,{headers:{'cache-control':'no-store'}})
  }
  // Request limits shared by all server instances (keys are SHA-256 hashes).
  if(action==='rate'){
   if(typeof payload.key!=='string'||!/^[0-9a-f]{64}$/.test(payload.key))return deny(400)
   const {data,error}=await db.rpc('academy_rate_hit',{rate_key:payload.key,cap:payload.cap,window_ms:payload.window})
   if(error)return deny(502)
   return Response.json(data===true,{headers:{'cache-control':'no-store'}})
  }
  // Lesson board pages (the academy server checks who may read and write).
  if(action==='boardRead'||action==='boardWrite'){
   const id=/^[A-Za-z0-9_-]{1,64}$/
   if(!id.test(payload.owner)||!(payload.student===''||id.test(payload.student)))return deny(400)
   const {data,error}=action==='boardRead'
    ?await db.rpc('academy_board_read',{board_owner:payload.owner,board_student:payload.student})
    :await db.rpc('academy_board_write',{board_owner:payload.owner,board_student:payload.student,pages:payload.pages})
   if(error)return deny(502)
   return Response.json(data,{headers:{'cache-control':'no-store'}})
  }
  if(action==='password'){
   if(!/^[0-9a-f-]{36}$/i.test(payload.id)||typeof payload.password!=='string'||payload.password.length<12)return deny(400)
   const {error}=await db.auth.admin.updateUserById(payload.id,{password:payload.password})
   return error?deny(409):Response.json(true)
  }
  if(action==='create'){
   const {data,error}=await db.auth.admin.createUser({email:payload.email,password:payload.password,email_confirm:true})
   if(error)return deny(409)
   return Response.json({id:data.user.id})
  }
  if(action==='upload'||action==='download'){
   if(!/^[0-9a-f-]{36}$/i.test(payload.id))return deny(400)
   const bucket=db.storage.from('academy')
   if(action==='upload'){
    const {error}=await bucket.upload(payload.id,bytes(payload.file),{contentType:payload.mime,upsert:false})
    return error?deny(409):Response.json(true)
   }
   const {data,error}=await bucket.download(payload.id)
   return error?deny(404):new Response(data,{headers:{'cache-control':'no-store'}})
  }
  // Large files (administration only, checked by the academy server) go
  // straight between the browser and storage through short-lived links.
  if(action==='uploadUrl'||action==='downloadUrl'){
   if(!/^[0-9a-f-]{36}$/i.test(payload.id))return deny(400)
   const bucket=db.storage.from('academy')
   if(action==='uploadUrl'){
    const {data,error}=await bucket.createSignedUploadUrl(payload.id)
    return error?deny(409):Response.json({url:data.signedUrl})
   }
   const {data,error}=await bucket.createSignedUrl(payload.id,600,typeof payload.name==='string'?{download:payload.name}:undefined)
   return error?deny(404):Response.json({url:data.signedUrl})
  }
  return deny(400)
 }catch{return deny(400)}
})

import {createClient} from 'npm:@supabase/supabase-js@2.120.1'
const bytes=(s:string)=>Uint8Array.from(atob(s),x=>x.charCodeAt(0))
const pk=await crypto.subtle.importKey('spki',bytes('MCowBQYDK2VwAyEAkhYn4A6LwqbNgnEqEazADMqtIJvdXtkbpUcsAg7wjf4='),{name:'Ed25519'},false,['verify'])
const db=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,{auth:{persistSession:false,autoRefreshToken:false}})
const err=(status=403)=>new Response(null,{status})
Deno.serve(async req=>{
 try{
 const sig=req.headers.get('gs-signature'),time=req.headers.get('gs-time')
 if(req.method!=='POST'||!sig||!time||!Number.isSafeInteger(+time)||Math.abs(Date.now()-Number(time))>45000)return err()
 const raw=await req.text()
 if(raw.length>4200000||!await crypto.subtle.verify('Ed25519',pk,bytes(sig),new TextEncoder().encode('games-v1:'+time+':'+raw)))return err()
 const {op,value}=JSON.parse(raw)
 if(op==='provision'){
  const {data,error}=await db.auth.admin.createUser({email:value.email,password:value.password,email_confirm:true,app_metadata:{studio:'games'}})
  return error?err(409):Response.json(data.user.id)
 }
 if(op==='upload'||op==='file'){
  if(!/^[a-f0-9-]{36}$/.test(value.id))return err()
  const bucket=db.storage.from('gs-media')
  if(op==='upload'){
   const {error}=await bucket.upload(value.id,bytes(value.body),{contentType:value.type})
   return error?err(422):Response.json(true)
  }
  const {error,data}=await bucket.download(value.id)
  return error?err(404):new Response(data)
 }
 if(!['read','commit'].includes(op))return err()
 const {data,error}=await db.rpc('gs_'+op,op==='read'?{}:value)
 return error?err(500):Response.json(data)
 }catch{return err(400)}
})

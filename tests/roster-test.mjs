const SB='https://hodbzklmyvarnwdvdhle.supabase.co', ANON=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
const APP=process.env.APP_URL || 'http://localhost:3000', PW='GuNotes!2026'
async function login(e){const r=await fetch(`${SB}/auth/v1/token?grant_type=password`,{method:'POST',headers:{apikey:ANON,'Content-Type':'application/json'},body:JSON.stringify({email:e,password:PW})});const s=await r.json();if(!s.access_token)throw new Error('login '+e);return `sb-hodbzklmyvarnwdvdhle-auth-token=base64-${Buffer.from(JSON.stringify(s)).toString('base64')}`}
const J=async(c,p,o={})=>{const r=await fetch(APP+p,{method:o.method||'GET',headers:{Cookie:c,...(o.body?{'Content-Type':'application/json'}:{})},body:o.body?JSON.stringify(o.body):undefined});const t=await r.text();let j;try{j=JSON.parse(t)}catch{j=t.slice(0,160)}return{status:r.status,j}}
const step=(n,ok,x='')=>console.log(`${ok?'PASS':'FAIL'}  ${n}${x?'  -> '+x:''}`)

const lead=await login('leadtutor@gannon.edu'), student=await login('student@gannon.edu')

// A realistic export: header row, extra columns, mixed case, a duplicate,
// one address that already has an account, and some blank noise.
const CSV = `Last Name,First Name,Email,Department
Alvarez,Maria,M.Alvarez@gannon.edu,Chemistry
Chen,Wei,wchen@gannon.edu,Physics
Okafor,Ada,aokafor@gannon.edu,Biology
Alvarez,Maria,m.alvarez@gannon.edu,Chemistry
Student,Sam,student@gannon.edu,Mathematics
,,,
`

// Start and end from a clean slate: earlier runs leave invites behind, which
// made "dry run wrote nothing" fail on every run after the first.
const TEST_EMAILS = new Set((CSV.match(/[^\s,]+@[^\s,]+/g)||[]).map(e=>e.toLowerCase()))
async function clearTestInvites(){
  const r = await J(lead,'/api/lead-tutor/roster')
  for (const inv of (r.j.pending||[])) if (TEST_EMAILS.has((inv.email||'').toLowerCase()))
    await J(lead,`/api/lead-tutor/roster/${inv.id}`,{method:'DELETE'})
}
await clearTestInvites()

// 1. dry run must not write anything
let d = await J(lead,'/api/lead-tutor/roster',{method:'POST',body:{text:CSV,role:'TUTOR',dryRun:true}})
step('dry run parses the CSV', d.status===200, `total=${d.j.total} dupes=${d.j.duplicates} update=${d.j.willUpdate?.length} invite=${d.j.willInvite?.length}`)
step('header row and blank lines ignored', d.j.total===4, `got ${d.j.total}, expected 4`)
step('case-insensitive duplicate collapsed', d.j.duplicates===1, `dupes=${d.j.duplicates}`)
step('existing account detected for update', d.j.willUpdate?.includes('student@gannon.edu'))
let before = await J(lead,'/api/lead-tutor/roster')
step('dry run wrote nothing', (before.j.pending||[]).length===0, `pending=${(before.j.pending||[]).length}`)

// 2. apply
let a = await J(lead,'/api/lead-tutor/roster',{method:'POST',body:{text:CSV,role:'TUTOR'}})
step('apply succeeds', a.status===200, `updated=${a.j.updated?.length} invited=${a.j.invited?.length}`)
let after = await J(lead,'/api/lead-tutor/roster')
step('3 invites now pending', (after.j.pending||[]).length===3, `pending=${(after.j.pending||[]).length}`)

// 3. the existing account actually changed role
let me = await J(student,'/api/auth/me')
step('existing user promoted to TUTOR', me.j.role==='TUTOR', `role=${me.j.role}`)

// 4. a student must not be able to do this
let forbidden = await J(student,'/api/lead-tutor/roster',{method:'POST',body:{text:'x@gannon.edu',role:'TUTOR'}})
step('non-supervisor blocked', forbidden.status===403, `${forbidden.status}`)

// 5. ADMIN must not be grantable through this screen
let esc = await J(lead,'/api/lead-tutor/roster',{method:'POST',body:{text:'x@gannon.edu',role:'ADMIN'}})
step('cannot grant ADMIN in bulk', esc.status===400, `${esc.status} ${esc.j.error||''}`)

// 6. garbage in
let junk = await J(lead,'/api/lead-tutor/roster',{method:'POST',body:{text:'no addresses here at all',role:'TUTOR'}})
step('file with no addresses rejected', junk.status===400, `${junk.status}`)

// 7. cancel an invite
const first=(after.j.pending||[])[0]
if(first){
  const del = await J(lead,`/api/lead-tutor/roster/${first.id}`,{method:'DELETE'})
  const now = await J(lead,'/api/lead-tutor/roster')
  step('invite can be cancelled', del.status===200 && (now.j.pending||[]).length===2, `pending=${(now.j.pending||[]).length}`)
}

// --- restore ---
const rest = await J(lead,'/api/lead-tutor/roster',{method:'POST',body:{text:'student@gannon.edu',role:'STUDENT'}})
await clearTestInvites()
console.log('\nrestored student role:', (await J(student,'/api/auth/me')).j.role)

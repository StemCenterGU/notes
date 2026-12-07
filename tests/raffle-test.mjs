const SB='https://hodbzklmyvarnwdvdhle.supabase.co', ANON=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
const APP=process.env.APP_URL || 'http://localhost:3000', PW='GuNotes!2026'
async function login(e){const r=await fetch(`${SB}/auth/v1/token?grant_type=password`,{method:'POST',headers:{apikey:ANON,'Content-Type':'application/json'},body:JSON.stringify({email:e,password:PW})});const s=await r.json();return `sb-hodbzklmyvarnwdvdhle-auth-token=base64-${Buffer.from(JSON.stringify(s)).toString('base64')}`}
const J=async(c,p,o={})=>{const r=await fetch(APP+p,{method:o.method||'GET',headers:{Cookie:c,...(o.body?{'Content-Type':'application/json'}:{})},body:o.body?JSON.stringify(o.body):undefined});const t=await r.text();let j;try{j=JSON.parse(t)}catch{j=t.slice(0,140)}return{status:r.status,j}}
const step=(n,ok,x='')=>console.log(`${ok?'PASS':'FAIL'}  ${n}${x?'  -> '+x:''}`)

const admin=await login('admin@gannon.edu'), lead=await login('leadtutor@gannon.edu'), student=await login('student@gannon.edu')

const now=Date.now()
const body={ title:'Spring 2027 Note Drop', description:'Upload to enter.',
  startTime:new Date(now+86400000).toISOString(), endTime:new Date(now+30*86400000).toISOString(),
  prizes:[{name:'Bookstore credit',description:'$50',quantity:2,imageUrl:null}] }

// create, exactly as the admin form does
let c = await J(admin,'/api/raffles',{method:'POST',body})
step('admin creates a raffle', c.status===201, `${c.status} id=${c.j.id} prizes=${c.j.raffle_prizes?.length}`)
const id=c.j.id

let list = await J(admin,'/api/raffles')
step('new raffle appears in the list', (list.j.raffles||[]).some(r=>r.id===id), `${(list.j.raffles||[]).length} total`)

// edit
let e = await J(admin,`/api/raffles/${id}`,{method:'PUT',body:{...body,title:'Spring 2027 Note Drop (edited)'}})
step('admin edits the raffle', e.status===200, `${e.status}`)

// permissions
let f1 = await J(lead,'/api/raffles',{method:'POST',body})
step('lead tutor cannot create a raffle', f1.status===403, `${f1.status}`)
let f2 = await J(student,'/api/raffles',{method:'POST',body})
step('student cannot create a raffle', f2.status===403, `${f2.status}`)
let f3 = await J(student,`/api/raffles/${id}`,{method:'DELETE'})
step('student cannot delete a raffle', f3.status===403, `${f3.status}`)

// validation
let bad = await J(admin,'/api/raffles',{method:'POST',body:{title:'x'}})
step('incomplete raffle rejected', bad.status===400, `${bad.status}`)

// draw with no entries should not explode
let draw = await J(admin,`/api/raffles/${id}/draw`,{method:'POST'})
step('draw on an empty raffle handled', [200,400,404].includes(draw.status), `${draw.status} ${JSON.stringify(draw.j).slice(0,80)}`)

// an upload during a running raffle must enter the uploader (this was
// silently missing: every real raffle had zero entries)
await J(admin,`/api/raffles/${id}`,{method:'PUT',body:{...body,startTime:new Date(Date.now()-60000).toISOString()}})
const boot=(await J(student,'/api/bootstrap')).j
const fd=new FormData()
fd.set('file',new Blob(['%PDF-1.4\n%%EOF\n'],{type:'application/pdf'}),'raffle-entry.pdf')
fd.set('title','Raffle entry test - delete me'); fd.set('courseId',boot.academics.courses[0].id); fd.set('semesterId',boot.academics.semesters[0].id)
const up=await fetch(APP+'/api/notes/upload',{method:'POST',headers:{Cookie:student},body:fd}); const upj=await up.json()
const entries=async()=>{const r=(await J(admin,`/api/raffles/${id}`)).j; return (r.raffle||r).entries?.length}
step('upload during an active raffle creates an entry', up.status===201 && (await entries())===1, `upload=${up.status} entries=${await entries()}`)

// once it has ended, drawing picks that entry
await J(admin,`/api/raffles/${id}`,{method:'PUT',body:{...body,startTime:new Date(Date.now()-120000).toISOString(),endTime:new Date(Date.now()-1000).toISOString()}})
let win = await J(admin,`/api/raffles/${id}/draw`,{method:'POST'})
const r2=(await J(admin,`/api/raffles/${id}`)).j
step('draw picks a winner from real entries', win.status===200 && (r2.raffle||r2).entries?.some(e=>e.isWinner), `${win.status}`)
if (upj.note?.id) await J(student,`/api/notes/${upj.note.id}`,{method:'DELETE'})

// cleanup
let d = await J(admin,`/api/raffles/${id}`,{method:'DELETE'})
step('admin deletes the raffle', d.status===200, `${d.status}`)

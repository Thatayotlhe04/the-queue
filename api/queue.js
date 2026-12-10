import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

const zone = 'Africa/Gaborone';
const hash = value => createHash('sha256').update(value).digest('hex');
const dateParts = () => Object.fromEntries(new Intl.DateTimeFormat('en-GB', {timeZone:zone, year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date()).filter(x=>x.type!=='literal').map(x=>[x.type,Number(x.value)]));
const response = (res, code, body) => { res.status(code).setHeader('Cache-Control','no-store').json(body); };
const cookie = req => (req.headers.cookie||'').split('; ').find(x=>x.startsWith('queue_ticket='))?.slice(13);
const api = async (table, method='GET', query='', body) => {
  const url = `${process.env.SUPABASE_URL}/rest/v1/${table}${query}`;
  const r = await fetch(url,{method,headers:{apikey:process.env.SUPABASE_SERVICE_ROLE_KEY,Authorization:`Bearer ${process.env.SUPABASE_SERVICE_ROLE_KEY}`,'Content-Type':'application/json',Prefer:'return=representation'},body:body?JSON.stringify(body):undefined});
  const data = await r.json().catch(()=>null);
  if(!r.ok) throw new Error(data?.message||`Database error ${r.status}`);
  return data;
};
const owner = req => {const a=Buffer.from(req.headers['x-admin-key']||'');const b=Buffer.from(process.env.ADMIN_KEY||'');return b.length>0&&a.length===b.length&&timingSafeEqual(a,b);};
const active = async req => {const secret=cookie(req);if(!secret||!/^[a-f0-9]{64}$/.test(secret))return null;return (await api('queue_tickets','GET',`?secret_hash=eq.${hash(secret)}&select=id,number,status,issued_at,called_at&limit=1`))[0]||null;};

export default async function handler(req,res){
  try{
    if(!process.env.SUPABASE_URL||!process.env.SUPABASE_SERVICE_ROLE_KEY)return response(res,503,{error:'Service is not configured'});
    const action=req.query.action||'status';const now=dateParts();const minutes=now.hour*60+now.minute;const office=minutes>=1200&&minutes<1260;const issuing=minutes>=1140&&minutes<1260;
    if(req.method==='GET'&&action==='status'){
      if(office) await api('rpc/call_next_queue_ticket','POST','',{});
      const [tickets,wall,mine]=await Promise.all([api('queue_tickets','GET','?select=number,status,issued_at,called_at&order=number.asc'),api('queue_sentences','GET','?status=eq.approved&select=sentence,created_at&order=created_at.asc&limit=100'),active(req)]);
      const today=`${now.year}-${String(now.month).padStart(2,'0')}-${String(now.day).padStart(2,'0')}`;
      const localDate=t=>Object.fromEntries(new Intl.DateTimeFormat('en-GB',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date(t)).filter(p=>p.type!=='literal').map(p=>[p.type,Number(p.value)]));
      return response(res,200,{officeOpen:office,ticketsOpen:issuing,issuedToday:tickets.filter(t=>{const d=localDate(t.issued_at);return `${d.year}-${String(d.month).padStart(2,'0')}-${String(d.day).padStart(2,'0')}`===today}).length,waiting:tickets.filter(t=>t.status==='waiting').length,nowServing:tickets.filter(t=>t.status==='called'&&Date.now()-new Date(t.called_at).getTime()<60000).at(-1)?.number||null,mine,wall});
    }
    if(req.method==='POST'&&action==='ticket'){
      if(!issuing)return response(res,403,{error:'Tickets open at 7:00 p.m. Botswana time.'});
      const existing=await active(req);if(existing&&['waiting','called','submitted'].includes(existing.status))return response(res,409,{error:'This browser already has an active ticket.',ticket:existing});
      const secret=randomBytes(32).toString('hex');const created=await api('rpc/issue_queue_ticket','POST','',{p_secret_hash:hash(secret)});
      res.setHeader('Set-Cookie',`queue_ticket=${secret}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=2592000`);
      return response(res,201,{ticket:{number:created.number,status:created.status}});
    }
    if(req.method==='POST'&&action==='submit'){
      const mine=await active(req);if(!mine||mine.status!=='called'||Date.now()-new Date(mine.called_at).getTime()>60000)return response(res,403,{error:'Your one-minute turn is not active.'});
      const sentence=String(req.body?.sentence||'').trim();if(sentence.length<1||sentence.length>280||/https?:\/\/|www\./i.test(sentence))return response(res,400,{error:'Write 1–280 characters without links.'});
      await api('queue_sentences','POST','',{ticket_id:mine.id,sentence});await api('queue_tickets','PATCH',`?id=eq.${mine.id}`,{status:'submitted',submitted_at:new Date().toISOString()});
      return response(res,201,{message:'Your sentence is awaiting review.'});
    }
    if(req.method==='POST'&&action==='remove'){
      const mine=await active(req);if(mine){await api('queue_sentences','DELETE',`?ticket_id=eq.${mine.id}`);await api('queue_tickets','PATCH',`?id=eq.${mine.id}`,{status:'removed'});}
      res.setHeader('Set-Cookie','queue_ticket=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0');return response(res,200,{message:'Your ticket and sentence were removed.'});
    }
    if(action.startsWith('admin-')){
      if(!owner(req))return response(res,401,{error:'Unauthorized'});
      if(action==='admin-list'&&req.method==='GET')return response(res,200,{pending:await api('queue_sentences','GET','?status=eq.pending&select=id,sentence,created_at&order=created_at.asc')});
      if(action==='admin-call'&&req.method==='POST'){
        if(!office)return response(res,403,{error:'Office is closed.'});
        const called=await api('rpc/call_next_queue_ticket','POST','',{});return response(res,200,{called:called?.number||null});
      }
      if(action==='admin-review'&&req.method==='POST'){
        if(!['approved','rejected'].includes(req.body?.status)||!/^[a-f0-9-]{36}$/.test(req.body?.id||''))return response(res,400,{error:'Invalid review'});
        await api('queue_sentences','PATCH',`?id=eq.${req.body.id}&status=eq.pending`,{status:req.body.status,reviewed_at:new Date().toISOString()});return response(res,200,{ok:true});
      }
    }
    return response(res,404,{error:'Unknown action'});
  }catch(e){return response(res,500,{error:e.message});}
}

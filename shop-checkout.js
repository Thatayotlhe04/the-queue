const nameField=document.getElementById('recipient'),message=document.getElementById('name-status');
let pending=false;
for(const link of document.querySelectorAll('a.buy')){
  link.addEventListener('click',async event=>{
    event.preventDefault();if(pending)return;
    if(!nameField.value.trim()){message.textContent='Enter the name for your certificate first.';nameField.focus();return;}
    pending=true;message.textContent='Checking the paperwork…';
    try{
      const r=await fetch('/api/certificate',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'validate',name:nameField.value}),signal:AbortSignal.timeout(15000)});
      const data=await r.json();if(!r.ok)throw new Error(data.error||'Please try again.');
      const url=new URL(link.href);url.searchParams.set('Certificate name',data.name);url.searchParams.set('wanted','true');location.assign(url.href);
    }catch(error){message.textContent=error.name==='TimeoutError'?'The Department is taking too long. Please retry.':error.message;pending=false;nameField.focus();}
  });
}

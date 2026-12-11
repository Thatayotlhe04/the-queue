const params=new URLSearchParams(location.hash.slice(1));
const product=params.get('product'),key=params.get('key');
// Keep the purchase key out of request URLs, analytics, referrers, and browser history.
history.replaceState(null,'',location.pathname);
const status=document.getElementById('status'),download=document.getElementById('download'),retry=document.getElementById('retry');
let objectUrl;
async function deliver(){
  retry.hidden=true;download.hidden=true;
  if(!product||!key||key==='__license_key__'){status.textContent='Open “Download your personalized PDF” in your Gumroad purchase or receipt. This page needs your unique purchase link.';return;}
  status.textContent='Verifying your purchase and preparing your personalized PDF.';
  try{
    const response=await fetch('/api/certificate',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({product,key}),signal:AbortSignal.timeout(25000)});
    if(!response.ok){const data=await response.json();throw new Error(data.error||'Delivery is temporarily unavailable. Please try again.');}
    if(!response.headers.get('content-type')?.includes('application/pdf'))throw new Error('Unexpected response. Please try again.');
    if(objectUrl)URL.revokeObjectURL(objectUrl);
    objectUrl=URL.createObjectURL(await response.blob());download.href=objectUrl;download.download=`department-${product}.pdf`;download.hidden=false;
    document.querySelector('h1').textContent='Unnecessarily approved.';
    status.textContent='Your personalized PDF is ready. If the download does not start automatically, use the button below.';
    download.click();
  }catch(error){status.textContent=error.name==='TimeoutError'?'The Department took too long. Please try again.':error.message;retry.hidden=false;}
}
retry.addEventListener('click',deliver);deliver();

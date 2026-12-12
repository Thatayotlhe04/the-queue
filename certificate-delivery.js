const params=new URLSearchParams(location.hash.slice(1));
const product=params.get('product')||new URLSearchParams(location.search).get('product');
history.replaceState(null,'',location.pathname);
const status=document.getElementById('status'),download=document.getElementById('download'),retry=document.getElementById('retry'),keyField=document.getElementById('key'),prepare=document.getElementById('prepare');
let objectUrl,busy=false;
async function deliver(){
  if(busy)return;const key=keyField.value.trim().toUpperCase();
  if(!product||!key){status.textContent='Enter the license key shown in your Gumroad purchase. Open the download link from the same purchase.';return;}
  busy=true;prepare.disabled=true;retry.hidden=true;download.hidden=true;status.textContent='Verifying your purchase and preparing your personalized PDF.';
  try{
    const response=await fetch('/api/certificate',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({product,key}),signal:AbortSignal.timeout(25000)});
    if(!response.ok){const data=await response.json();throw new Error(data.error||'Delivery is temporarily unavailable. Please try again.');}
    if(!response.headers.get('content-type')?.includes('application/pdf'))throw new Error('Unexpected response. Please try again.');
    if(objectUrl)URL.revokeObjectURL(objectUrl);objectUrl=URL.createObjectURL(await response.blob());
    download.href=objectUrl;download.download=`department-${product}.pdf`;download.hidden=false;document.querySelector('h1').textContent='Unnecessarily approved.';
    status.textContent='Your personalized PDF is ready. If the download does not start automatically, use the button below.';download.click();
  }catch(error){status.textContent=error.name==='TimeoutError'?'The Department took too long. Please try again.':error.message;retry.hidden=false;}
  finally{busy=false;prepare.disabled=false;}
}
prepare.addEventListener('click',deliver);retry.addEventListener('click',deliver);

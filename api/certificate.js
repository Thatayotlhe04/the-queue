import { DeliveryError, normalizeName, verifyPurchase, generateCertificate } from '../certificate-core.js';

export default async function handler(req,res){
  res.setHeader('Cache-Control','private, no-store, max-age=0');
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('Referrer-Policy','no-referrer');
  res.setHeader('X-Robots-Tag','noindex, nofollow, noarchive');
  if(req.method!=='POST'){res.setHeader('Allow','POST');return res.status(405).json({error:'Use the download link in your purchase.'});}
  if(req.headers['sec-fetch-site']==='cross-site')return res.status(403).json({error:'Open the download page from your receipt.'});
  if(!String(req.headers['content-type']||'').startsWith('application/json'))return res.status(415).json({error:'Expected JSON.'});
  if(Number(req.headers['content-length']||0)>4096)return res.status(413).json({error:'Request too large.'});
  try{
    const body=typeof req.body==='string'?JSON.parse(req.body):req.body;
    if(!body || JSON.stringify(body).length>4096)throw new DeliveryError(400,'Invalid request.');
    if(body.action==='validate')return res.status(200).json({name:normalizeName(body.name)});
    const order=await verifyPurchase(body.product,body.key);
    const pdf=await generateCertificate(body.product,order);
    res.setHeader('Content-Type','application/pdf');
    res.setHeader('Content-Disposition',`attachment; filename="department-${body.product}.pdf"`);
    return res.status(200).send(pdf);
  }catch(error){
    const status=error instanceof DeliveryError?error.status:error instanceof SyntaxError?400:500;
    return res.status(status).json({error:error instanceof DeliveryError?error.message:'Your PDF could not be prepared. Please retry or contact support with your order reference.'});
  }
}

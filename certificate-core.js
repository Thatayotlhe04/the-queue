import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

const fontBytes = readFileSync(new URL('./NotoSans-Regular.ttf', import.meta.url));
const supported = new Set(fontkit.create(fontBytes).characterSet);
export const products = Object.freeze({
  'no-achievement': { id:'MSeSuPlxKNDd1hZeGmpsFA==', pages:['achievement'] },
  'license-to-procrastinate': { id:'gmg0Awc3FOOT29_lxC5vqA==', pages:['license'] },
  'membership-of-nothing': { id:'pLR09a5AoRPAsk6zzDTjSA==', pages:['membership'] },
  'bureaucratic-nonsense-bundle': { id:'z8ENIsyOre3Hw4QNynemsw==', pages:['achievement','license','membership'] }
});
export class DeliveryError extends Error { constructor(status,message){super(message);this.status=status;} }
export function normalizeName(value) {
  if(typeof value!=='string') throw new DeliveryError(422,'Enter the name to appear on the certificate.');
  const name=value.normalize('NFC').trim().replace(/ +/g,' ');
  if(!name || [...name].length>60 || /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(name)) throw new DeliveryError(422,'Use a name of 1–60 characters on a single line.');
  if([...name].some(c=>!supported.has(c.codePointAt(0)))) throw new DeliveryError(422,'This font supports Latin, Greek, and Cyrillic names. Please use a supported spelling before buying, or contact us for help.');
  return name;
}
export function purchaseName(purchase) {
  let fields=purchase.custom_fields;
  if(Array.isArray(fields)) {
    const field=fields.find(f=>f && typeof f==='object' && (f.name==='Certificate name'||f.label==='Certificate name'));
    fields=field?{'Certificate name':field.value}:Object.assign({},...fields.filter(f=>f && typeof f==='object'));
  }
  return normalizeName(fields?.['Certificate name']);
}
export async function verifyPurchase(product,key,fetcher=fetch) {
  if(!Object.hasOwn(products,product) || typeof key!=='string' || !/^[A-F0-9]{8}(?:-[A-F0-9]{8}){3}$/i.test(key)) throw new DeliveryError(400,'Open the personal PDF link in your Gumroad purchase or receipt.');
  let response;
  try { response=await fetcher('https://api.gumroad.com/v2/licenses/verify',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({product_id:products[product].id,license_key:key,increment_uses_count:'false'}),signal:AbortSignal.timeout(12000)}); }
  catch { throw new DeliveryError(503,'Purchase verification is temporarily unavailable. Please try again shortly.'); }
  if(response.status===429 || response.status>=500) throw new DeliveryError(503,'Purchase verification is temporarily unavailable. Please try again shortly.');
  const data=await response.json().catch(()=>null);
  const p=data?.purchase;
  if(!response.ok || data?.success!==true || !p || p.product_id!==products[product].id || p.license_key?.toUpperCase()!==key.toUpperCase() || !p.sale_id || p.refunded!==false || p.disputed!==false || p.chargebacked===true || p.license_disabled===true) throw new DeliveryError(403,'This purchase could not be verified or is no longer eligible. Use your original receipt or contact support.');
  return {name:purchaseName(p),reference:createHash('sha256').update(p.sale_id).digest('hex').slice(0,12).toUpperCase(),test:p.test===true};
}
const descriptions={
  achievement:{title:['Certificate of Absolutely','No Achievement'],body:['Has successfully accomplished nothing,','exceeding all departmental expectations.'],stamp:'UNNECESSARILY APPROVED'},
  license:{title:['Official License','to Procrastinate'],body:['Is hereby authorized to put it off until further notice.','No deadline has been harmed in the issuing of this license.'],stamp:'DEADLINE DEFERRED'},
  membership:{title:['Lifetime Membership','of Nothing'],body:['Is admitted to the Department with no obligations','and no scheduled achievements.'],stamp:'ADMISSION RELUCTANTLY GRANTED'}
};
export async function generateCertificate(product,order) {
  if(!Object.hasOwn(products,product)) throw new DeliveryError(400,'Unknown certificate.');
  const name=normalizeName(order.name);
  const pdf=await PDFDocument.create(); pdf.registerFontkit(fontkit);
  pdf.setTitle('Department of Nothing - personalized certificate');pdf.setAuthor('Department of Nothing');pdf.setCreator('The Gift Office');
  const regular=await pdf.embedFont(StandardFonts.Helvetica);
  const bold=await pdf.embedFont(StandardFonts.HelveticaBold);
  const serif=await pdf.embedFont(StandardFonts.TimesRomanBold);
  const signature=await pdf.embedFont(StandardFonts.TimesRomanBoldItalic);
  const nameFont=await pdf.embedFont(fontBytes,{subset:true});
  const ink=rgb(.15,.14,.12),muted=rgb(.36,.33,.28),red=rgb(.64,.22,.17);
  for(const kind of products[product].pages){
    const d=descriptions[kind],page=pdf.addPage([792,612]);
    page.drawRectangle({x:0,y:0,width:792,height:612,color:rgb(1,.992,.957)});
    page.drawRectangle({x:25,y:25,width:742,height:562,borderColor:muted,borderWidth:1.4});
    page.drawRectangle({x:31,y:31,width:730,height:550,borderColor:muted,borderWidth:.4});
    const center=(text,y,size,font=regular,color=ink)=>page.drawText(text,{x:(792-font.widthOfTextAtSize(text,size))/2,y,size,font,color});
    center('DEPARTMENT OF NOTHING',548,17,regular,muted);
    page.drawCircle({x:396,y:481,size:35,borderColor:red,borderWidth:1.5});
    page.drawCircle({x:396,y:481,size:30,borderColor:red,borderWidth:.6});
    center('OFFICIALLY',492,7,regular,red);center('NOTHING',476,13,bold,red);center('EST. 2026',464,6,regular,red);
    d.title.forEach((line,i)=>center(line,409-i*36,32,serif));
    page.drawLine({start:{x:65,y:347},end:{x:727,y:347},thickness:.7,color:muted});
    center('THIS IS TO CERTIFY THAT',320,12,regular,muted);
    const nameSize=Math.min(34,660/nameFont.widthOfTextAtSize(name,1));center(name,268,nameSize,nameFont);
    d.body.forEach((line,i)=>center(line,225-i*21,15));
    center('Gerald',155,29,signature);center('Acting Director',132,11,regular,muted);
    const stampSize=kind==='membership'?12:14,stampWidth=bold.widthOfTextAtSize(d.stamp,stampSize)+30;
    page.drawRectangle({x:(792-stampWidth)/2,y:77,width:stampWidth,height:35,borderColor:red,borderWidth:1.6});center(d.stamp,89,stampSize,bold,red);
    center('Fictional novelty. No legal status, membership services, or queue priority.',56,8,regular,muted);
    center(`${order.test?'TEST COPY | ':''}FILE ${order.reference || 'PREVIEW'} | NO FURTHER ACTION REQUIRED`,42,7,regular,muted);
  }
  return Buffer.from(await pdf.save());
}

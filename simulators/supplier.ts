import {createServer} from 'node:http';
import type {AddressInfo} from 'node:net';
import {parseReceipt} from '../src/domain.ts';
import type {Command,Receipt,Outcome,Lookup} from '../src/domain.ts';
import type {Supplier} from '../src/workflow.ts';
export async function startSupplier(deduplicates=true){
  const orders:Receipt[]=[];let requests=0;let dropNext=false;let badNext=false;let hideLookup=false;
  const server=createServer(async(req,res)=>{try{
    if(req.method==='POST'&&req.url==='/orders'){
      requests++;let raw='';for await(const chunk of req){raw+=chunk;if(raw.length>16000){res.writeHead(413).end();return;}}
      const x=JSON.parse(raw) as Command;
      if(typeof x.intentKey!=='string'||typeof x.sku!=='string'||!Number.isSafeInteger(x.grams)||x.grams<=0||!Number.isSafeInteger(x.totalCents)||x.currency!=='USD'||typeof x.supplierId!=='string'){res.writeHead(400).end();return;}
      const old=deduplicates?orders.find(o=>o.intentKey===x.intentKey):undefined;
      if(old&&[old.sku,old.grams,old.totalCents,old.currency,old.supplierId].some((v,i)=>v!==[x.sku,x.grams,x.totalCents,x.currency,x.supplierId][i])){res.writeHead(409).end();return;}
      const receipt=old??{...x,id:`PO-${orders.length+1}`};if(!old)orders.push(receipt);
      if(dropNext){dropNext=false;res.destroy();return;}
      res.setHeader('content-type','application/json');if(badNext){badNext=false;res.end(JSON.stringify({...receipt,id:''}));return;}res.end(JSON.stringify(receipt));return;
    }
    if(req.method==='GET'&&req.url?.startsWith('/orders/')){const key=decodeURIComponent(req.url.slice(8));const found=hideLookup?undefined:orders.find(o=>o.intentKey===key);if(!found){res.writeHead(404).end();return;}res.setHeader('content-type','application/json');res.end(JSON.stringify(found));return;}
    res.writeHead(404).end();
  }catch{if(!res.headersSent)res.writeHead(500);res.end();}});
  await new Promise<void>(resolve=>server.listen(0,'127.0.0.1',resolve));
  const origin=`http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return {origin,orders:()=>structuredClone(orders),requests:()=>requests,dropAfterCommit:()=>{dropNext=true;},malformAfterCommit:()=>{badNext=true;},hideLookup:(v:boolean)=>{hideLookup=v;},close:()=>new Promise<void>((resolve,reject)=>server.close(e=>e?reject(e):resolve()))};
}
export class HttpSupplier implements Supplier {
  private readonly origin:string;
  constructor(origin:string,privateTimeout=1000){this.origin=origin;this.timeout=privateTimeout;}
  private timeout:number;
  async place(c:Command):Promise<Outcome>{try{const res=await fetch(new URL('/orders',this.origin),{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(c),redirect:'error',signal:AbortSignal.timeout(this.timeout)});if(!res.ok)return {kind:'unknown',reason:`http_${res.status}`};return {kind:'confirmed',receipt:parseReceipt(await res.json(),c)};}catch{return {kind:'unknown',reason:'missing or invalid receipt'};}}
  async lookup(c:Command):Promise<Lookup>{try{const res=await fetch(new URL('/orders/'+encodeURIComponent(c.intentKey),this.origin),{redirect:'error',signal:AbortSignal.timeout(this.timeout)});if(res.status===404)return {kind:'not_visible'};if(!res.ok)return {kind:'unavailable'};return {kind:'found',receipt:parseReceipt(await res.json(),c)};}catch{return {kind:'unavailable'};}}
}

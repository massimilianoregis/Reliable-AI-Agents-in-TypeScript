import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import type { Pool } from "pg";
import type { Command, Receipt } from "../src/domain.ts";
import { inTx } from "../src/postgres-runtime.ts";

// Fixed test customer; not an authentication implementation.
export async function startDurableSupplier(pool:Pool,customer:string) {
  let requests=0;let dropNext=false;
  const server=createServer(async(req,res)=>{
    try {
      if(req.method==="POST" && req.url==="/orders"){
        requests++;
        let raw="";
        for await(const part of req){ raw+=part; if(raw.length>16000){res.writeHead(413).end();return;} }
        const body=JSON.parse(raw) as Command;
        // Only canonical lab commands are accepted.
        if(typeof body.intentKey!=="string"||typeof body.sku!=="string"||typeof body.supplierId!=="string"||!Number.isSafeInteger(body.grams)||body.grams<=0||!Number.isSafeInteger(body.totalCents)||body.totalCents<0||body.currency!=="USD"){res.writeHead(400).end();return;}
        const receipt=await inTx(pool,async c=>{
          await c.query("INSERT INTO supplier_order(customer_id,intent_key,body,receipt_id) VALUES($1,$2,$3,$4) ON CONFLICT(customer_id,intent_key) DO NOTHING",[customer,body.intentKey,JSON.stringify(body),randomUUID()]);
          const r=await c.query("SELECT receipt_id,body,body=$3::jsonb AS matches FROM supplier_order WHERE customer_id=$1 AND intent_key=$2",[customer,body.intentKey,JSON.stringify(body)]);
          if(!r.rows[0]?.matches) return null;
          return {...r.rows[0].body,id:r.rows[0].receipt_id} as Receipt;
        });
        if(!receipt){res.writeHead(409).end();return;}
        if(dropNext){dropNext=false;res.destroy();return;}
        res.setHeader("content-type","application/json");res.end(JSON.stringify(receipt));return;
      }
      if(req.method==="GET"&&req.url?.startsWith("/orders/")){
        const r=await pool.query("SELECT body,receipt_id FROM supplier_order WHERE customer_id=$1 AND intent_key=$2",[customer,decodeURIComponent(req.url.slice(8))]);
        if(!r.rowCount){res.writeHead(404).end();return;}
        res.setHeader("content-type","application/json");res.end(JSON.stringify({...r.rows[0].body,id:r.rows[0].receipt_id}));return;
      }
      res.writeHead(404).end();
    }catch{if(!res.headersSent)res.writeHead(500);res.end();}
  });
  await new Promise<void>(resolve=>server.listen(0,"127.0.0.1",resolve));
  return {origin:"http://127.0.0.1:"+(server.address() as AddressInfo).port,requests:()=>requests,dropAfterCommit:()=>{dropNext=true;},
    close:()=>new Promise<void>((resolve,reject)=>server.close(e=>e?reject(e):resolve()))};
}

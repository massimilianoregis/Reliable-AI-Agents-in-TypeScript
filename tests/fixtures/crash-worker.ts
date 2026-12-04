import pg from "pg";
import { PostgresRuntime } from "../../src/postgres-runtime.ts";
import { HttpSupplier } from "../../simulators/supplier.ts";
const [tenant,id,origin]=process.argv.slice(2);
const pool=new pg.Pool({connectionString:process.env.RESTAURANT_DB});
try {
  const rt=new PostgresRuntime(pool);
  const claim=await rt.claim(tenant,id,60000);
  if(!claim)throw Error("claim denied");
  const outcome=await new HttpSupplier(origin).place(claim.command);
  if(outcome.kind!=="confirmed")throw Error("supplier not confirmed");
  // Explicit barrier after remote commit, before any local receipt transaction.
  process.send?.({kind:"committed",version:claim.version,receipt:outcome.receipt});
  setInterval(()=>{},1000); // parent kills this process at the barrier
} catch(error){console.error(error);await pool.end();process.exitCode=1;process.disconnect?.();}

import {database,json} from './db';
import {permitted,failure,success} from './risk';
import {loadOrders} from '../orders/order-manager';
import {routeOptimizer} from '../routing/optimizer';
import {publicClient} from '../blockchain/client';
import {TOKENS} from '../tokens';
import type {NormalizedOrder} from '../orders/types';
import type {Pool} from 'pg';
async function observe(db:Pool,o:NormalizedOrder){
 const b=await publicClient.getBlock({blockNumber:o.blockNumber}); if(!b.hash)throw new Error('Missing block hash');
 const c=await db.connect();try{await c.query('BEGIN');await c.query('INSERT INTO p7_orders(chain_id,order_id,signed_order,signature) VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING',[o.chainId,o.id.toLowerCase(),o.encodedOrder,o.signature]);
 const prior=await c.query('SELECT 1 FROM p7_observations WHERE chain_id=$1 AND order_id=$2 AND block_hash=$3',[o.chainId,o.id.toLowerCase(),b.hash]);
 if(prior.rowCount){await c.query('COMMIT');return;}
 const a=Object.values(TOKENS).find(t=>t.address.toLowerCase()===o.tokenIn.toLowerCase());const z=Object.values(TOKENS).find(t=>t.address.toLowerCase()===o.tokenOut.toLowerCase());
 let status='rejected';let payload:unknown={order:o};
 if(a&&z&&o.chainId===8453&&o.deadline>Math.floor(Date.now()/1000)&&await permitted(db)){
 const results=await routeOptimizer.optimize(a,z,o.amountIn,o.requiredOutput,o.blockNumber); const best=results[0];
 const check=await publicClient.getBlock({blockNumber:o.blockNumber});if(check.hash!==b.hash)throw new Error('Block changed');
 status=best?'estimate':'no_route';payload={order:o,results,reason:'Route estimate only; no verified settlement or historical gas accounting'};
 }
 await c.query('INSERT INTO p7_observations(chain_id,order_id,block_number,block_hash,block_time,status,payload) VALUES($1,$2,$3,$4,to_timestamp($5),$6,$7::jsonb) ON CONFLICT DO NOTHING',[o.chainId,o.id.toLowerCase(),o.blockNumber.toString(),b.hash,b.timestamp.toString(),status,json(payload)]);await c.query('COMMIT');
 }catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}}
async function main(){const db=database();try{if(!await permitted(db))throw new Error('Risk latch open');const orders=await loadOrders();for(const o of orders){try{await observe(db,o);}catch(e){await failure(db);throw e;}}await success(db);console.log(`Processed ${orders.length} validated orders`);}finally{await db.end();}}
main().catch(e=>{console.error(e.message);process.exitCode=1;});

import {database} from './db';
// Observation-time replay; first qualifying observation per order, no future selection.
async function main(){const db=database();try{const from=process.argv[2],to=process.argv[3];if(!from||!to||!Number.isFinite(Date.parse(from))||!Number.isFinite(Date.parse(to))||Date.parse(from)>=Date.parse(to))throw new Error('Usage: replay FROM_ISO TO_ISO');
 const counts=await db.query('SELECT status,count(*)::text AS count FROM p7_observations WHERE observed_at >= $1 AND observed_at < $2 GROUP BY status ORDER BY status',[from,to]);console.table(counts.rows);
 const r=await db.query(`WITH picked AS (SELECT DISTINCT ON(chain_id,order_id) chain_id,order_id,net_usd FROM p7_observations WHERE observed_at >= $1 AND observed_at < $2 AND status='simulated' AND net_usd >= 5 ORDER BY chain_id,order_id,observed_at,id) SELECT count(*)::text AS candidates, sum(net_usd)::text AS hypothetical_net_usd FROM picked`,[from,to]);console.table(r.rows);console.log('Not realized P&L; no competition or fill probability model. NULL means no qualifying verified observations.');
 }finally{await db.end();}}
main().catch(e=>{console.error(e.message);process.exitCode=1;});

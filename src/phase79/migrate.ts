import {readFile} from 'node:fs/promises';
import {db} from '../phase78/core';
async function main(){const p=db();try{const c=await p.connect();try{await c.query('BEGIN');await c.query('SELECT pg_advisory_xact_lock(703)');await c.query(await readFile('migrations/003_historical_simulations.sql','utf8'));await c.query('COMMIT');console.log('Phase 7A.9 migration ready');}catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}}finally{await p.end();}}
main().catch(e=>{console.error(e.message);process.exitCode=1;});

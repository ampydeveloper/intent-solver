import { database } from './db';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
async function main(){const pool=database(); try {const c=await pool.connect(); try {
 await c.query('BEGIN'); await c.query('SELECT pg_advisory_xact_lock(701)');
 await c.query('CREATE TABLE IF NOT EXISTS p7_migrations (version text PRIMARY KEY, checksum text NOT NULL)');
 const version='001_phase7a'; const sql=await readFile('migrations/001_phase7a.sql','utf8'); const checksum=createHash('sha256').update(sql).digest('hex');
 const r=await c.query('SELECT checksum FROM p7_migrations WHERE version=$1',[version]);
 if(r.rowCount){if(r.rows[0].checksum!==checksum)throw new Error('Migration checksum changed');}else{await c.query(sql);await c.query('INSERT INTO p7_migrations VALUES($1,$2)',[version,checksum]);}
 await c.query('COMMIT'); console.log('Migration ready');
 }catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}}finally{await pool.end();}}
main().catch(e=>{console.error(e.message);process.exitCode=1;});

import 'dotenv/config';
import { Pool } from 'pg';
export function assertSimulation() {
  if (process.env.EXECUTION_MODE !== 'simulation' || process.env.ENABLE_AUTO_EXECUTION !== 'false' || process.env.ENABLE_FLASH_LOANS !== 'false') throw new Error('Simulation-only flags required');
}
export function database() {
  assertSimulation();
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL required');
  return new Pool({connectionString:process.env.DATABASE_URL,max:4,connectionTimeoutMillis:5000,statement_timeout:15000});
}
export const json = (v:unknown) => JSON.stringify(v,(_,x)=>typeof x==='bigint'?x.toString():x);

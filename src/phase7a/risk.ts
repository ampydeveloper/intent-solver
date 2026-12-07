import type {Pool} from 'pg';
// Single collector process only. A persistent failure latch; manual reset after review.
export async function permitted(db:Pool){const r=await db.query("SELECT opened_at IS NULL AS allowed FROM p7_risk WHERE name='simulation'");return r.rows[0]?.allowed===true;}
export async function failure(db:Pool){await db.query("UPDATE p7_risk SET failures=failures+1, opened_at=CASE WHEN failures+1>=3 THEN COALESCE(opened_at,now()) ELSE opened_at END WHERE name='simulation'");}
export async function success(db:Pool){await db.query("UPDATE p7_risk SET failures=0 WHERE name='simulation' AND opened_at IS NULL");}

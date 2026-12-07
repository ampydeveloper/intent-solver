import {db} from '../phase78/core';
async function main(){const p=db();try{console.table((await p.query('SELECT status,reason,count(*) FROM p79_eligibility GROUP BY 1,2')).rows);console.table((await p.query('SELECT status,count(*) FROM p79_fixture_runs GROUP BY 1')).rows);console.log('No verified historical P&L; fixture results are synthetic.');}finally{await p.end();}}
main().catch(e=>{console.error(e.message);process.exitCode=1;});

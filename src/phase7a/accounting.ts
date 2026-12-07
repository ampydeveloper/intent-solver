// All monetary inputs are integer micro-USD. Never use floating point for totals.
export function account(gross:bigint,cost:bigint,risk:bigint){if(cost<0n||risk<0n)throw new Error('Negative cost');return gross-cost-risk;}
export function decimal(v:bigint){const a=v<0n?-v:v;return `${v<0n?'-':''}${a/1000000n}.${(a%1000000n).toString().padStart(6,'0')}`;}
export function eligible(status:string,net:bigint,min:bigint){return status==='simulated'&&net>=min&&net>0n;}

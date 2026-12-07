import type {Token} from '../tokens';
export type Dex='Uniswap V3'|'Aerodrome';
export type Hop={from:Token;to:Token;dex:Dex};
export type Quote={amountOut:bigint;blockNumber:bigint;feeTier?:number;stable?:boolean};
export type Provider=(hop:Hop,amount:bigint,block:bigint)=>Promise<Quote|null>;
export function routes(base:Token,others:Token[]):Hop[][] {
 const ds:Dex[]=['Uniswap V3','Aerodrome']; const out:Hop[][]=[];
 for(const a of others) for(const d of ds) for(const e of ds) if(d!==e) out.push([{from:base,to:a,dex:d},{from:a,to:base,dex:e}]);
 for(const a of others) for(const b of others) if(a.address!==b.address) for(const d of ds) for(const e of ds) for(const f of ds) out.push([{from:base,to:a,dex:d},{from:a,to:b,dex:e},{from:b,to:base,dex:f}]);
 return out;
}
export function accounting(input:bigint,output:bigint,cost:bigint,riskBps:bigint){
 if(input<=0n||output<0n||cost<0n||riskBps<0n||riskBps>10000n) throw Error('Invalid accounting');
 const gross=output-input,risk=(input*riskBps+9999n)/10000n;
 return {gross,risk,cost,net:gross-risk-cost};
}
export async function evaluate(route:Hop[],input:bigint,block:bigint,provider:Provider){
 if(input<=0n||route.length<2||route.length>3||route[0].from.address!==route[route.length-1].to.address) throw Error('Invalid cycle');
 const legs=[];let amount=input;
 for(let i=0;i<route.length;i++){const hop=route[i];if(hop.from.address===hop.to.address||(i>0&&route[i-1].to.address!==hop.from.address))throw Error('Discontinuous route');const q=await provider(hop,amount,block);if(!q||q.amountOut<=0n)return null;if(q.blockNumber!==block)throw Error('Wrong quote block');legs.push({...hop,amountIn:amount,...q});amount=q.amountOut;}
 return {input,output:amount,legs};
}

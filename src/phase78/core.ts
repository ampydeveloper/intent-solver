import 'dotenv/config';
import { createPublicClient, http, getAddress, parseAbi, type Address } from 'viem';
import { base } from 'viem/chains';
import { Pool } from 'pg';
export function guard(){
 if(process.env.EXECUTION_MODE!=='simulation'||process.env.ENABLE_AUTO_EXECUTION!=='false'||process.env.ENABLE_FLASH_LOANS!=='false') throw Error('Simulation flags required');
}
export function db(){guard(); if(!process.env.DATABASE_URL) throw Error('DATABASE_URL missing'); return new Pool({connectionString:process.env.DATABASE_URL,max:2,statement_timeout:15000});}
export function rpc(){guard(); if(!process.env.BASE_RPC_URL) throw Error('BASE_RPC_URL missing'); return createPublicClient({chain:base,transport:http(process.env.BASE_RPC_URL,{timeout:15000,retryCount:1})});}
export const hash=(v:unknown):v is `0x${string}`=>typeof v==='string'&&/^0x[0-9a-f]{64}$/i.test(v);
const hex=(v:unknown)=>typeof v==='string'&&v.length<=131074&&/^0x(?:[0-9a-f]{2})+$/i.test(v);
export function validate(v:unknown){
 if(!v||typeof v!=='object') throw Error('Invalid order');
 const o=v as Record<string,unknown>;
 if(o.chainId!==8453||o.type!=='Dutch_V3'||o.orderStatus!=='filled'||!hash(o.orderHash)||!hash(o.txHash)||!hex(o.encodedOrder)||!hex(o.signature)) throw Error('Unsupported order');
 const integer=(x:unknown):x is number=>typeof x==='number'&&Number.isSafeInteger(x)&&x>0;
 if(!integer(o.fillBlock)||!integer(o.createdAt)||!integer(o.fillTimestamp)||o.fillTimestamp<o.createdAt||o.fillTimestamp>4102444800) throw Error('Invalid timestamps or block');
 return {id:o.orderHash.toLowerCase(),tx:o.txHash.toLowerCase(),block:o.fillBlock,created:o.createdAt,filled:o.fillTimestamp,payload:o};
}
export const registry=[
 {symbol:'USDC',address:getAddress('0x833589fcd6edb6e08f4c7c32d4f71b54bda02913'),decimals:6},
 {symbol:'WETH',address:getAddress('0x4200000000000000000000000000000000000006'),decimals:18},
 {symbol:'AERO',address:getAddress('0x940181a94a35a4569e4529a3cdfb74e38fd98631'),decimals:18},
 {symbol:'cbBTC',address:getAddress('0xcbb7c0000ab88b473b1f5afd9ef808440eed33bf'),decimals:8},
 {symbol:'USDbC',address:getAddress('0xd9aaec86b65d86f6a7b5b1b0c42ffa531710b6ca'),decimals:6}
];
export async function verifyToken(address:Address,blockNumber:bigint){const t=registry.find(t=>t.address.toLowerCase()===address.toLowerCase()); if(!t) throw Error('Not allowlisted'); const c=rpc(); if(await c.getChainId()!==8453) throw Error('Wrong chain'); if(!await c.getCode({address,blockNumber})) throw Error('No token code'); const d=await c.readContract({address,blockNumber,abi:parseAbi(['function decimals() view returns (uint8)']),functionName:'decimals'}); if(d!==t.decimals) throw Error('Decimals mismatch'); return t;}
export function gasCost(gas:bigint,price:bigint,l1:bigint|null){if(gas<0n||price<0n||(l1!==null&&l1<0n)) throw Error('Negative fee');return l1===null?null:gas*price+l1;}

import { CosignedV3DutchOrder } from '@uniswap/uniswapx-sdk';
import { getAddress, zeroAddress } from 'viem';
import { registry, validate } from '../phase78/core';
export function classify(payload: unknown, block: bigint, timestamp: bigint) {
 const o=validate(payload);
 const order=CosignedV3DutchOrder.parse(String(o.payload.encodedOrder),8453);
 const i=order.info;
 const excluded=(reason:string)=>({status:'excluded' as const,reason});
 if(order.hash().toLowerCase()!==o.id) return excluded('hash mismatch');
 if(getAddress(i.reactor)!==getAddress('0x000000008a8330b5d1f43a62bf4c673a49f27ba0')) return excluded('reactor mismatch');
 if(BigInt(i.deadline)<=timestamp) return excluded('expired');
 if(BigInt(o.created)>timestamp) return excluded('not yet created at reference block');
 if(getAddress(i.cosignerData.exclusiveFiller)!==zeroAddress && block<=BigInt(i.cosignerData.decayStartBlock.toString())) return excluded('exclusive period');
 const resolved=order.resolve({currentBlock:Number(block)});
 const supported=(a:string)=>registry.some(t=>t.address.toLowerCase()===a.toLowerCase());
 if(!supported(resolved.input.token)||!resolved.outputs.length||resolved.outputs.some(x=>!supported(x.token))) return excluded('unsupported token');
 return {status:'unverified' as const,reason:'Availability, signatures, nonce, liquidity and transaction ordering not verified'};
}

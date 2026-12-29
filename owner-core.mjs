const slugPattern=/^[a-z0-9][a-z0-9-]{0,62}$/;
const noncePattern=/^[a-f0-9]{32}$/;
export const bridgeRoot='https://yumis84.github.io';
export const prefix='otz-owner-qna-v1:';
export function profileOrigin(slug){return typeof slug==='string'&&slugPattern.test(slug)?'https://'+slug+'.xn--b1ajuq0c.com':null}
export function isProfileOrigin(origin,slug){return origin===profileOrigin(slug)&&origin!==null}
export function decodeQuestionId(ref){if(typeof ref!=='string'||!/^[a-f0-9]{64}$/.test(ref))return null;const p=ref.slice(0,32);return [p.slice(0,8),p.slice(8,12),p.slice(12,16),p.slice(16,20),p.slice(20)].join('-')}
export function bridgeAccept(event,child,slug){const d=event.data;return Boolean(child&&event.source===child&&isProfileOrigin(event.origin,slug)&&d&&d.slug===slug&&noncePattern.test(d.nonce)&&[prefix+'check',prefix+'answer'].includes(d.type))}
export function validBridgeCheck(event,opener,slug,nonce){const d=event.data;return Boolean(opener&&event.source===opener&&event.origin===bridgeRoot&&d?.type===prefix+'checked'&&d.slug===slug&&d.nonce===nonce&&d.allowed===true)}
export function validReplyResult(event,opener,slug,nonce,id){const d=event.data;return Boolean(opener&&event.source===opener&&event.origin===bridgeRoot&&d?.type===prefix+'answered'&&d.slug===slug&&d.nonce===nonce&&d.id===id)}
export function randomNonce(){return crypto.randomUUID().replaceAll('-','')}

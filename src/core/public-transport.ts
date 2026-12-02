import {lookup} from 'node:dns/promises';
import {isIP} from 'node:net';
import {request as httpRequest} from 'node:http';
import {request as httpsRequest} from 'node:https';
import {Readable} from 'node:stream';
import {createGunzip, createInflate, createBrotliDecompress} from 'node:zlib';
import {ipIsUnsafe, validatePublicHttpUrl} from './guard.js';

/** Public-only transport shared by OpenAPI imports, legacy checks and webhooks.
 * Resolve once for the actual connection to prevent DNS rebinding between
 * validation and the HTTP client's own lookup. Never follow redirects here.
 */
async function publicFetch(input:string|URL, init:RequestInit={}):Promise<Response>{
  const url=await validatePublicHttpUrl(String(input));
  const host=url.hostname.replace(/^\[|\]$/g,'');
  const addresses=isIP(host)?[{address:host,family:isIP(host)}]:await lookup(host,{all:true,verbatim:true});
  if(!addresses.length||addresses.some(item=>ipIsUnsafe(item.address)))throw new Error('Public target required');
  const target=addresses.find(item=>item.family===4)??addresses[0]!;
  init.signal?.throwIfAborted();
  if(init.body!=null&&typeof init.body!=='string')throw new Error('Unsupported body');
  return new Promise((resolve,reject)=>{
    const headers=Object.fromEntries(new Headers(init.headers).entries());
    headers['accept-encoding']='identity';headers.host=url.host;
    const req=(url.protocol==='https:'?httpsRequest:httpRequest)({hostname:target.address,port:url.port||undefined,path:url.pathname+url.search,method:init.method??'GET',headers,servername:isIP(host)?undefined:host,signal:init.signal??undefined},res=>{
      const outputHeaders=new Headers();for(const [name,value] of Object.entries(res.headers))if(value!==undefined)outputHeaders.set(name,Array.isArray(value)?value.join(', '):value);
      const status=res.statusCode??502;
      if(init.method==='HEAD'||[204,205,304].includes(status)){res.resume();resolve(new Response(null,{status,headers:outputHeaders}));return;}
      let stream:Readable=res;
      const encoding=res.headers['content-encoding'];
      const decoder=encoding==='gzip'?createGunzip():encoding==='deflate'?createInflate():encoding==='br'?createBrotliDecompress():undefined;
      if(decoder){res.on('error',error=>decoder.destroy(error));decoder.on('close',()=>res.destroy());stream=res.pipe(decoder);outputHeaders.delete('content-encoding');outputHeaders.delete('content-length');}
      resolve(new Response(Readable.toWeb(stream) as ReadableStream<Uint8Array>,{status,headers:outputHeaders}));
    });req.on('error',reject);req.end(init.body??undefined);
  });
}
// Internal object also provides a narrow transport seam for deterministic tests.
export const publicTransport={fetch:publicFetch};

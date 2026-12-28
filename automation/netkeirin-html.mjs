import {AcquisitionError} from './racecard-fallback.mjs';

const MAX_BYTES=3*1024*1024;
export async function readNetHtml(input,{fetchImpl=fetch}={}){
 const url=new URL(input), params=url.searchParams;
 const listing=url.pathname==='/race/api_race_list.html'&&params.get('pid')==='api_race_list'&&/^\d{8}$/.test(params.get('kaisai_date')||'')&&/^(\d{2})?$/.test(params.get('jyocd')??'-');
 const race=url.pathname==='/race/entry/'&&/^\d{12}$/.test(params.get('race_id')||'');
 if(url.origin!=='https://keirin.netkeiba.com'||url.username||url.password||!(listing||race))throw new Error('netkeirin public URL is invalid');
 const response=await fetchImpl(url,{redirect:'manual',signal:AbortSignal.timeout(30000)});
 const status=response.status;
 if([401,403,429].includes(status))throw new AcquisitionError('ACCESS_RESTRICTED','netkeirin HTTP '+status+'：アクセス制限のため停止');
 if(status>=300&&status<400){
  const destination=new URL(response.headers.get('location')||url,url);
  if(/\/(?:login|challenge)(?:[/?]|$)/i.test(destination.pathname)||destination.hostname!==url.hostname)
   throw new AcquisitionError('ACCESS_RESTRICTED','netkeirin：認証または別ホストへの遷移のため停止');
  throw new AcquisitionError('SOURCE_HTTP_ERROR','netkeirin：意図しないリダイレクトのため停止');
 }
 if(!response.ok)throw new AcquisitionError(status===404?'RACECARD_NOT_PUBLISHED':'SOURCE_HTTP_ERROR','netkeirin HTTP '+status);
 const type=response.headers.get('content-type')||'';
 const charset=(type.match(/(?:^|;)\s*charset\s*=\s*"?([a-z\d_-]+)\b/i)?.[1]||'').toLowerCase();
 if(!/^text\/html\b/i.test(type)||charset&&!['utf-8','utf8'].includes(charset))throw new AcquisitionError('SOURCE_HTTP_ERROR','netkeirin：未対応の文字コードまたはContent-Type');
 if(Number(response.headers.get('content-length'))>MAX_BYTES||!response.body)throw new AcquisitionError('SOURCE_HTTP_ERROR','netkeirin：応答サイズまたは本文未確認');
 const reader=response.body.getReader();
 const decoder=new TextDecoder('utf-8',{fatal:true});
 let bytes=0,html='';
 try{
  for(;;){
   const {done,value}=await reader.read();
   if(done)break;
   bytes+=value.byteLength;
   if(bytes>MAX_BYTES)throw new Error('応答サイズ上限');
   html+=decoder.decode(value,{stream:true});
  }
  html+=decoder.decode();
 }catch(e){
  void reader.cancel().catch(()=>{});
  throw new AcquisitionError('SOURCE_HTTP_ERROR','netkeirin：UTF-8の受信または本文検証に失敗', {reason:e.code||e.message});
 }
 return html;
}
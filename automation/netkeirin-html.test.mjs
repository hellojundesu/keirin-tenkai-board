import test from 'node:test';
import assert from 'node:assert/strict';
import {readNetHtml} from './netkeirin-html.mjs';
const listing='https://keirin.netkeiba.com/race/api_race_list.html?pid=api_race_list&kaisai_date=20261228&jyocd=';
const input='<li id="btn_jyoname_13"><a>いわき平</a></li><li id="btn_jyoname_35"><a>平塚</a></li>';
const ok=bytes=>new Response(bytes,{headers:{'content-type':'text/html; charset='}});
test('blank charset is decoded as strict UTF-8',async()=>{
 const html=await readNetHtml(listing,{fetchImpl:async()=>ok(new TextEncoder().encode(input))});
 assert.equal(html,input);
});
test('invalid bytes and unsupported explicit encodings are not guessed',async()=>{
 await assert.rejects(readNetHtml(listing,{fetchImpl:async()=>ok(Uint8Array.of(0xff))}),/UTF-8/);
 await assert.rejects(readNetHtml(listing,{fetchImpl:async()=>new Response(input,{headers:{'content-type':'text/html; charset=Shift_JIS'}})}),/文字コード/);
});
test('access control stops, and login redirects are not followed',async()=>{
 for(const status of [401,403,429,302]){
  await assert.rejects(readNetHtml(listing,{fetchImpl:async(url,opts)=>{
   assert.equal(opts.redirect,'manual');
   return new Response(null,{status,headers:status===302?{location:'/login'}:{}});
  }}),{code:'ACCESS_RESTRICTED'});
 }
});
test('reject all other URLs before contacting them',async()=>{
 for(const url of ['https://example.com/race/entry/?race_id=202612281301','https://keirin.netkeiba.com/account/','https://keirin.netkeiba.com/race/entry/?race_id=bad']){
  await assert.rejects(readNetHtml(url,{fetchImpl:()=>assert.fail('unexpected network call')}),/invalid/);
 }
});
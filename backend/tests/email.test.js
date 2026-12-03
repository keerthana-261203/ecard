import test from 'node:test';
import assert from 'node:assert/strict';
import {sendPasswordResetEmail,sendInquiryNotificationEmail} from '../src/services/email.js';

test('sends a reset email through the Resend REST API',async()=>{
 const oldFetch=globalThis.fetch,oldKey=process.env.RESEND_API_KEY,oldFrom=process.env.EMAIL_FROM;let call;
 try{process.env.RESEND_API_KEY='test-key';process.env.EMAIL_FROM='ECard <sender@example.test>';globalThis.fetch=async(url,options)=>{call={url,options};return{ok:true,json:async()=>({id:'email_test'})};};const response=await sendPasswordResetEmail({to:'person@example.test',resetUrl:'https://ecard.example/reset-password/'+ 'a'.repeat(64)});assert.equal(response.id,'email_test');assert.equal(call.url,'https://api.resend.com/emails');assert.equal(call.options.headers.Authorization,'Bearer test-key');const payload=JSON.parse(call.options.body);assert.deepEqual(payload.to,['person@example.test']);assert.match(payload.html,/30 minutes/);}finally{globalThis.fetch=oldFetch;if(oldKey===undefined)delete process.env.RESEND_API_KEY;else process.env.RESEND_API_KEY=oldKey;if(oldFrom===undefined)delete process.env.EMAIL_FROM;else process.env.EMAIL_FROM=oldFrom;}
});
test('reports a rejected Resend request',async()=>{
 const oldFetch=globalThis.fetch,oldKey=process.env.RESEND_API_KEY,oldFrom=process.env.EMAIL_FROM;
 try{process.env.RESEND_API_KEY='test-key';process.env.EMAIL_FROM='sender@example.test';globalThis.fetch=async()=>({ok:false,status:401,text:async()=> 'unauthorized'});await assert.rejects(sendPasswordResetEmail({to:'person@example.test',resetUrl:'https://ecard.example/reset'}),/could not be delivered/);}finally{globalThis.fetch=oldFetch;if(oldKey===undefined)delete process.env.RESEND_API_KEY;else process.env.RESEND_API_KEY=oldKey;if(oldFrom===undefined)delete process.env.EMAIL_FROM;else process.env.EMAIL_FROM=oldFrom;}
});

test('sends inquiry notifications through Resend and escapes visitor content',async()=>{
 const oldFetch=globalThis.fetch,oldKey=process.env.RESEND_API_KEY,oldFrom=process.env.EMAIL_FROM;let call;
 try{process.env.RESEND_API_KEY='test-key';process.env.EMAIL_FROM='sender@example.test';globalThis.fetch=async(url,options)=>{call={url,options};return{ok:true,json:async()=>({id:'inquiry_email_test'})};};const result=await sendInquiryNotificationEmail({to:'owner@example.test',ownerName:'Owner',cardName:'Studio',visitorName:'<img src=x>',visitorEmail:'visitor@example.test',visitorPhone:'+15555550123',message:'<script>alert(1)</script>'});assert.equal(result.id,'inquiry_email_test');assert.equal(call.url,'https://api.resend.com/emails');const payload=JSON.parse(call.options.body);assert.deepEqual(payload.to,['owner@example.test']);assert.match(payload.html,/&lt;script&gt;/);assert.doesNotMatch(payload.html,/<script>/);}finally{globalThis.fetch=oldFetch;if(oldKey===undefined)delete process.env.RESEND_API_KEY;else process.env.RESEND_API_KEY=oldKey;if(oldFrom===undefined)delete process.env.EMAIL_FROM;else process.env.EMAIL_FROM=oldFrom;}
});

test('reports failed inquiry notification delivery without claiming success',async()=>{
 const oldFetch=globalThis.fetch,oldKey=process.env.RESEND_API_KEY,oldFrom=process.env.EMAIL_FROM;
 try{process.env.RESEND_API_KEY='test-key';process.env.EMAIL_FROM='sender@example.test';globalThis.fetch=async()=>({ok:false,status:503,text:async()=> 'provider unavailable'});await assert.rejects(sendInquiryNotificationEmail({to:'owner@example.test',visitorName:'Visitor',visitorEmail:'visitor@example.test',visitorPhone:'1234567',message:'Hello'}),/could not be delivered/);}finally{globalThis.fetch=oldFetch;if(oldKey===undefined)delete process.env.RESEND_API_KEY;else process.env.RESEND_API_KEY=oldKey;if(oldFrom===undefined)delete process.env.EMAIL_FROM;else process.env.EMAIL_FROM=oldFrom;}
});

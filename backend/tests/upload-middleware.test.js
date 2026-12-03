import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import {createServer} from 'node:http';
import {profileImageUpload} from '../src/services/upload.js';

async function startTestServer(){
 const app=express();
 app.post('/upload',profileImageUpload.single('image'),(req,res)=>req.file?res.status(200).json({size:req.file.size,mimetype:req.file.mimetype}):res.status(400).json({error:'Choose a JPG, PNG, or WebP image under 5 MB.'}));
 app.use((error,req,res,next)=>res.status(error.code==='LIMIT_FILE_SIZE'?413:400).json({error:error.code||error.message}));
 const server=createServer(app);
 await new Promise((resolve,reject)=>server.listen(0,'127.0.0.1',error=>error?reject(error):resolve()));
 return{server,url:'http://127.0.0.1:'+server.address().port+'/upload'};
}
function formWithFile(content,type,name){const form=new FormData();form.append('image',new Blob([content],{type}),name);return form;}

test('accepts allowed image types into memory storage',async t=>{const {server,url}=await startTestServer();t.after(()=>server.close());const bytes=Uint8Array.from([137,80,78,71,13,10,26,10]);const response=await fetch(url,{method:'POST',body:formWithFile(bytes,'image/png','avatar.png')});assert.equal(response.status,200);assert.deepEqual(await response.json(),{size:8,mimetype:'image/png'});});
test('rejects unsupported image types',async t=>{const {server,url}=await startTestServer();t.after(()=>server.close());const response=await fetch(url,{method:'POST',body:formWithFile('not an image','image/svg+xml','avatar.svg')});assert.equal(response.status,400);});
test('enforces the five megabyte file size limit',async t=>{const {server,url}=await startTestServer();t.after(()=>server.close());const bytes=new Uint8Array(5*1024*1024+1);const response=await fetch(url,{method:'POST',body:formWithFile(bytes,'image/png','large.png')});assert.equal(response.status,413);assert.equal((await response.json()).error,'LIMIT_FILE_SIZE');});

#!/usr/bin/env node
const fs = require('fs');
const c = fs.readFileSync('C:/Users/LebestAchi/Desktop/gestlocatif/public/platform.js', 'utf8');
const lines = c.split('\n');
lines.forEach((l,i)=>{ if(l.includes("el('content').innerHTML=")) console.log(i+1 + ': ' + l.substring(0,100)); });
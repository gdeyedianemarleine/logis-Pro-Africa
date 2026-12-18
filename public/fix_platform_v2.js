#!/usr/bin/env node
const fs = require('fs');

const filePath = 'C:/Users/LebestAchi/Desktop/gestlocatif/public/platform.js';
let content = fs.readFileSync(filePath, 'utf8');

let changes = 0;

// Fix 1: Line 25 - el('side').innerHTML=` -> el('side').innerHTML=attrToData(
if (content.includes("el('side').innerHTML=`<button class=\"brand\"")) {
  content = content.replace(
    "el('side').innerHTML=`<button class=\"brand\"",
    "el('side').innerHTML=attrToData(`<button class=\"brand\""
  );
  changes++;
  console.log('Fixed el(side).innerHTML');
}

// Fix 2: Line 30 - el('top').innerHTML=` -> el('top').innerHTML=attrToData(
if (content.includes("el('top').innerHTML=`<button class=\"icon-btn menu\"")) {
  content = content.replace(
    "el('top').innerHTML=`<button class=\"icon-btn menu\"",
    "el('top').innerHTML=attrToData(`<button class=\"icon-btn menu\""
  );
  changes++;
  console.log('Fixed el(top).innerHTML');
}

// Fix 3: Line 34 - el('heading').innerHTML=` -> el('heading').innerHTML=attrToData(
if (content.includes("el('heading').innerHTML=`<div><h1>${text}</h1>")) {
  content = content.replace(
    "el('heading').innerHTML=`<div><h1>${text}</h1>",
    "el('heading').innerHTML=attrToData(`<div><h1>${text}</h1>"
  );
  changes++;
  console.log('Fixed el(heading).innerHTML');
}

// Fix 4: Line 57 - el('content').innerHTML=` -> el('content').innerHTML=attrToData(
if (content.includes("el('content').innerHTML=`<section class=\"kpis saKpis\">")) {
  content = content.replace(
    "el('content').innerHTML=`<section class=\"kpis saKpis\">",
    "el('content').innerHTML=attrToData(`<section class=\"kpis saKpis\">"
  );
  changes++;
  console.log('Fixed el(content).innerHTML (overview)');
}

// Fix 5: Line 111 - el('content').innerHTML=` -> el('content').innerHTML=attrToData(
if (content.includes("el('content').innerHTML=`<section class=\"panel saPanel\"><div class=\"saFilters\">")) {
  content = content.replace(
    "el('content').innerHTML=`<section class=\"panel saPanel\"><div class=\"saFilters\">",
    "el('content').innerHTML=attrToData(`<section class=\"panel saPanel\"><div class=\"saFilters\">"
  );
  changes++;
  console.log('Fixed el(content).innerHTML (list)');
}

// Fix 6: Line 153 - el('content').innerHTML=` in catch block
if (content.includes("el('content').innerHTML=`<div class=\"panel stack saPanel\">${esc(e.message)}")) {
  content = content.replace(
    "el('content').innerHTML=`<div class=\"panel stack saPanel\">${esc(e.message)}",
    "el('content').innerHTML=attrToData(`<div class=\"panel stack saPanel\">${esc(e.message)}"
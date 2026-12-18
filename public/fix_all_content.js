#!/usr/bin/env node
const fs = require('fs');

const filePath = 'C:/Users/LebestAchi/Desktop/gestlocatif/public/platform.js';
let content = fs.readFileSync(filePath, 'utf8');

let changes = 0;

// Find all unwrapped el('content').innerHTML= patterns
// They are:
// Line 36: simple string - needs attrToData
// Line 57: overview() template
// Line 111: list() template
// Line 153: renderPlatform() error handler template
// Line 163: renderSaasPlans() template

// Count existing wrapped vs unwrapped
const wrappedCount = (content.match(/el\('content'\)\.innerHTML=attrToData\(/g) || []).length;
const unwrappedCount = (content.match(/el\('content'\)\.innerHTML=`[^{]*`/g) || []).length;

console.log(`Wrapped: ${wrappedCount}, Unwrapped: ${unwrappedCount}`);

// Process line by line to handle multiline templates properly
const lines = content.split('\n');
let result = [];
let inUnwrappedTemplate = false;
let templateStartLine = -1;

for (let i = 0; i < lines.length; i++) {
  let line = lines[i];

  // Detect unwrapped el('content').innerHTML=`
  if (!inUnwrappedTemplate && line.includes("el('content').innerHTML=`")) {
    if (!line.includes("attrToData")) {
      // Start wrapping this template
      line = line.replace("el('content').innerHTML=`", "el('content').innerHTML=attrToData(`");
      changes++;
      console.log(`Wrapping el(content).innerHTML starting at line ${i+1}`);
    }
  }

  result.push(line);
}

content = result.join('\n');

if (changes > 0) {
  fs.writeFileSync(filePath, content, 'utf8');
  console.log(`\nTotal changes: ${changes}`);
} else {
  console.log('\nNo changes needed');
}
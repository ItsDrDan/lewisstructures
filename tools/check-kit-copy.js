#!/usr/bin/env node
/* The model-kit engine has one source: this repo's assets/kit3d.js (window.Kit3D, API in its header). Peptide Party! keeps a
   byte-identical copy in aminoacids/assets/kit3d.js (never loaded from the other repo at run time). This check fails if the two copies differ.
   When you change the engine, change it in one repo, copy the file to the other, and run both repos' checks.
   Usage: ~/.local/node/bin/node tools/check-kit-copy.js   (from github/lewisstructures; needs the sibling clone github/aminoacids) */
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const here = path.join(__dirname, '..', 'assets', 'kit3d.js'), other = path.join(__dirname, '..', '..', 'aminoacids', 'assets', 'kit3d.js');
const sha = f => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex').slice(0, 12);
if (!fs.existsSync(here)){ console.log('FAIL assets/kit3d.js is missing'); process.exit(1); }
if (!fs.existsSync(other)){ console.log('skip: ../aminoacids is not cloned next to this repo, so the copies cannot be compared'); process.exit(0); }
const a = fs.readFileSync(here), b = fs.readFileSync(other);
if (!a.equals(b)){ console.log(`FAIL assets/kit3d.js (${sha(here)}) differs from aminoacids/assets/kit3d.js (${sha(other)}): copy the engine so both are the same file`); process.exit(1); }
console.log(`kit3d.js copies match (${a.length} bytes, sha256 ${sha(here)}): 1 passed`);

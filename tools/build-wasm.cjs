const fs = require('node:fs');
const path = require('node:path');

const wat = fs.readFileSync(path.join(__dirname, 'diff.wat'), 'utf8');
require('wabt')().then((wabt) => {
  const mod = wabt.parseWat('diff.wat', wat);
  mod.resolveNames();
  mod.validate();
  const { buffer } = mod.toBinary({ log: false, write_debug_names: false });
  const bytes = Buffer.from(buffer);
  fs.writeFileSync(path.join(__dirname, 'diff.wasm'), bytes);
  const b64 = bytes.toString('base64');
  fs.writeFileSync(path.join(__dirname, 'diff.wasm.b64'), b64);
  console.log('wasm bytes', bytes.length, '| base64 chars', b64.length);
  // sanity: instantiate and check the export exists
  const m = new WebAssembly.Module(bytes);
  const i = new WebAssembly.Instance(m);
  console.log('exports', Object.keys(i.exports), '| search arity', i.exports.search.length, '| memory pages', i.exports.memory.buffer.byteLength / 65536);
});
// Reference plugin.
//
// Runs in a Web Worker with no ambient fetch, storage, or DOM. Everything you
// can touch arrives on the `junction` object, and only because manifest.json
// declared the matching permission. Try calling fetch() here: it is undefined.

let count = 0;

exports.activate = async () => {
  await junction.registerCommand('hello', 'Say hello');
  count = Number((await junction.storage.get('count')) ?? 0);
  await junction.log(`hello plugin ready (used ${count} times)`);
};

exports.onCommand = async (name) => {
  if (name !== 'hello') return null;
  count += 1;
  await junction.storage.set('count', count);
  return `Hello from a sandboxed worker. That is ${count} time(s).`;
};

exports.deactivate = async () => {
  await junction.storage.set('count', count);
};

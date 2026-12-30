import {existsSync, readFileSync} from 'node:fs';
import vm from 'node:vm';

const root = new URL('../', import.meta.url);
const read = path => readFileSync(new URL(path, root), 'utf8');
const html = read('index.html');
const features = read('features.js');
const readme = read('README.md');
const manifest = JSON.parse(read('manifest.webmanifest'));

new vm.Script(features, {filename: 'features.js'});
const inlineScripts = [...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)]
  .map(match => match[1])
  .filter(script => script.trim());
for (const [index, script] of inlineScripts.entries()) {
  new vm.Script(script, {filename: `index-inline-${index + 1}.js`});
}
const version = html.match(/id="versionCounter"[^>]*>version (\d+)</)?.[1];
if (!version) throw new Error('Version counter missing');
const serviceWorker = existsSync(new URL('sw.js', root)) ? read('sw.js') : '';
if (serviceWorker) {
  new vm.Script(serviceWorker, {filename: 'sw.js'});
  if (!serviceWorker.includes(`jarvis-static-v${version}`)) {
    throw new Error('Service worker cache version mismatch');
  }
}
if (!readme.includes(`« version ${version} »`)) throw new Error('README version mismatch');

const requiredIds = [
  'orb', 'sommaire', 'menuToggle', 'menuClose', 'menuSearch', 'quickWeather', 'quickToday', 'quickBriefing', 'quickMemory',
  'quickMap', 'quickMessages', 'quickThemes', 'quickVoice', 'quickNews',
  'quickGames', 'quickCountdown', 'quickImages', 'quickSummarize', 'quickCamera',
  'groqKey', 'saveGroqKey', 'pageView', 'pageContent', 'versionCounter'
];
for (const id of requiredIds) {
  if (!html.includes(`id="${id}"`)) throw new Error(`Missing #${id}`);
}
for (const id of ['quickDate', 'quickFlashcards', 'quickNotes', 'quickHeadset']) {
  if (html.includes(`id="${id}"`)) throw new Error(`Removed option is still present: #${id}`);
}
if (!Array.isArray(manifest.icons) || manifest.icons.length < 2) {
  throw new Error('PWA icons are missing');
}

console.log(`Static mobile checks passed (version ${version})`);

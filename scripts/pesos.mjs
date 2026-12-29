// Anota el peso de cada video. wrangler lo ejecuta solo antes de publicar.
import { readdirSync, statSync, writeFileSync } from 'node:fs';
const out = {};
for (const f of readdirSync('public/video')) out[`/video/${f}`] = statSync(`public/video/${f}`).size;
writeFileSync('src/pesos.json', JSON.stringify(out, null, 1) + '\n');

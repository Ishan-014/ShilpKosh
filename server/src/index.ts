import os from 'node:os';
import cors from 'cors';
import express from 'express';
import { config, hasOpenAI } from './config.js';
import { db } from './db.js';
import { pages } from './pages.js';
import { api, errorHandler } from './routes.js';
import { providerChain } from './services/backgroundRemoval.js';
import { seedIfEmpty } from './seed.js';

const app = express();
app.use(cors());
app.use(express.json({ limit: '2mb' }));
app.use('/uploads', express.static(config.paths.uploads, { maxAge: '7d' }));
app.use('/api', api);
app.use(pages); // public /verify/:id and /p/:id pages (QR targets)
app.get('/', (_req, res) => res.send('ShilpKosh API is running. Try /api/health'));
app.use(errorHandler);

await seedIfEmpty();

app.listen(config.port, '0.0.0.0', () => {
  const ips = Object.values(os.networkInterfaces())
    .flat()
    .filter((n) => n && n.family === 'IPv4' && !n.internal)
    .map((n) => n!.address);
  console.log(`\n🪔 ShilpKosh API on port ${config.port}`);
  console.log(`   Local:   http://localhost:${config.port}/api/health`);
  for (const ip of ips) console.log(`   Network: http://${ip}:${config.port}   ← use this in mobile/.env (EXPO_PUBLIC_API_URL)`);
  console.log(`   OpenAI:  ${hasOpenAI() ? `on (${config.openai.model})` : 'OFF – demo mode (set OPENAI_API_KEY)'}`);
  console.log(`   BG removal chain: ${providerChain().join(' → ') || 'disabled'}`);
  console.log(`   Data: ${db.users.length} users, ${db.products.length} products\n`);
});

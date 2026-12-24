import { handler } from './src/app.js';

Deno.serve({ port: Number(Deno.env.get('PORT')) || 8000 }, handler);

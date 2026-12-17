import { config } from './config.js';
import { createApp } from './app.js';
import { projectStore } from './storage/projectStore.js';

async function main() {
  await projectStore.init();
  const app = createApp();
  app.listen(config.port, () => {
    console.log(`[GliderPromptStudio] API server listening on http://localhost:${config.port}`);
  });
}

main().catch((err) => {
  console.error('[GliderPromptStudio] Fatal startup error:', err);
  process.exit(1);
});

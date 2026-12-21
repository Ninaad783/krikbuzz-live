import { createAppInstance } from './app.js';
import { config } from './config.js';

async function main() {
  const instance = await createAppInstance();
  instance.server.listen(config.port, () => {
    console.log(
      `[krikbuzz-live] Server (${config.instanceId}) listening on http://localhost:${config.port} | pubsub=${instance.pubsub.mode} | db=${instance.db.dialect}`
    );
  });

  const shutdown = async () => {
    console.log('[krikbuzz-live] Shutting down...');
    await instance.close();
    process.exit(0);
  };

  process.on('SIGINT', () => void shutdown());
  process.on('SIGTERM', () => void shutdown());
}

void main();

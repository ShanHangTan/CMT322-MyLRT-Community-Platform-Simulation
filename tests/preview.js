// Optional local walkthrough. The temporary database disappears when you stop the server.
import { startLocalApp } from './local-app.js';

const preview = await startLocalApp();
console.log('Open', preview.url + '/tracker.html');
console.log('Local test member: aina@example.org');
console.log('Temporary password:', preview.password);
console.log('Press Ctrl+C to stop the preview.');
process.once('SIGINT', async () => {
    await preview.close();
    process.exit(0);
});

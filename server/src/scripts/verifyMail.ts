import dotenv from 'dotenv';
import path from 'node:path';
import { verifyMailTransport } from '../config/mail';

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

verifyMailTransport()
  .then((res) => {
    if (!res.ok) {
      console.error(`⚠️  [${res.mode}] ${res.message}`);
      process.exit(1);
    }
    console.log(`✅ [${res.mode}] ${res.message}`);
  })
  .catch((err: any) => {
    // Log message cleanly without printing secrets or SMTP_PASS
    console.error(`❌ Mail transport verification failed: ${err?.message || 'Connection/auth error'}`);
    process.exit(1);
  });

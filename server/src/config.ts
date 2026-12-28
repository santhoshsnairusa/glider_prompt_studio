import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootEnvPath = path.resolve(__dirname, '../../.env');

dotenv.config({ path: rootEnvPath });
dotenv.config();

export const config = {
  port: Number(process.env.PORT || 4010),
  clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
  mongodbUri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/glider_prompt_studio',
  authSecret: process.env.AUTH_SECRET || 'glider-dev-secret-change-in-production',
  sessionCookieName: 'glider_session',
  fallbackDataFile: path.resolve(__dirname, '../data/projects-fallback.json'),
  google: {
    clientId: process.env.GOOGLE_CLIENT_ID || '',
    clientSecret: process.env.GOOGLE_CLIENT_SECRET || '',
    redirectUri: process.env.GOOGLE_REDIRECT_URI || 'http://localhost:4010/api/cloud/google/callback',
  },
  onedrive: {
    clientId: process.env.ONEDRIVE_CLIENT_ID || '',
    clientSecret: process.env.ONEDRIVE_CLIENT_SECRET || '',
    redirectUri: process.env.ONEDRIVE_REDIRECT_URI || 'http://localhost:4010/api/cloud/onedrive/callback',
    tenant: process.env.ONEDRIVE_TENANT || 'common',
  },
  feedback: {
    appName: 'Glider App Studio',
    recipientEmail: process.env.FEEDBACK_RECIPIENT_EMAIL || 'sales@nexawaretech.com',
    smtpHost: process.env.SMTP_HOST || '',
    smtpPort: Number(process.env.SMTP_PORT || 587),
    smtpSecure:
      process.env.SMTP_SECURE !== undefined
        ? process.env.SMTP_SECURE === 'true'
        : Number(process.env.SMTP_PORT || 587) === 465,
    smtpUser: process.env.SMTP_USER || '',
    smtpPass: process.env.SMTP_PASS || '',
    smtpFrom: process.env.SMTP_FROM || 'no-reply@nexawaretech.com',
  },
  ai: {
    provider: (process.env.GLOBAL_AI_PROVIDER || 'ollama').trim().toLowerCase(),
    model: (process.env.GLOBAL_AI_MODEL || 'qwen2.5:1.5b').trim(),
    endpointUrl: (
      process.env.GLOBAL_AI_ENDPOINT_URL ||
      (process.env.NODE_ENV === 'production'
        ? 'http://ollama:11434/v1/chat/completions'
        : 'http://127.0.0.1:11434/v1/chat/completions')
    ).trim(),
    apiKey: (process.env.GLOBAL_AI_API_KEY || '').trim(),
    timeoutMs: Math.max(10000, Number(process.env.GLOBAL_AI_TIMEOUT_MS || 90000)),
    temperature: Number.isFinite(Number(process.env.GLOBAL_AI_TEMPERATURE))
      ? Number(process.env.GLOBAL_AI_TEMPERATURE)
      : 0.2,
    numCtx: Math.max(1024, Number(process.env.GLOBAL_AI_NUM_CTX || 4096)),
  },
};

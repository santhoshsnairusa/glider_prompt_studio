import { Router } from 'express';
import {
  createGoogleAuthUrl,
  createOneDriveAuthUrl,
  getCloudStatus,
  handleGoogleCallback,
  handleOneDriveCallback,
} from '../services/cloudExportService.js';
import { config } from '../config.js';

export const cloudRouter = Router();

cloudRouter.get('/status', (_req, res) => {
  res.json(getCloudStatus());
});

cloudRouter.get('/google/auth', (_req, res) => {
  const url = createGoogleAuthUrl();
  if (!url) {
    return res.status(400).json({
      error: 'Google Drive OAuth is not configured. Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET to .env.',
    });
  }
  return res.redirect(url);
});

cloudRouter.get('/google/callback', async (req, res) => {
  try {
    await handleGoogleCallback(String(req.query.code || ''), String(req.query.state || ''));
    return res.redirect(`${config.clientOrigin}/?cloudConnected=google_drive`);
  } catch (err) {
    return res.status(400).send(`Google Drive OAuth error: ${err instanceof Error ? err.message : String(err)}`);
  }
});

cloudRouter.get('/onedrive/auth', (_req, res) => {
  const url = createOneDriveAuthUrl();
  if (!url) {
    return res.status(400).json({
      error: 'OneDrive OAuth is not configured. Add ONEDRIVE_CLIENT_ID and ONEDRIVE_CLIENT_SECRET to .env.',
    });
  }
  return res.redirect(url);
});

cloudRouter.get('/onedrive/callback', async (req, res) => {
  try {
    await handleOneDriveCallback(String(req.query.code || ''), String(req.query.state || ''));
    return res.redirect(`${config.clientOrigin}/?cloudConnected=onedrive`);
  } catch (err) {
    return res.status(400).send(`OneDrive OAuth error: ${err instanceof Error ? err.message : String(err)}`);
  }
});

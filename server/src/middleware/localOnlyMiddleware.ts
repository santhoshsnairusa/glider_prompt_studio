import type { NextFunction, Request, Response } from 'express';

const LOOPBACK_IPS = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);

function normalizeIp(raw: string | undefined): string {
  return (raw || '').trim().toLowerCase();
}

/**
 * Returns true only when the HTTP request originates from the same machine
 * running the Node server (loopback interface and not forwarded from a remote client).
 * This guarantees remote users on a hosted server never read or write the server's disk —
 * their project files stay strictly on their own local machine via browser File System Access.
 */
export function isLocalClientRequest(req: Request): boolean {
  const forwardedFor = req.headers['x-forwarded-for'];
  if (forwardedFor) {
    const firstHop = String(Array.isArray(forwardedFor) ? forwardedFor[0] : forwardedFor)
      .split(',')[0]
      ?.trim()
      .toLowerCase();
    if (firstHop && !LOOPBACK_IPS.has(firstHop)) {
      return false;
    }
  }

  const remoteAddr = normalizeIp(req.socket?.remoteAddress || req.ip);
  return LOOPBACK_IPS.has(remoteAddr);
}

export function requireLocalClient(req: Request, res: Response, next: NextFunction) {
  if (isLocalClientRequest(req)) {
    return next();
  }
  return res.status(403).json({
    code: 'LOCAL_MACHINE_ONLY',
    error:
      'Project files must stay on your own local machine. Use "Connect Local Folder" in your browser so files save directly to your chosen folder.',
  });
}

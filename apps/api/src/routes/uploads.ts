import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { Router } from 'express';
import { z } from 'zod';
import { authenticate } from '../middleware/auth';
import { validateBody } from '../middleware/validate';

export const uploadsRouter = Router();

export const UPLOADS_DIR = process.env.VERCEL
  ? path.join(os.tmpdir(), 'navjivan-uploads')
  : path.resolve(process.cwd(), 'uploads');

const ALLOWED_MIME_EXT: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'application/pdf': '.pdf',
};

const UploadBase64Schema = z.object({
  fileName: z.string().trim().min(1).max(120),
  mimeType: z.string().trim(),
  dataBase64: z.string().min(10),
});

uploadsRouter.post(
  '/',
  authenticate,
  validateBody(UploadBase64Schema),
  async (req, res) => {
    const { mimeType, dataBase64 } = req.body as z.infer<
      typeof UploadBase64Schema
    >;

    const ext = ALLOWED_MIME_EXT[mimeType.toLowerCase()];
    if (!ext) {
      res.status(400).json({
        error: 'Unsupported file type. Allowed: JPEG, PNG, WEBP, PDF',
      });
      return;
    }

    const stripped = dataBase64.replace(/^data:[^;]+;base64,/, '');
    const buffer = Buffer.from(stripped, 'base64');
    if (buffer.byteLength === 0 || buffer.byteLength > 4 * 1024 * 1024) {
      res.status(400).json({
        error: 'File must be non-empty and under 4 MB',
      });
      return;
    }

    await fs.mkdir(UPLOADS_DIR, { recursive: true });
    const storedName = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${ext}`;
    const targetPath = path.join(UPLOADS_DIR, storedName);
    await fs.writeFile(targetPath, buffer);

    const baseUrl = `${req.protocol}://${req.get('host')}`;
    res.status(201).json({
      url: `${baseUrl}/uploads/${storedName}`,
      path: `/uploads/${storedName}`,
      sizeBytes: buffer.byteLength,
    });
  },
);

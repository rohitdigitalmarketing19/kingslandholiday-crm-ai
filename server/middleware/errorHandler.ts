import { Request, Response, NextFunction } from 'express';

export function errorHandler(err: Error, req: Request, res: Response, next: NextFunction): void {
  console.error('❌ Server Error:', err.message);
  const status = (err as any).status && Number.isInteger((err as any).status) ? (err as any).status : 500;
  res.status(status).json({
    error: status >= 500 ? 'Internal Server Error' : err.message,
  });
}

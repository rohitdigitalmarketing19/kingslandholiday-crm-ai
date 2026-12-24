import { Request, Response, NextFunction } from 'express';

// In-memory rate limiting store
interface RateLimitRecord {
  count: number;
  resetAt: number;
}

const rateLimitStore: Record<string, RateLimitRecord> = {};
let rateLimitPruneCounter = 0;

/**
 * Security Headers Middleware — Protects against XSS, Clickjacking, MIME sniffing & drive-by attacks
 */
export function securityHeadersMiddleware(req: Request, res: Response, next: NextFunction): void {
  // Prevent MIME type sniffing
  res.setHeader('X-Content-Type-Options', 'nosniff');
  
  // Prevent Clickjacking framing
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  
  // Enable browser XSS filtering
  res.setHeader('X-XSS-Protection', '1; mode=block');
  
  // Restrict referrer information sent to external sites
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  
  // Disable Flash/PDF cross-domain policies
  res.setHeader('X-Permitted-Cross-Domain-Policies', 'none');
  
  // Restrict browser features
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');

  // Enforce HTTPS when served over TLS / reverse-proxy HTTPS
  if (req.secure || req.headers['x-forwarded-proto'] === 'https') {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }

  // Content Security Policy for CRM SPA + Razorpay + Google Fonts
  res.setHeader(
    'Content-Security-Policy',
    [
      "default-src 'self'",
      "script-src 'self' 'unsafe-inline' https://checkout.razorpay.com",
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
      "font-src 'self' https://fonts.gstatic.com data:",
      "img-src 'self' data: blob: https:",
      "connect-src 'self' https://api.razorpay.com https://lumberjack.razorpay.com",
      "frame-src 'self' https://api.razorpay.com https://checkout.razorpay.com",
      "frame-ancestors 'self'",
      "base-uri 'self'",
      "object-src 'none'",
    ].join('; '),
  );

  // Prevent caching of sensitive API responses
  if (req.path.startsWith('/api')) {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
  }

  next();
}

/**
 * Rate Limiting Middleware — Protects against DoS & Brute-Force attacks
 */
export function rateLimiterMiddleware(maxRequests: number = 200, windowMs: number = 60 * 1000) {
  return (req: Request, res: Response, next: NextFunction) => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown-ip';
    const key = `${ip}:${req.baseUrl}${req.path}`;
    const now = Date.now();
    rateLimitPruneCounter++;
    if (rateLimitPruneCounter >= 500) {
      rateLimitPruneCounter = 0;
      for (const k of Object.keys(rateLimitStore)) {
        if (rateLimitStore[k].resetAt <= now) delete rateLimitStore[k];
      }
    }

    if (!rateLimitStore[key] || now > rateLimitStore[key].resetAt) {
      rateLimitStore[key] = {
        count: 1,
        resetAt: now + windowMs
      };
      return next();
    }

    rateLimitStore[key].count++;

    if (rateLimitStore[key].count > maxRequests) {
      return res.status(429).json({
        error: 'Too many requests. Please slow down and try again in a minute.',
        retryAfterSeconds: Math.ceil((rateLimitStore[key].resetAt - now) / 1000)
      });
    }

    next();
  };
}

/**
 * Input Sanitization Helper — Strips malicious script tags from incoming request payloads
 * Safely ignores base64 binary data and file payloads to prevent data corruption.
 */
export function sanitizeInput(input: any, keyName?: string): any {
  // Never sanitize binary / base64 / file payload keys
  if (keyName && /file|base64|data|pdf|receipt|buffer/i.test(keyName)) {
    return input;
  }

  if (typeof input === 'string') {
    // If it's a long data URI or raw base64 chunk, don't modify it to avoid corruption
    if (input.startsWith('data:') || input.length > 50000) {
      return input;
    }
    return input
      .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
      .replace(/on\w+="[^"]*"/gi, '')
      .replace(/javascript:[^\s"]*/gi, '');
  }
  if (Array.isArray(input)) {
    return input.map(item => sanitizeInput(item));
  }
  if (input !== null && typeof input === 'object') {
    const sanitized: Record<string, any> = {};
    for (const key of Object.keys(input)) {
      sanitized[key] = sanitizeInput(input[key], key);
    }
    return sanitized;
  }
  return input;
}

/**
 * Request Body Sanitizer Middleware
 */
export function bodySanitizerMiddleware(req: Request, res: Response, next: NextFunction): void {
  // Skip binary / backup restore routes completely
  if (req.path.includes('/backup/restore-upload') || req.path.includes('/pdf-designs') || req.path.includes('/upload')) {
    return next();
  }
  if (req.body && typeof req.body === 'object') {
    req.body = sanitizeInput(req.body);
  }
  next();
}

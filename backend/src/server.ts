
import 'dotenv/config';

import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import session from 'express-session';
import connectPgSimple from 'connect-pg-simple';
import bcrypt from 'bcrypt';
import { Pool } from 'pg';

import { existsSync } from 'node:fs';
import { dirname, resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { createPermitRoutes } from './routes/permits.js';
import { createPublicPermitRoutes } from './routes/public-permits.js';

const app = express();

const IS_PRODUCTION = process.env.NODE_ENV === 'production';

const PORT = Number(
  process.env.PORT || (IS_PRODUCTION ? 3000 : 5000)
);

const APP_BASE_URL = (
  process.env.APP_BASE_URL || 'http://localhost:5173'
).replace(/\/+$/, '');

const FRONTEND_URL = (
  process.env.FRONTEND_URL || APP_BASE_URL
).replace(/\/+$/, '');

const DATABASE_URL = process.env.DATABASE_URL;
const SESSION_SECRET = process.env.SESSION_SECRET;

if (!DATABASE_URL) {
  throw new Error('DATABASE_URL environment variable is required');
}

if (!SESSION_SECRET) {
  throw new Error('SESSION_SECRET environment variable is required');
}

// Resolve frontend build directory relative to this compiled file.
// backend/dist/server.js -> WorkPass/frontend/dist
const currentFile = fileURLToPath(import.meta.url);
const currentDirectory = dirname(currentFile);

const frontendDistPath = resolve(
  currentDirectory,
  '../../frontend/dist'
);

const frontendIndexPath = join(
  frontendDistPath,
  'index.html'
);

// PostgreSQL connection.
const pool = new Pool({
  connectionString: DATABASE_URL,
  max: 10,
  connectionTimeoutMillis: 10000,
});

pool.on('error', (error) => {
  console.error('Unexpected PostgreSQL pool error:', error);
});

const PgSession = connectPgSimple(session);

// Trust Enhance's HTTPS reverse proxy.
app.set('trust proxy', 1);

app.use(helmet());

app.use(
  cors({
    origin: FRONTEND_URL,
    credentials: true,
  })
);

app.use(express.json({ limit: '2mb' }));

// Persistent PostgreSQL sessions.
app.use(
  session({
    store: new PgSession({
      pool,
      tableName: 'user_sessions',
      createTableIfMissing: true,
    }),

    secret: SESSION_SECRET,
    resave: false,
    saveUninitialized: false,

    cookie: {
      httpOnly: true,
      secure: IS_PRODUCTION,
      sameSite: 'lax',
      maxAge: 8 * 60 * 60 * 1000,
    },
  })
);

// ==========================================
// PUBLIC PERMIT VERIFICATION
// No admin login required.
// ==========================================

app.use(
  '/api/public/permits',
  createPublicPermitRoutes(pool)
);

// ==========================================
// ADMIN PERMIT ROUTES
// ==========================================

app.use(
  '/api/permits',
  createPermitRoutes(pool)
);

// ==========================================
// HEALTH CHECK
// ==========================================

app.get('/api/health', async (_req, res) => {
  try {
    await pool.query('SELECT 1');

    res.json({
      success: true,
      message: 'WorkPass API is running',
      database: 'connected',
    });

  } catch (error) {
    console.error('Health check error:', error);

    res.status(503).json({
      success: false,
      message: 'WorkPass API is running',
      database: 'disconnected',
    });
  }
});

// ==========================================
// ADMIN LOGIN
// ==========================================

app.post('/api/auth/login', async (req, res) => {
  try {
    const email = String(req.body.email || '')
      .trim()
      .toLowerCase();

    const password = String(req.body.password || '');

    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: 'Email and password are required',
      });
    }

    const result = await pool.query(
      `SELECT id, email, name, "passwordHash"
       FROM "User"
       WHERE email = $1`,
      [email]
    );

    const admin = result.rows[0];

    if (
      !admin ||
      !(await bcrypt.compare(password, admin.passwordHash))
    ) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password',
      });
    }

    req.session.regenerate((error) => {
      if (error) {
        console.error('Session regeneration error:', error);

        return res.status(500).json({
          success: false,
          message: 'Unable to create session',
        });
      }

      req.session.userId = admin.id;

      req.session.save((saveError) => {
        if (saveError) {
          console.error('Session save error:', saveError);

          return res.status(500).json({
            success: false,
            message: 'Unable to save session',
          });
        }

        return res.json({
          success: true,
          message: 'Login successful',
          user: {
            id: admin.id,
            email: admin.email,
            name: admin.name,
          },
        });
      });
    });

  } catch (error) {
    console.error('Login error:', error);

    return res.status(500).json({
      success: false,
      message: 'Login failed',
    });
  }
});

// ==========================================
// CURRENT ADMIN SESSION
// ==========================================

app.get('/api/auth/me', async (req, res) => {
  if (!req.session.userId) {
    return res.status(401).json({
      success: false,
      message: 'Not authenticated',
    });
  }

  try {
    const result = await pool.query(
      `SELECT id, email, name
       FROM "User"
       WHERE id = $1`,
      [req.session.userId]
    );

    const admin = result.rows[0];

    if (!admin) {
      return res.status(401).json({
        success: false,
        message: 'Admin account not found',
      });
    }

    return res.json({
      success: true,
      user: admin,
    });

  } catch (error) {
    console.error('Session verification error:', error);

    return res.status(500).json({
      success: false,
      message: 'Unable to verify session',
    });
  }
});

// ==========================================
// ADMIN LOGOUT
// ==========================================

app.post('/api/auth/logout', (req, res) => {
  req.session.destroy((error) => {
    if (error) {
      console.error('Logout error:', error);

      return res.status(500).json({
        success: false,
        message: 'Logout failed',
      });
    }

    res.clearCookie('connect.sid');

    return res.json({
      success: true,
      message: 'Logout successful',
    });
  });
});

// ==========================================
// SERVE REACT PRODUCTION BUILD
// ==========================================

if (
  existsSync(frontendDistPath) &&
  existsSync(frontendIndexPath)
) {
  console.log(
    `Serving React application from: ${frontendDistPath}`
  );

  app.use(
    express.static(frontendDistPath, {
      index: false,
    })
  );

  // React Router fallback.
  // API URLs are deliberately excluded.
  app.get(
    /^(?!\/api(?:\/|$)).*/,
    (req, res, next) => {
      if (!req.accepts('html')) {
        return next();
      }

      return res.sendFile(frontendIndexPath);
    }
  );

} else {
  console.warn(
    `React build not found at: ${frontendDistPath}`
  );

  app.get('/', (_req, res) => {
    return res.status(503).send(
      'WorkPass frontend build is not available.'
    );
  });
}

// ==========================================
// START SERVER
// ==========================================

const server = app.listen(PORT, '0.0.0.0', () => {
  console.log(`WorkPass server listening on port ${PORT}`);
  console.log(`Production mode: ${IS_PRODUCTION}`);
});

// Graceful shutdown.
function shutdown() {
  console.log('Shutting down WorkPass...');

  server.close(() => {
    void pool.end().finally(() => {
      process.exit(0);
    });
  });
}

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

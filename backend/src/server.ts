
import 'dotenv/config';

import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import session from 'express-session';
import connectPgSimple from 'connect-pg-simple';
import { createPermitRoutes } from './routes/permits.js';
import { createPublicPermitRoutes } from './routes/public-permits.js';
import bcrypt from 'bcrypt';
import { Pool } from 'pg';

const app = express();

const PORT = Number(process.env.PORT || 5000);
const FRONTEND_URL =
  process.env.FRONTEND_URL || 'http://localhost:5173';

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

const PgSession = connectPgSimple(session);

app.use(helmet());

app.use(
  cors({
    origin: FRONTEND_URL,
    credentials: true,
  })
);

app.use(express.json());

app.use(
  session({
    store: new PgSession({
      pool,
      tableName: 'user_sessions',
      createTableIfMissing: true,
    }),
    secret: process.env.SESSION_SECRET!,
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 8 * 60 * 60 * 1000,
    },
  })
);
app.use('/api/public/permits', createPublicPermitRoutes(pool));

app.use('/api/permits', createPermitRoutes(pool));

// Health check
app.get('/api/health', async (_req, res) => {
  try {
    await pool.query('SELECT 1');

    res.json({
      success: true,
      message: 'WorkPass API is running',
      database: 'connected',
    });
  } catch (error) {
    console.error(error);

    res.status(503).json({
      success: false,
      message: 'WorkPass API is running',
      database: 'disconnected',
    });
  }
});

// Admin login
app.post('/api/auth/login', async (req, res) => {
  try {
    const email = String(req.body.email || '').trim().toLowerCase();
    const password = String(req.body.password || '');

    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: 'Email and password are required',
      });
    }

    const result = await pool.query(
      'SELECT id, email, name, "passwordHash" FROM "User" WHERE email = $1',
      [email]
    );

    const admin = result.rows[0];

    if (!admin || !(await bcrypt.compare(password, admin.passwordHash))) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password',
      });
    }

    req.session.regenerate((error) => {
      if (error) {
        console.error(error);
        return res.status(500).json({
          success: false,
          message: 'Unable to create session',
        });
      }

      req.session.userId = admin.id;

      req.session.save((saveError) => {
        if (saveError) {
          console.error(saveError);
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

    res.status(500).json({
      success: false,
      message: 'Login failed',
    });
  }
});

// Current admin session
app.get('/api/auth/me', async (req, res) => {
  if (!req.session.userId) {
    return res.status(401).json({
      success: false,
      message: 'Not authenticated',
    });
  }

  try {
    const result = await pool.query(
      'SELECT id, email, name FROM "User" WHERE id = $1',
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
    console.error(error);

    return res.status(500).json({
      success: false,
      message: 'Unable to verify session',
    });
  }
});

// Admin logout
app.post('/api/auth/logout', (req, res) => {
  req.session.destroy((error) => {
    if (error) {
      console.error(error);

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

app.listen(PORT, () => {
  console.log(`WorkPass API running at http://localhost:${PORT}`);
});

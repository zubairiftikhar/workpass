
import 'dotenv/config';
import { Pool } from 'pg';
import bcrypt from 'bcrypt';

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

async function createAdmin() {
  const name = process.env.ADMIN_NAME;
  const email = process.env.ADMIN_EMAIL;
  const password = process.env.ADMIN_PASSWORD;

  if (!name || !email || !password) {
    throw new Error('ADMIN_NAME, ADMIN_EMAIL and ADMIN_PASSWORD are required.');
  }

  if (password.length < 12) {
    throw new Error('Admin password must be at least 12 characters.');
  }

  try {
    const existing = await pool.query(
      'SELECT id FROM "User" WHERE email = $1',
      [email]
    );

    if (existing.rowCount && existing.rowCount > 0) {
      console.log('Admin account already exists. No changes made.');
      return;
    }

    const passwordHash = await bcrypt.hash(password, 12);

    await pool.query(
      `INSERT INTO "User" (name, email, "passwordHash", "createdAt", "updatedAt")
       VALUES ($1, $2, $3, NOW(), NOW())`,
      [name, email.toLowerCase(), passwordHash]
    );

    console.log(`Admin account created: ${email.toLowerCase()}`);
  } finally {
    await pool.end();
  }
}

createAdmin().catch((error) => {
  console.error('Admin initialization failed:', error.message);
  process.exitCode = 1;
});

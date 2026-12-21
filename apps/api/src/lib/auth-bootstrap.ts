import { hashPassword } from './password';
import { prisma } from './prisma';

let bootstrapPromise: Promise<void> | null = null;

async function runPostgresAuthBootstrap(): Promise<void> {
  const dbUrl = process.env.DATABASE_URL || '';
  if (!dbUrl.startsWith('postgres')) {
    return;
  }

  await prisma.$executeRawUnsafe(
    `ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "username" TEXT;`,
  );
  await prisma.$executeRawUnsafe(
    `ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "passwordHash" TEXT;`,
  );
  await prisma.$executeRawUnsafe(
    `CREATE UNIQUE INDEX IF NOT EXISTS "User_username_key" ON "User"("username");`,
  );
  await prisma.$executeRawUnsafe(
    `ALTER TABLE "Society" ADD COLUMN IF NOT EXISTS "visitorPhotoRetentionDays" INTEGER NOT NULL DEFAULT 10;`,
  );

  const seedUsers = [
    {
      id: 'user_admin_navjivan',
      phone: '9825000001',
      username: 'admin',
      passwordHash: hashPassword('Admin@123'),
      name: 'Manish Chauhan',
      role: 'COMMITTEE_ADMIN',
    },
    {
      id: 'user_resident1_navjivan',
      phone: '9825000202',
      username: 'resident1',
      passwordHash: hashPassword('Resident@123'),
      name: 'Kirit Panchal',
      role: 'RESIDENT',
    },
    {
      id: 'user_guard_navjivan',
      phone: '9825000999',
      username: 'guard',
      passwordHash: hashPassword('Guard@123'),
      name: 'Rameshbhai Guard',
      role: 'SECURITY_GUARD',
    },
  ];

  for (const u of seedUsers) {
    await prisma.$executeRawUnsafe(
      `INSERT INTO "User" ("id", "phone", "username", "passwordHash", "name", "role", "isActive", "profileCompletion", "createdAt", "updatedAt")
       VALUES ($1, $2, $3, $4, $5, $6, true, 100, NOW(), NOW())
       ON CONFLICT ("phone") DO UPDATE SET
         "username" = COALESCE("User"."username", EXCLUDED."username"),
         "passwordHash" = COALESCE("User"."passwordHash", EXCLUDED."passwordHash"),
         "updatedAt" = NOW();`,
      u.id,
      u.phone,
      u.username,
      u.passwordHash,
      u.name,
      u.role,
    );
  }
}

/**
 * Ensures PostgreSQL `User` table has `username`/`passwordHash` columns and
 * default demo credentials when running against a hosted Postgres database
 * without direct port-5432 CLI access.
 */
export async function ensurePostgresAuthReady(): Promise<void> {
  if (!bootstrapPromise) {
    bootstrapPromise = runPostgresAuthBootstrap().catch((err) => {
      bootstrapPromise = null;
      console.warn('Postgres auth bootstrap skipped/failed:', err);
    });
  }
  await bootstrapPromise;
}

const cacheKey = '__ecardPrismaPromise';

export async function connectDatabase() {
  if (!process.env.DATABASE_URL) {
    throw new Error('DATABASE_URL is required. Set it in the project-root .env file.');
  }

  if (!globalThis[cacheKey]) {
    globalThis[cacheKey] = (async () => {
      const [{ PrismaClient }, { PrismaPg }] = await Promise.all([
        import('@prisma/client'),
        import('@prisma/adapter-pg'),
      ]);
      const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
      const client = new PrismaClient({ adapter });
      await client.$connect();
      return client;
    })().catch(error => {
      globalThis[cacheKey] = null;
      throw error;
    });
  }

  return globalThis[cacheKey];
}

export async function disconnectDatabase() {
  const pending = globalThis[cacheKey];
  if (!pending) return;
  globalThis[cacheKey] = null;
  const client = await pending.catch(() => null);
  if (client) await client.$disconnect();
}

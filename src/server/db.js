import pg from 'pg';

const databaseUrl = process.env.DATABASE_URL ? new URL(process.env.DATABASE_URL) : null;
const options = databaseUrl?.searchParams;
const channelBinding = options?.get('channel_binding');
const configuredPoolSize = Number(process.env.DB_POOL_MAX);
const defaultPoolSize = process.env.VERCEL === '1' ? 5 : 10;
// Keep node-postgres's existing certificate and hostname checks explicit.
if (options?.get('sslmode') === 'require' && options.get('uselibpqcompat') !== 'true') {
  options.set('sslmode', 'verify-full');
}
export const db = new pg.Pool({
  connectionString: databaseUrl?.href,
  enableChannelBinding: channelBinding === 'require' || channelBinding === 'prefer',
  max: Number.isInteger(configuredPoolSize) && configuredPoolSize > 0 ? configuredPoolSize : defaultPoolSize,
  allowExitOnIdle: true,
  connectionTimeoutMillis: 8000,
  idleTimeoutMillis: 30000,
  query_timeout: 15000,
});
db.on('error', error => console.error('Idle database connection closed:', error.code || error.name));

// Neon occasionally returns a transient DNS failure while resolving the pooler
// host. Pool connection timeouts also occur before a query reaches PostgreSQL.
// Queries that may have been sent are never retried.
const transient = new Set(['ENOTFOUND', 'EAI_AGAIN']);
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const baseQuery = db.query.bind(db);

async function withRetry(run) {
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await run();
    } catch (error) {
      const connectTimedOut = error.message === 'Connection terminated due to connection timeout';
      if (attempt >= 2 || (connectTimedOut ? attempt >= 1 : !transient.has(error.code))) throw error;
      await sleep(180 * (attempt + 1));
    }
  }
}

db.query = (...args) => withRetry(() => baseQuery(...args));

export async function transaction(work) {
  const client = await withRetry(() => db.connect());
  let releaseError;
  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    try {
      await client.query('ROLLBACK');
    } catch (rollbackError) {
      releaseError = rollbackError;
    }
    throw error;
  } finally {
    client.release(releaseError);
  }
}

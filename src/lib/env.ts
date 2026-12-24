import "server-only";

const POSTGRES_PROTOCOLS = ["postgres://", "postgresql://"];

export function getDatabaseUrl(): string {
  const value = process.env.DATABASE_URL;

  if (!value) {
    throw new Error(
      "DATABASE_URL is not set. Add your Neon Postgres connection string to the environment.",
    );
  }

  if (!POSTGRES_PROTOCOLS.some((protocol) => value.startsWith(protocol))) {
    throw new Error("DATABASE_URL must be a postgres:// or postgresql:// connection string.");
  }

  return value;
}

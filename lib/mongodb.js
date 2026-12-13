import { MongoClient } from "mongodb";

const globalForMongo = globalThis;

export async function getMongoClient() {
  const uri =
    process.env.VERCEL_ENV === "preview"
      ? process.env.MONGODB_URI_PREVIEW
      : process.env.MONGODB_URI;

  if (!uri) {
    throw new Error(
      process.env.VERCEL_ENV === "preview"
        ? "MONGODB_URI_PREVIEW is not configured for Preview."
        : "MONGODB_URI is not configured."
    );
  }

  if (
    !globalForMongo._mongoClientPromise ||
    globalForMongo._mongoClientUri !== uri
  ) {
    const client = new MongoClient(uri, {
      serverSelectionTimeoutMS: 5000,
    });

    globalForMongo._mongoClientUri = uri;
    globalForMongo._mongoClientPromise = client.connect().catch((error) => {
      globalForMongo._mongoClientPromise = null;
      globalForMongo._mongoClientUri = null;
      throw error;
    });
  }

  return globalForMongo._mongoClientPromise;
}

export async function getDb() {
  const client = await getMongoClient();
  return client.db(process.env.MONGODB_DB || "pgsdb");
}

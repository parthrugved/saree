import dns from "node:dns";
import mongoose, { Mongoose } from "mongoose";

interface MongooseCache {
  conn: Mongoose | null;
  promise: Promise<Mongoose> | null;
  uri?: string;
}

type GlobalWithMongoose = typeof globalThis & {
  mongoose?: MongooseCache;
};

const globalWithMongoose = globalThis as GlobalWithMongoose;

const cached: MongooseCache =
  globalWithMongoose.mongoose ??
  (globalWithMongoose.mongoose = { conn: null, promise: null });

function isSrvDnsError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  return (
    error.message.includes("querySrv") ||
    error.message.includes("ENOTFOUND") ||
    error.message.includes("ESERVFAIL") ||
    error.message.includes("ETIMEOUT")
  );
}

/**
 * Establishes and reuses a singleton MongoDB connection via Mongoose.
 * Reconnects cleanly if dropped or if MONGODB_URI changes in dev, and falls
 * back to public DNS resolvers when local ISP/router DNS drops SRV lookups.
 */
async function connectToDatabase(): Promise<Mongoose> {
  const mongodbUri = process.env.MONGODB_URI;

  if (!mongodbUri) {
    throw new Error(
      "MONGODB_URI environment variable is not configured."
    );
  }

  if (cached.uri && cached.uri !== mongodbUri) {
    cached.conn = null;
    cached.promise = null;
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
  }

  if (cached.conn && mongoose.connection.readyState === 1) {
    return cached.conn;
  }

  if (mongoose.connection.readyState === 0) {
    cached.conn = null;
  }

  if (!cached.promise) {
    const opts: mongoose.ConnectOptions = {
      bufferCommands: false,
      serverSelectionTimeoutMS: 10000,
      connectTimeoutMS: 10000,
      socketTimeoutMS: 45000,
      maxPoolSize: 10,
    };

    cached.uri = mongodbUri;
    cached.promise = mongoose
      .connect(mongodbUri, opts)
      .catch(async (error: unknown) => {
        if (mongodbUri.startsWith("mongodb+srv://") && isSrvDnsError(error)) {
          dns.setServers(["8.8.8.8", "1.1.1.1"]);
          return mongoose.connect(mongodbUri, opts);
        }
        throw error;
      });
  }

  try {
    cached.conn = await cached.promise;
  } catch (error) {
    cached.promise = null;
    cached.conn = null;
    throw error;
  }

  return cached.conn;
}

export default connectToDatabase;

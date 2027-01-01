const mongoose = require('mongoose');

// Cache connection across serverless invocations
let cached = global.__serveEaseMongoose;
if (!cached) {
  cached = global.__serveEaseMongoose = { conn: null, promise: null };
}

const connectDB = async () => {
  if (cached.conn && mongoose.connection.readyState === 1) {
    return cached.conn;
  }

  const uri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/online_service_booking';
  mongoose.set('strictQuery', true);

  if (!cached.promise) {
    cached.promise = mongoose
      .connect(uri, {
        serverSelectionTimeoutMS: 8000,
      })
      .then((conn) => {
        console.log(`[MongoDB] Connected to ${conn.connection.host} (DB: ${conn.connection.name})`);
        return conn;
      })
      .catch((err) => {
        cached.promise = null;
        throw err;
      });
  }

  try {
    cached.conn = await cached.promise;
    return cached.conn;
  } catch (err) {
    console.error(`[MongoDB] Connection error: ${err.message}`);
    if (!process.env.VERCEL && require.main === module) {
      process.exit(1);
    }
    throw err;
  }
};

module.exports = connectDB;

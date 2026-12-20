const { MongoClient } = require('mongodb');

// keep one connection between calls so we don't reconnect every request
let clientPromise = null;

function getClient() {
  if (!process.env.MONGODB_URI) {
    throw new Error('MONGODB_URI is not set in Vercel environment variables');
  }

  if (!clientPromise) {
    clientPromise = new MongoClient(process.env.MONGODB_URI, {
      serverSelectionTimeoutMS: 5000,
    }).connect();

    // if the connection fails, forget it so the next request can retry
    clientPromise.catch(() => {
      clientPromise = null;
    });
  }

  return clientPromise;
}

async function getPosts() {
  const client = await getClient();
  return client.db('anonblog').collection('posts');
}

module.exports = { getPosts };
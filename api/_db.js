const { MongoClient } = require('mongodb');

const MAX_DEPTH = 8; // how deep comment replies can go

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

async function getDb() {
  const client = await getClient();
  return client.db('anonblog');
}

// is this a valid mongo id string?
function isId(value) {
  return typeof value === 'string' && /^[a-f0-9]{24}$/i.test(value);
}

// optional name, falls back to Anonymous
function cleanName(value) {
  const name = typeof value === 'string' ? value.trim().slice(0, 30) : '';
  return name || 'Anonymous';
}

module.exports = { getDb, isId, cleanName, MAX_DEPTH };

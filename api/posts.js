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

module.exports = async function handler(req, res) {
  try {
    const client = await getClient();
    const posts = client.db('anonblog').collection('posts');

    // all posts, newest first
    if (req.method === 'GET') {
      const list = await posts
        .find({})
        .sort({ createdAt: -1 })
        .limit(200)
        .toArray();

      res.setHeader('Cache-Control', 'no-store');
      return res.status(200).json(
        list.map((p) => ({ id: p._id, text: p.text, createdAt: p.createdAt }))
      );
    }

    // new post
    if (req.method === 'POST') {
      const body = req.body || {};
      const text = typeof body.text === 'string' ? body.text.trim() : '';

      if (!text) {
        return res.status(400).json({ error: 'Post cannot be empty' });
      }
      if (text.length > 5000) {
        return res.status(400).json({ error: 'Post is too long' });
      }

      await posts.insertOne({ text: text, createdAt: new Date() });
      return res.status(201).json({ ok: true });
    }

    res.setHeader('Allow', 'GET, POST');
    return res.status(405).json({ error: 'Method not allowed' });
  } catch (err) {
    // this line shows up in Vercel -> Logs
    console.error('posts api error:', err.message);
    return res.status(500).json({ error: 'Server error' });
  }
};
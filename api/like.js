const { ObjectId } = require('mongodb');
const { getDb, isId } = require('./_db');

// what can be liked, and where it lives
const collections = { blog: 'blogs', comment: 'comments' };

module.exports = async function handler(req, res) {
  try {
    if (req.method !== 'POST') {
      res.setHeader('Allow', 'POST');
      return res.status(405).json({ error: 'Method not allowed' });
    }

    const body = req.body || {};

    if (!collections[body.type] || !isId(body.id)) {
      return res.status(400).json({ error: 'Bad request' });
    }

    const change = body.action === 'unlike' ? -1 : 1;
    const db = await getDb();

    // likes never go below zero
    const updated = await db.collection(collections[body.type]).findOneAndUpdate(
      { _id: new ObjectId(body.id) },
      [
        {
          $set: {
            likes: { $max: [0, { $add: [{ $ifNull: ['$likes', 0] }, change] }] },
          },
        },
      ],
      { returnDocument: 'after' }
    );

    if (!updated) {
      return res.status(404).json({ error: 'Not found' });
    }

    return res.status(200).json({ likes: updated.likes });
  } catch (err) {
    console.error('like api error:', err.message);
    return res.status(500).json({ error: 'Server error' });
  }
};

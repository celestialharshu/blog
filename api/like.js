const { ObjectId } = require('mongodb');
const { getPosts } = require('./_db');

module.exports = async function handler(req, res) {
  try {
    if (req.method !== 'POST') {
      res.setHeader('Allow', 'POST');
      return res.status(405).json({ error: 'Method not allowed' });
    }

    const body = req.body || {};

    if (typeof body.id !== 'string' || !/^[a-f0-9]{24}$/i.test(body.id)) {
      return res.status(400).json({ error: 'Bad id' });
    }

    const change = body.action === 'unlike' ? -1 : 1;
    const posts = await getPosts();

    // likes never go below zero
    const updated = await posts.findOneAndUpdate(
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
      return res.status(404).json({ error: 'Post not found' });
    }

    return res.status(200).json({ likes: updated.likes });
  } catch (err) {
    console.error('like api error:', err.message);
    return res.status(500).json({ error: 'Server error' });
  }
};
const { ObjectId } = require('mongodb');
const { getDb, isId, cleanName, MAX_DEPTH } = require('./_db');

module.exports = async function handler(req, res) {
  try {
    if (req.method !== 'POST') {
      res.setHeader('Allow', 'POST');
      return res.status(405).json({ error: 'Method not allowed' });
    }

    const body = req.body || {};
    const text = typeof body.text === 'string' ? body.text.trim() : '';

    if (!isId(body.postId)) {
      return res.status(400).json({ error: 'Bad blog id' });
    }
    if (!text || text.length > 2000) {
      return res.status(400).json({ error: 'Comment must be 1 to 2000 characters' });
    }

    const db = await getDb();
    const blogs = db.collection('blogs');
    const comments = db.collection('comments');

    const postId = new ObjectId(body.postId);
    const blog = await blogs.findOne({ _id: postId }, { projection: { _id: 1 } });
    if (!blog) {
      return res.status(404).json({ error: 'Blog not found' });
    }

    // replying to another comment?
    let parent = null;
    if (body.parentId) {
      if (!isId(body.parentId)) {
        return res.status(400).json({ error: 'Bad comment id' });
      }
      parent = await comments.findOne({ _id: new ObjectId(body.parentId) });
      if (!parent || !parent.postId.equals(postId)) {
        return res.status(404).json({ error: 'Comment not found' });
      }
      if ((parent.depth || 0) >= MAX_DEPTH) {
        return res.status(400).json({ error: 'Reply limit reached' });
      }
    }

    await comments.insertOne({
      postId: postId,
      parentId: parent ? parent._id : null,
      text: text,
      author: cleanName(body.author),
      createdAt: new Date(),
      likes: 0,
      depth: parent ? (parent.depth || 0) + 1 : 0,
    });

    // the blog keeps a count of all its comments
    await blogs.updateOne({ _id: postId }, { $inc: { commentCount: 1 } });

    return res.status(201).json({ ok: true });
  } catch (err) {
    console.error('comments api error:', err.message);
    return res.status(500).json({ error: 'Server error' });
  }
};

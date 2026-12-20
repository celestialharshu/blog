const { ObjectId } = require('mongodb');
const { getDb, isId, cleanName, MAX_DEPTH } = require('./_db');

const TOP_LIMIT = 3;       // top blogs on the home page
const RECENT_LIMIT = 50;   // recent blogs on the home page
const POPULAR_LIMIT = 5;   // popular posts in the sidebar

// engagement = likes + comments
const scoreStage = {
  $addFields: {
    score: {
      $add: [{ $ifNull: ['$likes', 0] }, { $ifNull: ['$commentCount', 0] }],
    },
  },
};

function preview(text) {
  const letters = Array.from(text);
  return letters.length > 200 ? letters.slice(0, 200).join('') + '...' : text;
}

function formatBlog(b, full) {
  return {
    id: String(b._id),
    title: b.title,
    author: b.author,
    createdAt: b.createdAt,
    likes: b.likes || 0,
    commentCount: b.commentCount || 0,
    body: full ? b.body : preview(b.body),
  };
}

function formatComment(c) {
  return {
    id: String(c._id),
    parentId: c.parentId ? String(c.parentId) : null,
    text: c.text,
    author: c.author,
    createdAt: c.createdAt,
    likes: c.likes || 0,
    depth: c.depth || 0,
  };
}

module.exports = async function handler(req, res) {
  try {
    const db = await getDb();
    const blogs = db.collection('blogs');
    const comments = db.collection('comments');

    if (req.method === 'GET') {
      res.setHeader('Cache-Control', 'no-store');

      // one blog with its comments and the popular list
      if (req.query && req.query.id) {
        if (!isId(req.query.id)) {
          return res.status(400).json({ error: 'Bad id' });
        }

        const blog = await blogs.findOne({ _id: new ObjectId(req.query.id) });
        if (!blog) {
          return res.status(404).json({ error: 'Blog not found' });
        }

        const commentDocs = await comments
          .find({ postId: blog._id })
          .sort({ createdAt: 1 })
          .limit(1000)
          .toArray();

        const popularDocs = await blogs
          .aggregate([
            scoreStage,
            { $sort: { score: -1, createdAt: -1 } },
            { $limit: POPULAR_LIMIT },
          ])
          .toArray();

        return res.status(200).json({
          maxDepth: MAX_DEPTH,
          blog: formatBlog(blog, true),
          comments: commentDocs.map(formatComment),
          popular: popularDocs.map((p) => ({ id: String(p._id), title: p.title })),
        });
      }

      // home page: top blogs by engagement, then recent blogs
      const topDocs = await blogs
        .aggregate([
          scoreStage,
          { $match: { score: { $gt: 0 } } },
          { $sort: { score: -1, createdAt: -1 } },
          { $limit: TOP_LIMIT },
        ])
        .toArray();

      const recentDocs = await blogs
        .find({ _id: { $nin: topDocs.map((b) => b._id) } })
        .sort({ createdAt: -1 })
        .limit(RECENT_LIMIT)
        .toArray();

      return res.status(200).json({
        top: topDocs.map((b) => formatBlog(b, false)),
        recent: recentDocs.map((b) => formatBlog(b, false)),
      });
    }

    // new blog
    if (req.method === 'POST') {
      const body = req.body || {};
      const title = typeof body.title === 'string' ? body.title.trim() : '';
      const text = typeof body.body === 'string' ? body.body.trim() : '';

      if (!title || title.length > 120) {
        return res.status(400).json({ error: 'Title must be 1 to 120 characters' });
      }
      if (!text || text.length > 5000) {
        return res.status(400).json({ error: 'Blog must be 1 to 5000 characters' });
      }

      const result = await blogs.insertOne({
        title: title,
        body: text,
        author: cleanName(body.author),
        createdAt: new Date(),
        likes: 0,
        commentCount: 0,
      });

      return res.status(201).json({ id: String(result.insertedId) });
    }

    res.setHeader('Allow', 'GET, POST');
    return res.status(405).json({ error: 'Method not allowed' });
  } catch (err) {
    // this line shows up in Vercel -> Logs
    console.error('blogs api error:', err.message);
    return res.status(500).json({ error: 'Server error' });
  }
};

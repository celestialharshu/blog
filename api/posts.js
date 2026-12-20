const { ObjectId } = require('mongodb');
const { getPosts } = require('./_db');

const MAX_DEPTH = 8;      // how deep replies can go
const HOT_LIMIT = 5;      // how many hot blogs to show
const RECENT_LIMIT = 50;  // how many recent blogs to show

// shape a document for the browser
function format(p) {
  return {
    id: String(p._id),
    parentId: p.parentId ? String(p.parentId) : null,
    text: p.text,
    createdAt: p.createdAt,
    likes: p.likes || 0,
    depth: p.depth || 0,
    replyCount: p.replyCount || 0,
  };
}

module.exports = async function handler(req, res) {
  try {
    const posts = await getPosts();

    // hot blogs, recent blogs and all their replies
    if (req.method === 'GET') {
      // hot = most likes + replies (only top level blogs)
      const hotDocs = await posts
        .aggregate([
          { $match: { parentId: null } },
          {
            $addFields: {
              score: {
                $add: [{ $ifNull: ['$likes', 0] }, { $ifNull: ['$replyCount', 0] }],
              },
            },
          },
          { $match: { score: { $gt: 0 } } },
          { $sort: { score: -1, createdAt: -1 } },
          { $limit: HOT_LIMIT },
        ])
        .toArray();

      const hotIds = hotDocs.map((p) => p._id);

      // recent = newest first, without the ones already shown as hot
      const recentDocs = await posts
        .find({ parentId: null, _id: { $nin: hotIds } })
        .sort({ createdAt: -1 })
        .limit(RECENT_LIMIT)
        .toArray();

      const rootIds = hotIds.concat(recentDocs.map((p) => p._id));

      // every reply that belongs to these blogs, oldest first
      const replyDocs = rootIds.length
        ? await posts
            .find({ rootId: { $in: rootIds }, parentId: { $ne: null } })
            .sort({ createdAt: 1 })
            .toArray()
        : [];

      const repliesByRoot = {};
      replyDocs.forEach((r) => {
        const key = String(r.rootId);
        if (!repliesByRoot[key]) repliesByRoot[key] = [];
        repliesByRoot[key].push(format(r));
      });

      const withReplies = (p) => {
        const out = format(p);
        out.replies = repliesByRoot[String(p._id)] || [];
        return out;
      };

      res.setHeader('Cache-Control', 'no-store');
      return res.status(200).json({
        maxDepth: MAX_DEPTH,
        hot: hotDocs.map(withReplies),
        recent: recentDocs.map(withReplies),
      });
    }

    // new blog or a reply to something
    if (req.method === 'POST') {
      const body = req.body || {};
      const text = typeof body.text === 'string' ? body.text.trim() : '';

      if (!text) {
        return res.status(400).json({ error: 'Post cannot be empty' });
      }
      if (text.length > 5000) {
        return res.status(400).json({ error: 'Post is too long' });
      }

      let parent = null;
      if (body.parentId) {
        if (typeof body.parentId !== 'string' || !/^[a-f0-9]{24}$/i.test(body.parentId)) {
          return res.status(400).json({ error: 'Bad parent id' });
        }
        parent = await posts.findOne({ _id: new ObjectId(body.parentId) });
        if (!parent) {
          return res.status(404).json({ error: 'Post not found' });
        }
        if ((parent.depth || 0) >= MAX_DEPTH) {
          return res.status(400).json({ error: 'Reply limit reached' });
        }
      }

      const _id = new ObjectId();
      const doc = {
        _id: _id,
        text: text,
        createdAt: new Date(),
        likes: 0,
        replyCount: 0,
        parentId: parent ? parent._id : null,
        rootId: parent ? parent.rootId || parent._id : _id,
        depth: parent ? (parent.depth || 0) + 1 : 0,
      };

      await posts.insertOne(doc);

      // the top blog keeps a count of all replies under it
      if (parent) {
        await posts.updateOne({ _id: doc.rootId }, { $inc: { replyCount: 1 } });
      }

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
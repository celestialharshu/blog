// small helpers used by every page

var statusEl = document.getElementById('status');

function showStatus(message) {
  if (statusEl) statusEl.textContent = message;
}

// make an element with some text
function el(tag, text, className) {
  var node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function makeButton(label, onClick) {
  var b = document.createElement('button');
  b.type = 'button';
  b.textContent = label;
  b.addEventListener('click', onClick);
  return b;
}

// send json, reject if the server says no
function postJson(url, data) {
  return fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  }).then(function (res) {
    if (!res.ok) throw new Error('request failed');
    return res.json();
  });
}

function getJson(url) {
  return fetch(url).then(function (res) {
    if (!res.ok) throw new Error('request failed');
    return res.json();
  });
}

// turn plain text into nodes, making links clickable (safe, no innerHTML)
function addTextWithLinks(parent, text) {
  var parts = text.split(/(https?:\/\/[^\s]+)/g);
  for (var i = 0; i < parts.length; i++) {
    if (i % 2 === 1) {
      var a = document.createElement('a');
      a.href = parts[i];
      a.textContent = parts[i];
      a.target = '_blank';
      a.rel = 'noopener noreferrer nofollow';
      parent.appendChild(a);
    } else if (parts[i]) {
      parent.appendChild(document.createTextNode(parts[i]));
    }
  }
}

function fullDate(dateStr) {
  return new Date(dateStr).toLocaleString();
}

function timeAgo(dateStr) {
  var seconds = Math.floor((Date.now() - new Date(dateStr).getTime()) / 1000);
  if (seconds < 60) return 'just now';

  var units = [['day', 86400], ['hour', 3600], ['minute', 60]];
  for (var i = 0; i < units.length; i++) {
    var count = Math.floor(seconds / units[i][1]);
    if (count >= 1) {
      if (units[i][0] === 'day' && count > 30) return new Date(dateStr).toLocaleDateString();
      return count + ' ' + units[i][0] + (count > 1 ? 's' : '') + ' ago';
    }
  }
}

// remember the name and likes in this browser
function readStore(key, fallback) {
  try {
    var value = JSON.parse(localStorage.getItem(key));
    return value === null ? fallback : value;
  } catch (e) {
    return fallback;
  }
}

function writeStore(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (e) {}
}

function getName() { return readStore('name', ''); }
function saveName(name) { writeStore('name', name.trim()); }

function makeNameInput() {
  var input = document.createElement('input');
  input.type = 'text';
  input.maxLength = 30;
  input.placeholder = 'Your name (optional)';
  input.value = getName();
  return input;
}

// like button for a blog or a comment (type is 'blog' or 'comment')
function makeLikeButton(type, item) {
  var key = type + ':' + item.id;
  var liked = readStore('liked', []);

  function label() {
    return (liked.indexOf(key) !== -1 ? 'Liked' : 'Like') + ' (' + item.likes + ')';
  }

  var btn = makeButton(label(), function () {
    var already = liked.indexOf(key) !== -1;
    btn.disabled = true;

    postJson('/api/like', { type: type, id: item.id, action: already ? 'unlike' : 'like' })
      .then(function (data) {
        item.likes = data.likes;
        if (already) liked.splice(liked.indexOf(key), 1);
        else liked.push(key);
        writeStore('liked', liked);
        btn.textContent = label();
      })
      .catch(function () {
        showStatus('Could not like. Try again.');
      })
      .then(function () {
        btn.disabled = false;
      });
  });

  return btn;
}

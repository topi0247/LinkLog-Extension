/**
 * LinkLog — options.js
 * 設定ページのロジック
 */

// ---- 初期化 ----

document.addEventListener('DOMContentLoaded', async () => {
  await loadSettings();
  setupEventListeners();
});

async function loadSettings() {
  const data = await chrome.storage.sync.get([
    'anthropicKey', 'notionKey', 'notionDbId', 'savedFriends'
  ]);

  if (data.anthropicKey) document.getElementById('anthropicKey').value = data.anthropicKey;
  if (data.notionKey) document.getElementById('notionKey').value = data.notionKey;
  if (data.notionDbId) document.getElementById('notionDbId').value = data.notionDbId;

  renderFriends(data.savedFriends || []);
}

// ---- 友人リスト表示 ----

function renderFriends(friends) {
  const list = document.getElementById('friendsList');
  list.innerHTML = '';

  if (friends.length === 0) {
    list.innerHTML = '<p style="font-size:12px;color:#b0a89e">まだ登録されていません</p>';
    return;
  }

  friends.forEach(name => {
    const tag = document.createElement('div');
    tag.className = 'friend-tag';
    tag.innerHTML = `
      <span>${escapeHtml(name)}</span>
      <button class="friend-remove" data-name="${escapeHtml(name)}" title="削除">×</button>
    `;
    list.appendChild(tag);
  });

  list.querySelectorAll('.friend-remove').forEach(btn => {
    btn.addEventListener('click', async () => {
      const name = btn.dataset.name;
      const { savedFriends = [] } = await chrome.storage.sync.get('savedFriends');
      const updated = savedFriends.filter(f => f !== name);
      await chrome.storage.sync.set({ savedFriends: updated });
      renderFriends(updated);
    });
  });
}

// ---- イベントリスナー ----

function setupEventListeners() {
  document.querySelectorAll('.toggle-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const input = document.getElementById(btn.dataset.target);
      const isPassword = input.type === 'password';
      input.type = isPassword ? 'text' : 'password';
      btn.textContent = isPassword ? '非表示' : '表示';
    });
  });

  document.getElementById('addFriendBtn').addEventListener('click', addFriend);
  document.getElementById('newFriend').addEventListener('keydown', e => {
    if (e.key === 'Enter') addFriend();
  });

  document.getElementById('saveBtn').addEventListener('click', saveSettings);
}

async function addFriend() {
  const input = document.getElementById('newFriend');
  const name = input.value.trim();
  if (!name) return;

  const { savedFriends = [] } = await chrome.storage.sync.get('savedFriends');
  if (!savedFriends.includes(name)) {
    const updated = [...savedFriends, name];
    await chrome.storage.sync.set({ savedFriends: updated });
    renderFriends(updated);
  }

  input.value = '';
  input.focus();
}

async function saveSettings() {
  const anthropicKey = document.getElementById('anthropicKey').value.trim();
  const notionKey = document.getElementById('notionKey').value.trim();
  const notionDbId = cleanNotionDbId(document.getElementById('notionDbId').value.trim());

  await chrome.storage.sync.set({ anthropicKey, notionKey, notionDbId });

  const msg = document.getElementById('savedMsg');
  msg.classList.remove('hidden');
  setTimeout(() => msg.classList.add('hidden'), 3000);
}

function cleanNotionDbId(input) {
  try {
    const url = new URL(input);
    const parts = url.pathname.split('/');
    const last = parts[parts.length - 1];
    const match = last.match(/([a-f0-9]{32}|[a-f0-9-]{36})/);
    if (match) return match[1].replace(/-/g, '');
  } catch {
    // URLでない場合はそのまま
  }
  return input.replace(/-/g, '');
}

function escapeHtml(str) {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
document.addEventListener('DOMContentLoaded', async () => {
  await initPage();
  await loadFriendSuggestions();
  setDefaultDate();
  setupEventListeners();
});

async function initPage() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab) return;

  document.getElementById('pageTitle').textContent = tab.title || tab.url;

  try {
    const u = new URL(tab.url);
    document.getElementById('pageUrl').textContent =
      u.hostname + (u.pathname !== '/' ? u.pathname.slice(0, 30) + (u.pathname.length > 30 ? '…' : '') : '');
  } catch {
    document.getElementById('pageUrl').textContent = tab.url;
  }

  const faviconEl = document.getElementById('favicon');
  if (tab.favIconUrl) {
    const img = document.createElement('img');
    img.src = tab.favIconUrl;
    img.alt = '';
    faviconEl.appendChild(img);
  }

  document.getElementById('saveBtn').dataset.tabId = tab.id;
  document.getElementById('saveBtn').dataset.url = tab.url;
  document.getElementById('saveBtn').dataset.title = tab.title || '';
}

async function loadFriendSuggestions() {
  const { savedFriends = [] } = await chrome.storage.sync.get('savedFriends');

  const selectWrap = document.getElementById('friendSelectWrap');
  const inputWrap = document.getElementById('friendInputWrap');
  const select = document.getElementById('friendSelect');
  const showNew = document.getElementById('showNewFriendInput');
  const backBtn = document.getElementById('backToSelect');

  if (!selectWrap || !inputWrap || !select || !showNew || !backBtn) {
    console.error('必要なDOM要素が見つかりません');
    return;
  }

  if (savedFriends.length > 0) {
    savedFriends.forEach(name => {
      const opt = document.createElement('option');
      opt.value = name;
      opt.textContent = name;
      select.appendChild(opt);
    });
    selectWrap.classList.remove('hidden');
    inputWrap.classList.add('hidden');
  }

  showNew.addEventListener('click', () => {
    selectWrap.classList.add('hidden');
    inputWrap.classList.remove('hidden');
    backBtn.classList.remove('hidden');
    document.getElementById('friendInput').focus();
  });

  backBtn.addEventListener('click', () => {
    selectWrap.classList.remove('hidden');
    inputWrap.classList.add('hidden');
    document.getElementById('friendInput').value = '';
  });
}

function getFriendValue() {
  const selectWrap = document.getElementById('friendSelectWrap');
  if (selectWrap && !selectWrap.classList.contains('hidden')) {
    return document.getElementById('friendSelect').value;
  }
  return document.getElementById('friendInput').value.trim();
}

function setDefaultDate() {
  const today = new Date().toISOString().split('T')[0];
  document.getElementById('date').value = today;
}

function setupEventListeners() {
  document.getElementById('saveBtn').addEventListener('click', handleSave);
  document.getElementById('openOptions').addEventListener('click', () => {
    chrome.runtime.openOptionsPage();
  });
}

async function handleSave() {
  const btn = document.getElementById('saveBtn');
  const friend = getFriendValue() || '不明';
  const date = document.getElementById('date').value;
  const memo = document.getElementById('memo').value.trim();

  if (!date) {
    shakeInput('date');
    return;
  }

  setLoading(true);
  hideResult();

  const tabId = parseInt(btn.dataset.tabId);
  const url = btn.dataset.url;
  const title = btn.dataset.title;

  const response = await chrome.runtime.sendMessage({
    type: 'SAVE_BOOKMARK',
    data: { tabId, url, title, friend, date, memo }
  });

  setLoading(false);

  if (response?.error) {
    showError(response.error);
  } else if (response?.success) {
    showSuccess(response.summary);
  } else {
    showError('不明なエラーが発生しました。');
  }
}

function setLoading(isLoading) {
  const btn = document.getElementById('saveBtn');
  btn.disabled = isLoading;
  document.getElementById('saveBtnLabel').classList.toggle('hidden', isLoading);
  document.getElementById('saveSpinner').classList.toggle('hidden', !isLoading);
}

function showSuccess(summary) {
  document.getElementById('resultSummary').textContent = summary || '';
  document.getElementById('result').classList.remove('hidden');
  document.getElementById('resultSuccess').classList.remove('hidden');
  document.getElementById('resultError').classList.add('hidden');
}

function showError(message) {
  document.getElementById('errorMessage').textContent = message;
  document.getElementById('result').classList.remove('hidden');
  document.getElementById('resultError').classList.remove('hidden');
  document.getElementById('resultSuccess').classList.add('hidden');
}

function hideResult() {
  document.getElementById('result').classList.add('hidden');
}

function shakeInput(id) {
  const el = document.getElementById(id);
  if (!el) return;
  el.style.borderColor = '#b94040';
  el.style.boxShadow = '0 0 0 3px rgba(185,64,64,0.15)';
  setTimeout(() => {
    el.style.borderColor = '';
    el.style.boxShadow = '';
  }, 1500);
}
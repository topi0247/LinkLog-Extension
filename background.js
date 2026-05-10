/**
 * LinkLog — background service worker
 * Claude API で要約 → Notion DB に保存
 */

const NOTION_API_BASE = 'https://api.notion.com/v1';
const CLAUDE_API_BASE = 'https://api.anthropic.com/v1/messages';

// ---- ストレージ ----

async function getSettings() {
  return new Promise(resolve => {
    chrome.storage.sync.get(
      ['anthropicKey', 'notionKey', 'notionDbId', 'savedFriends'],
      resolve
    );
  });
}

async function saveFriend(name, existing) {
  const set = new Set(existing || []);
  set.add(name.trim());
  await chrome.storage.sync.set({ savedFriends: Array.from(set) });
}

// ---- ページ本文取得 ----

async function getPageContent(tabId) {
  try {
    const [result] = await chrome.scripting.executeScript({
      target: { tabId },
      func: () => {
        const clone = document.body.cloneNode(true);
        ['script', 'style', 'nav', 'header', 'footer', 'aside',
          'noscript', 'iframe', 'svg', 'form'].forEach(tag => {
            clone.querySelectorAll(tag).forEach(el => el.remove());
          });
        const text = (clone.innerText || clone.textContent || '')
          .replace(/\s+/g, ' ')
          .trim();
        return text.slice(0, 6000);
      }
    });
    return result?.result || '';
  } catch (_) {
    return '';
  }
}

// ---- Claude API ----

async function getOneLiner(title, content, apiKey) {
  const res = await fetch(CLAUDE_API_BASE, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
      'anthropic-dangerous-direct-browser-access': 'true'
    },
    body: JSON.stringify({
      model: 'claude-sonnet-4-20250514',
      max_tokens: 100,
      messages: [{
        role: 'user',
        content: `以下のWebページの内容を1言（30文字以内）で説明してください。説明口調不要。\n\nタイトル: ${title}\n\n--- 本文 ---\n${content}`
      }]
    })
  });
  if (!res.ok) throw new Error(`Claude API エラー (${res.status})`);
  const data = await res.json();
  return data.content?.[0]?.text?.trim() || '';
}

// ---- Notion 保存 ----

async function saveToNotion({ notionKey, notionDbId }, payload) {
  const { url, title, friend, date, oneLiner, memo } = payload;

  const body = {
    parent: { database_id: notionDbId },
    properties: {
      'タイトル': {
        title: [{ text: { content: title || url } }]
      },
      'URL': { url },
      '送り主': {
        rich_text: [{ text: { content: friend } }]
      },
      '共有日': {
        date: { start: date }
      },
      '概要': {
        rich_text: [{ text: { content: oneLiner || '' } }]
      },
      'メモ': {
        rich_text: [{ text: { content: memo || '' } }]
      },
      '既読': {
        checkbox: false
      }
    }
  };

  const res = await fetch(`${NOTION_API_BASE}/pages`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${notionKey}`,
      'Notion-Version': '2022-06-28'
    },
    body: JSON.stringify(body)
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(`Notion API エラー (${res.status}): ${err.message || JSON.stringify(err)}`);
  }

  return await res.json();
}

// ---- メインハンドラ ----

async function handleSave(data) {
  const settings = await getSettings();

  if (!settings.anthropicKey || !settings.notionKey || !settings.notionDbId) {
    throw new Error(
      '設定が不完全です。拡張機能のオプションページでAPIキーを設定してください。'
    );
  }

  const content = await getPageContent(data.tabId);

  const hasContent = content && content.length > 100;
  const oneLiner = hasContent
    ? await getOneLiner(data.title, content, settings.anthropicKey)
    : '';

  await saveToNotion(settings, { ...data, oneLiner });

  await saveFriend(data.friend, settings.savedFriends);

  return { success: true, summary: oneLiner || '（本文を取得できませんでした）' };
}

// ---- メッセージリスナー ----

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message.type === 'SAVE_BOOKMARK') {
    handleSave(message.data)
      .then(result => sendResponse(result))
      .catch(err => sendResponse({ error: err.message }));
    return true;
  }

  if (message.type === 'GET_SETTINGS') {
    getSettings().then(sendResponse);
    return true;
  }
});
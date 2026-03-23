const rowsEl = document.getElementById('rows');
const statusEl = document.getElementById('status');
const refreshBtn = document.getElementById('refreshBtn');
const loginBtn = document.getElementById('loginBtn');
const pageBtn = document.getElementById('pageBtn');
const rowTemplate = document.getElementById('rowTemplate');

const REFRESH_MS = 5 * 60 * 1000;

refreshBtn.addEventListener('click', refresh);
loginBtn.addEventListener('click', async () => {
  statusEl.textContent = 'Opening ChatGPT login…';
  await window.desktopCard.openLogin();
});
pageBtn.addEventListener('click', () => window.desktopCard.openPage());

async function refresh() {
  refreshBtn.disabled = true;
  statusEl.textContent = 'Refreshing…';
  try {
    const result = await window.desktopCard.refresh();
    render(result);
  } catch (error) {
    render({ ok: false, error: String(error) });
  } finally {
    refreshBtn.disabled = false;
  }
}

function render(result) {
  rowsEl.innerHTML = '';

  if (!result?.ok) {
    statusEl.textContent = result?.loginNeeded
      ? 'Login needed in app session.'
      : (result?.error || 'Could not load usage.');
    return;
  }

  statusEl.textContent = `Updated ${relativeTime(result.sampledAt)}`;

  for (const item of result.items || []) {
    const node = rowTemplate.content.firstElementChild.cloneNode(true);
    node.querySelector('.usage-row__label').textContent = item.label || 'Usage';
    node.querySelector('.usage-row__detail').textContent = item.detail || ' '; 
    node.querySelector('.usage-row__value').textContent = item.usedText || `${item.percent}%`;
    node.querySelector('.bar__fill').style.width = `${Math.max(0, Math.min(100, Number(item.percent) || 0))}%`;
    rowsEl.appendChild(node);
  }
}

function relativeTime(iso) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'just now';
  const diffMin = Math.max(0, Math.round((Date.now() - date.getTime()) / 60000));
  if (diffMin < 1) return 'just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  const hours = Math.round(diffMin / 60);
  return `${hours}h ago`;
}

refresh();
setInterval(refresh, REFRESH_MS);

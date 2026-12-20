const VERSION = '2025-09-03';
const DATA_SOURCES = {
  transactions: '43c62431-4fee-8144-9eb2-000b964efffe',
  categories: '43c62431-4fee-81a1-9e56-000b4747c4bc',
  budgets: '43c62431-4fee-814e-ba0f-000b72df3c18'
};

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/api/health') return json({ ok: true, service: 'daily-budget-api' });
    if (url.pathname === '/api/auth' && request.method === 'POST') {
      if (!env.DASHBOARD_PASSWORD || !env.SESSION_SECRET) return json({ error: 'Dashboard password is not configured on the server.' }, 503);
      let body; try { body = await request.json(); } catch { return json({ error: 'Invalid request.' }, 400); }
      if (typeof body.password !== 'string' || !constantTimeEqual(body.password, env.DASHBOARD_PASSWORD)) return json({ error: 'Incorrect password. Try again.' }, 401);
      const token = await makeSession(env.SESSION_SECRET);
      return json({ ok: true }, 200, { 'Set-Cookie': \`budget_session=\${token}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=604800\` });
    }
    if (url.pathname === '/api/logout' && request.method === 'POST') return json({ ok: true }, 200, { 'Set-Cookie': 'budget_session=; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=0' });
    if (url.pathname === '/api/dashboard' && request.method === 'GET') {
      if (!env.NOTION_TOKEN) return json({ error: 'Missing NOTION_TOKEN secret.' }, 503);
      if (!env.DASHBOARD_PASSWORD || !env.SESSION_SECRET) return json({ error: 'Dashboard authentication is not configured.' }, 503);
      const cookie = request.headers.get('Cookie') || '';
      const session = cookie.split(';').map(x => x.trim()).find(x => x.startsWith('budget_session='))?.slice('budget_session='.length);
      if (!session || !(await verifySession(session, env.SESSION_SECRET))) return json({ error: 'Authentication required.' }, 401);
      const month = url.searchParams.get('month') || new Date().toISOString().slice(0, 7);
      if (!/^\d{4}-\d{2}$/.test(month)) return json({ error: 'Month must use YYYY-MM format.' }, 400);
      try {
        const [transactions, categories, budgets] = await Promise.all([
          queryAll(env.NOTION_TOKEN, DATA_SOURCES.transactions),
          queryAll(env.NOTION_TOKEN, DATA_SOURCES.categories),
          queryAll(env.NOTION_TOKEN, DATA_SOURCES.budgets)
        ]);
        const tx = transactions.map(mapTransaction).filter(t => t.date && t.date.startsWith(month));
        const budgetRows = budgets.map(mapBudget).filter(b => b.month && b.month.startsWith(month));
        return json({ month, transactions: tx, categories: categories.map(mapCategory), budgets: budgetRows, fetchedAt: new Date().toISOString() }, 200, { 'Cache-Control': 'no-store' });
      } catch (error) {
        return json({ error: error.message || 'Unable to read Notion data.' }, 502);
      }
    }
    if (url.pathname.startsWith('/api/')) return json({ error: 'Not found.' }, 404);
    return env.ASSETS.fetch(request);
  }
};

function constantTimeEqual(a, b) { if (a.length !== b.length) return false; let out = 0; for (let i=0;i<a.length;i++) out |= a.charCodeAt(i) ^ b.charCodeAt(i); return out === 0; }
function b64url(bytes) { let s=''; for (const b of bytes) s += String.fromCharCode(b); return btoa(s).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,''); }
async function sign(value, secret) { const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']); return b64url(new Uint8Array(await crypto.subtle.sign('HMAC',key,new TextEncoder().encode(value)))); }
async function makeSession(secret) { const payload=b64url(new TextEncoder().encode(JSON.stringify({exp:Math.floor(Date.now()/1000)+604800}))); return \`\${payload}.\${await sign(payload,secret)}\`; }
async function verifySession(token, secret) { try { const [payload,signature]=token.split('.'); if(!payload||!signature||!constantTimeEqual(signature,await sign(payload,secret)))return false; const decoded=atob(payload.replace(/-/g,'+').replace(/_/g,'/')); const data=JSON.parse(decodeURIComponent(Array.from(decoded,c=>'%'+c.charCodeAt(0).toString(16).padStart(2,'0')).join(''))); return Number(data.exp)>Math.floor(Date.now()/1000); } catch { return false; } }

async function queryAll(token, dataSourceId) {
  let results = [], cursor;
  do {
    const response = await fetch(\`https://api.notion.com/v1/data_sources/\${dataSourceId}/query\`, {
      method: 'POST',
      headers: { Authorization: \`Bearer \${token}\`, 'Notion-Version': VERSION, 'Content-Type': 'application/json' },
      body: JSON.stringify({ page_size: 100, ...(cursor ? { start_cursor: cursor } : {}) })
    });
    const body = await response.json();
    if (!response.ok) throw new Error(body.message || \`Notion API returned \${response.status}.\`);
    results.push(...(body.results || [])); cursor = body.has_more ? body.next_cursor : null;
  } while (cursor);
  return results;
}
function value(p) {
  if (!p) return null;
  switch (p.type) {
    case 'title': case 'rich_text': return (p[p.type] || []).map(x => x.plain_text || x.text?.content || '').join('');
    case 'number': return p.number ?? 0;
    case 'select': return p.select?.name || '';
    case 'date': return p.date?.start || '';
    case 'url': return p.url || '';
    case 'checkbox': return !!p.checkbox;
    default: return null;
  }
}
function mapTransaction(page) {
  const p = page.properties || {};
  return { id: page.id, url: page.url, name: value(p.Transaction), date: value(p.Date), amount: Number(value(p.Amount) || 0), direction: value(p.Direction), category: value(p.Category) || 'Other', paymentMethod: value(p['Payment Method']), merchant: value(p.Merchant), referenceId: value(p['Reference ID']), status: value(p['Review Status']) || 'Needs review', notes: value(p.Notes) || '' };
}
function mapCategory(page) { const p=page.properties||{}; return { name:value(p.Category), type:value(p.Type), active:!!value(p.Active), defaultBudget:Number(value(p['Default Monthly Budget'])||0) }; }
function mapBudget(page) { const p=page.properties||{}; return { name:value(p['Budget Entry']), month:value(p.Month), category:value(p.Category), amount:Number(value(p['Budget Amount'])||0), notes:value(p.Notes)||'' }; }
function json(data, status=200, extra={}) { return new Response(JSON.stringify(data), { status, headers: { 'Content-Type':'application/json; charset=utf-8', 'Access-Control-Allow-Origin':'*', 'X-Content-Type-Options':'nosniff', ...extra } }); }

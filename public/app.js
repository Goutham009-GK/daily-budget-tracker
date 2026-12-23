const $ = (id) => document.getElementById(id);
const money = (value) => new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:0}).format(Number(value)||0);
const today = new Date();
const monthInput = $('monthPicker');
monthInput.value = `${today.getFullYear()}-${String(today.getMonth()+1).padStart(2,'0')}`;
$('todayLabel').textContent = today.toLocaleDateString('en-IN',{weekday:'long',day:'numeric',month:'long',year:'numeric'}).toUpperCase();
let dashboard = null;
const API_BASE = (window.BUDGET_CONFIG?.API_BASE || '').replace(/\/$/,'');

function propValue(p){ if(!p) return null; switch(p.type){case 'title':case 'rich_text':return (p[p.type]||[]).map(x=>x.plain_text||x.text?.content||'').join('');case 'number':return p.number??0;case 'select':return p.select?.name||'';case 'date':return p.date?.start||'';case 'url':return p.url||'';case 'checkbox':return !!p.checkbox;default:return null;} }
function setConnection(ok){$('connection').classList.toggle('connected',ok);$('connection').innerHTML=`<i></i> ${ok?'Connected to Notion':'Not connected'}`;}
function showLogin(message=''){$('loginPanel').classList.remove('hidden');$('loginError').textContent=message;$('notice').classList.add('hidden');}
function budgetStatus(used, limit) {
  const left = Math.round((limit - used) * 100) / 100;
  if (left < 0) return money(-left) + ' over budget';
  if (left === 0) return 'Limit reached';
  return (used >= limit * 0.8 ? 'Near limit · ' : '') + money(left) + ' left';
}
function render(data){dashboard=data;const approved=data.transactions.filter(t=>t.status==='Approved');const expenses=approved.filter(t=>t.direction==='Expense').reduce((s,t)=>s+t.amount,0);const refunds=approved.filter(t=>t.direction==='Refund').reduce((s,t)=>s+t.amount,0);const spent=Math.max(0,expenses-refunds);const income=approved.filter(t=>t.direction==='Income').reduce((s,t)=>s+t.amount,0);const budget=data.budgets.reduce((s,b)=>s+b.amount,0);const remaining=budget-spent;
 $('spent').textContent=money(spent);$('income').textContent=money(income);$('remaining').textContent=data.budgets.length?money(remaining):'—';$('budgetCaption').textContent=data.budgets.length?`${money(budget)} monthly budget · ${budgetStatus(spent,budget)}`:'Add monthly budgets in Notion';$('spentCaption').textContent=`${money(expenses)} expenses · ${money(refunds)} refunds`;$('reviewCount').textContent=String(data.transactions.filter(t=>t.status==='Needs review').length);$('overallProgress').style.width=budget?`${Math.min(100,spent/budget*100)}%`:'0%';$('overallProgress').style.background=spent>budget?'#ed827a':'#54c59f';
 const spentBy = new Map();
 for (const t of approved) {
   if (t.direction !== 'Expense' && t.direction !== 'Refund') continue;
   const category = t.category || 'Other';
   const delta = t.direction === 'Refund' ? -t.amount : t.amount;
   spentBy.set(category, (spentBy.get(category) || 0) + delta);
 }
 const cats=Array.from(spentBy).filter(([,value])=>value>0).sort((a,b)=>b[1]-a[1]);$('categoryCount').textContent=`${cats.length} categories`;$('categoryBars').innerHTML=cats.length?cats.map(([name,val])=>`<div><div class="bar-top"><span>${esc(name)}</span><span>${money(val)}</span></div><div class="bar-track"><div class="bar-fill" style="width:${Math.max(2,val/Math.max(...cats.map(x=>x[1]))*100)}%"></div></div></div>`).join(''):'<div class="empty-state">No approved expenses for this month yet.</div>';
 $('budgetCount').textContent=`${data.budgets.length} limits`;$('budgetRows').innerHTML=data.budgets.length?data.budgets.sort((a,b)=>a.category.localeCompare(b.category)).map(b=>{const used=Math.max(0, spentBy.get(b.category) || 0);const pct=b.amount>0?used/b.amount*100:(used>0?101:0);return `<div><div class="budget-row-top"><b>${esc(b.category)}</b><span>${money(used)} / ${money(b.amount)}</span></div><div class="budget-row-track"><div class="budget-row-fill ${pct>100?'over':''}" style="width:${Math.min(100,pct)}%"></div></div><small>${budgetStatus(used,b.amount)}</small></div>`}).join(''):'<div class="empty-state">Add monthly budgets in Notion to see category limits and remaining amounts.</div>';
 renderTransactions();$('notice').classList.add('hidden');$('lastUpdated').textContent=`Synced ${new Date().toLocaleTimeString('en-IN',{hour:'2-digit',minute:'2-digit'})}`;setConnection(true);
}
function esc(v){return String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function renderTransactions(){if(!dashboard)return;const filter=$('typeFilter').value;let rows=[...dashboard.transactions].sort((a,b)=>(b.date||'').localeCompare(a.date||''));if(filter==='Needs review')rows=rows.filter(t=>t.status==='Needs review');else if(filter!=='all')rows=rows.filter(t=>t.direction===filter);const body=$('transactionRows');body.innerHTML=rows.length?rows.slice(0,100).map(t=>{const cls=t.direction==='Income'?'amount-income':t.direction==='Expense'?'amount-expense':'';const sign=t.direction==='Income'?'+':t.direction==='Expense'||t.direction==='Refund'?'−':'';const statusClass=t.status==='Approved'?'approved':t.status==='Needs review'?'review':t.status.toLowerCase().replace(' ','-');return `<tr><td title="${esc(t.name)}">${esc(t.name||t.merchant||'Transaction')}</td><td>${t.date?new Date(t.date+'T00:00:00').toLocaleDateString('en-IN',{day:'2-digit',month:'short'}):'—'}</td><td>${esc(t.category||'—')}</td><td>${esc(t.paymentMethod||'—')}</td><td><span class="pill ${statusClass}">${esc(t.status)}</span></td><td class="amount-col ${cls}">${sign}${money(t.amount)}</td><td><button class="row-action" type="button" data-action="view" data-id="${esc(t.id)}">View</button></td></tr>`}).join(''):'<tr><td colspan="7" class="empty-cell">No matching transactions for this month.</td></tr>';$('transactionMeta').textContent=`${rows.length} transaction${rows.length===1?'':'s'} · ${dashboard.transactions.length} total this month`;}
async function load(){const month=monthInput.value;if(!month)return;if(!API_BASE&&!location.hostname.includes('workers.dev')&&!location.hostname.includes('pages.dev')&&location.protocol==='file:'){showConnect();return;} $('refreshBtn').disabled=true;$('refreshBtn').textContent='…';try{const res=await fetch(`${API_BASE}/api/dashboard?month=${encodeURIComponent(month)}`,{headers:{'Accept':'application/json'},cache:'no-store'});const data=await res.json();if(res.status===401){showLogin('Please enter your dashboard password.');return;}if(!res.ok)throw new Error(data.error||`Request failed (${res.status})`);$('loginPanel').classList.add('hidden');render(data);}catch(err){setConnection(false);$('notice').classList.remove('hidden');$('notice').innerHTML=`<span class="notice-icon">!</span><div><b>Could not load Notion data</b><p>${esc(err.message)}. Check the Worker deployment, Notion integration access, and secret configuration.</p></div>`;}finally{$('refreshBtn').disabled=false;$('refreshBtn').textContent='↻';}}
function showConnect(){setConnection(false);$('notice').classList.remove('hidden');}
$('refreshBtn').addEventListener('click',load);monthInput.addEventListener('change',load);
$('loginForm').addEventListener('submit',async e=>{e.preventDefault();const password=$('passwordInput').value;$('loginError').textContent='Checking…';try{const r=await fetch(`${API_BASE}/api/auth`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({password}),credentials:'same-origin'});const d=await r.json();if(!r.ok)throw new Error(d.error||'Unable to sign in');$('passwordInput').value='';await load();}catch(err){$('loginError').textContent=err.message;}});$('typeFilter').addEventListener('change',renderTransactions);if('serviceWorker'in navigator && location.protocol.startsWith('http'))window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js').catch(()=>{}));
if(location.protocol==='file:'){showConnect();}else{load();}

const themeToggle=$('themeToggle');
function applyTheme(theme){document.body.classList.toggle('dark',theme==='dark');if(themeToggle){themeToggle.textContent=theme==='dark'?'☀':'☾';themeToggle.setAttribute('aria-label',theme==='dark'?'Switch to light mode':'Switch to dark mode');}const meta=document.querySelector('meta[name="theme-color"]');if(meta)meta.content=theme==='dark'?'#0d1422':'#101b2d';}
const initialTheme=localStorage.getItem('budget-theme')||'light';applyTheme(initialTheme);
themeToggle?.addEventListener('click',()=>{const next=document.body.classList.contains('dark')?'light':'dark';localStorage.setItem('budget-theme',next);applyTheme(next);});


// Phase 1 — transaction details and review actions.
const transactionModal = $('transactionModal');
const transactionModalContent = $('transactionModalContent');
const transactionCategories = ['Food','Transport','Shopping','Bills','Rent','Salary','Family','Health','Entertainment','Other'];
const transactionDirections = ['Income','Expense','Transfer','Refund'];
const transactionPaymentMethods = ['UPI','Bank Account','Credit Card','Cash','Wallet','Other'];
let activeTransaction = null;

function closeTransactionModal(){transactionModal?.classList.add('hidden');activeTransaction=null;}
function transactionField(label,value){return `<div class="detail-field"><span>${esc(label)}</span><b>${esc(value||'—')}</b></div>`;}
function openTransactionDetails(id){
  const tx=dashboard?.transactions.find(item=>item.id===id);if(!tx)return;
  activeTransaction=tx;
  transactionModalContent.innerHTML=`
    <div class="transaction-detail-grid">
      ${transactionField('Amount',money(tx.amount))}
      ${transactionField('Status',tx.status)}
      ${transactionField('Date',tx.date)}
      ${transactionField('Type',tx.direction)}
      ${transactionField('Category',tx.category)}
      ${transactionField('Payment method',tx.paymentMethod)}
      ${transactionField('Merchant',tx.merchant)}
      ${transactionField('Reference ID',tx.referenceId)}
    </div>
    <div class="detail-notes"><span>Notes</span><p>${esc(tx.notes||'No notes added.')}</p></div>
    ${tx.url?`<a class="source-link" href="${esc(tx.url)}" target="_blank" rel="noreferrer">Open in Notion ↗</a>`:''}
    <div class="modal-actions">
      ${tx.status==='Needs review'?'<button type="button" class="primary-action" data-modal-action="approve">Approve</button><button type="button" class="secondary-action" data-modal-action="ignore">Ignore</button>':''}
      <button type="button" class="secondary-action" data-modal-action="edit">Edit details</button>
      <button type="button" class="danger-action" data-modal-action="delete">Delete</button>
    </div>`;
  transactionModal.classList.remove('hidden');
}
function openTransactionEditor(tx){
  const options=(items,current)=>items.map(v=>`<option value="${esc(v)}" ${v===current?'selected':''}>${esc(v)}</option>`).join('');
  transactionModalContent.innerHTML=`
    <form id="editTransactionForm" class="transaction-edit-form">
      <label>Transaction name<input name="name" maxlength="200" required value="${esc(tx.name)}"></label>
      <div class="edit-form-grid">
        <label>Amount (₹)<input name="amount" type="number" min="0.01" step="0.01" required value="${esc(tx.amount)}"></label>
        <label>Date<input name="date" type="date" required value="${esc(tx.date)}"></label>
        <label>Type<select name="direction">${options(transactionDirections,tx.direction)}</select></label>
        <label>Category<select name="category">${options(transactionCategories,tx.category)}</select></label>
        <label>Payment method<select name="paymentMethod">${options(transactionPaymentMethods,tx.paymentMethod)}</select></label>
        <label>Merchant<input name="merchant" maxlength="200" value="${esc(tx.merchant)}"></label>
      </div>
      <label>Notes<textarea name="notes" maxlength="2000" rows="3">${esc(tx.notes)}</textarea></label>
      <p id="transactionEditError" class="modal-error" aria-live="polite"></p>
      <div class="modal-actions"><button class="primary-action" type="submit">Save changes</button><button class="secondary-action" type="button" data-modal-action="back">Cancel</button></div>
    </form>`;
  const form=$('editTransactionForm');
  form.addEventListener('submit',async event=>{
    event.preventDefault();
    const data=Object.fromEntries(new FormData(form).entries());
    data.amount=Number(data.amount);
    const error=$('transactionEditError');
    try{
      await transactionApi(`/api/transactions/${encodeURIComponent(tx.id)}`,{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
      closeTransactionModal();await load();
    }catch(err){error.textContent=err.message;}
  });
}
async function transactionApi(path,options={}){
  const response=await fetch(`${API_BASE}${path}`,{...options,credentials:'same-origin',headers:{'Accept':'application/json',...(options.headers||{})}});
  const data=await response.json().catch(()=>({}));
  if(response.status===401){closeTransactionModal();showLogin('Your session expired. Please sign in again.');throw new Error('Please sign in again.');}
  if(!response.ok)throw new Error(data.error||`Request failed (${response.status}).`);
  return data;
}
$('transactionRows').addEventListener('click',event=>{
  const button=event.target.closest('[data-action="view"]');if(button)openTransactionDetails(button.dataset.id);
});
$('transactionModal').addEventListener('click',async event=>{
  if(event.target===transactionModal||event.target.closest('[data-modal-close]')){closeTransactionModal();return;}
  const button=event.target.closest('[data-modal-action]');if(!button||!activeTransaction)return;
  const action=button.dataset.modalAction,tx=activeTransaction;
  if(action==='edit'){openTransactionEditor(tx);return;}
  if(action==='back'){openTransactionDetails(tx.id);return;}
  if(action==='delete'&&!window.confirm(`Delete "${tx.name||'this transaction'}"? It will be moved to Notion trash and removed from the dashboard.`))return;
  const route=action==='approve'?'/approve':action==='ignore'?'/ignore':'';
  try{
    button.disabled=true;
    if(action==='delete')await transactionApi(`/api/transactions/${encodeURIComponent(tx.id)}`,{method:'DELETE'});
    else await transactionApi(`/api/transactions/${encodeURIComponent(tx.id)}${route}`,{method:'POST'});
    closeTransactionModal();await load();
  }catch(err){button.disabled=false;const error=$('transactionEditError');if(error)error.textContent=err.message;else transactionModalContent.insertAdjacentHTML('beforeend',`<p class="modal-error">${esc(err.message)}</p>`);}
});
$('transactionModalClose')?.addEventListener('click',closeTransactionModal);

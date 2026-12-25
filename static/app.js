const $ = (s, root = document) => root.querySelector(s);
const $$ = (s, root = document) => [...root.querySelectorAll(s)];
const escape = (s = '') => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const state = { reports: [], initiatives: [], view: 'reports', kind: 'all', editing: null, photo: undefined, saving: false };
const labels = { dog:'Dog', cat:'Cat', other_pet:'Other pet', person:'Person', other:'Other cause', pets:'Pets', people:'People', general:'General support', missing:'Missing', spotted:'Spotted', reunited:'Reunited' };
const kinds = { pets: ['dog','cat','other_pet'], people:['person'], general:['other'] };
const paw = '<svg class="photo-placeholder" viewBox="0 0 80 80" aria-hidden="true"><ellipse cx="23" cy="25" rx="7" ry="10" transform="rotate(-25 23 25)"/><ellipse cx="41" cy="18" rx="7" ry="10"/><ellipse cx="58" cy="28" rx="7" ry="10" transform="rotate(25 58 28)"/><path d="M21 55c0-8 6-11 10-18 5-8 13-8 18 0 5 8 11 12 11 19 0 16-16 6-20 6S21 70 21 55Z"/></svg>';
const person = '<svg class="photo-placeholder" viewBox="0 0 80 80" aria-hidden="true"><circle cx="40" cy="25" r="13"/><path d="M15 69v-9a25 25 0 0 1 50 0v9"/></svg>';
const heart = '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M16 27S3 19 3 10a7 7 0 0 1 13-3 7 7 0 0 1 13 3c0 9-13 17-13 17Z"/></svg>';
const pin = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/></svg>';
const dateText = value => new Intl.DateTimeFormat('en-US',{day:'numeric',month:'short',year:'numeric'}).format(new Date(`${value}T12:00:00`));
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; };
const normalize = value => value.toLocaleLowerCase('en').normalize('NFD').replace(/[\u0300-\u036f]/g,'');

async function api(path, method = 'GET', data) {
  const res = await fetch(`/api/${path}`, {method, headers: data === undefined ? {} : {'Content-Type':'application/json'}, body: data === undefined ? undefined : JSON.stringify(data)});
  const value = await res.json();
  if (!res.ok) throw new Error(value.error || 'The operation could not be completed.');
  return value;
}
let toastTimer;
function toast(message) {
  $('#toast').textContent = message;
  $('#toast').hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('#toast').hidden = true, 4500);
}
async function load() {
  $('#load-error').hidden = true;
  try {
    [state.initiatives, state.reports] = await Promise.all([api('initiatives'),api('reports')]);
    render();
    return true;
  } catch (error) {
    $('#load-error').hidden = false;
    $('#load-error p').textContent = error.message;
    $('#result-count').textContent = 'Offline';
    $('#report-grid').innerHTML = '';
    return false;
  }
}
function render() {
  const previous = $('#initiative-filter').value;
  $('#initiative-filter').innerHTML = '<option value="">All initiatives</option>' + state.initiatives.map(i => `<option value="${escape(i.id)}">${escape(i.name)}</option>`).join('');
  $('#initiative-filter').value = state.initiatives.some(i => i.id === previous) ? previous : '';
  $('#initiative-nav').innerHTML = state.initiatives.map(i => `<button class="initiative-link" data-initiative="${escape(i.id)}"><span>${escape(i.name)}</span></button>`).join('');
  $('#nav-count').textContent = state.reports.filter(r => r.status !== 'reunited').length;
  renderReports();
  renderInitiatives();
}
function group(r) {return ['dog','cat','other_pet'].includes(r.kind) ? 'pets' : r.kind === 'person' ? 'people' : 'other';}
function renderReports() {
  const query = normalize($('#search').value.trim());
  const initiative = $('#initiative-filter').value;
  const status = $('#status-filter').value;
  const base = state.reports.filter(r => (state.view !== 'reunited' || r.status === 'reunited') && (!initiative || r.initiative_id === initiative) && (!status || r.status === status) && (!query || normalize(`${r.name} ${r.location} ${r.description}`).includes(query)));
  const counts = {all:base.length,pets:0,people:0,other:0};
  base.forEach(r => counts[group(r)]++);
  for (const key of Object.keys(counts)) $(`#count-${key}`).textContent = counts[key];
  const reports = base.filter(r => state.kind === 'all' || group(r) === state.kind);
  $('#result-count').textContent = `${reports.length} ${reports.length === 1 ? 'report' : 'reports'}`;
  $$('.count-filter').forEach(b => {b.classList.toggle('selected',b.dataset.kind === state.kind);b.setAttribute('aria-pressed',b.dataset.kind === state.kind);});
  $('#report-grid').innerHTML = reports.length ? reports.map(r => `<article class="report-card"><button class="card-open" data-open="${escape(r.id)}" aria-label="View report for ${escape(r.name)}"><div class="photo-slot">${r.has_photo ? `<img src="/api/reports/${encodeURIComponent(r.id)}/photo?v=${encodeURIComponent(r.updated_at)}" alt="Report photo of ${escape(r.name)}" loading="lazy">` : `${r.kind === 'person' ? person : ['dog','cat','other_pet'].includes(r.kind) ? paw : heart}<span class="photo-label">No photo attached</span>`}<span class="status ${r.status}">${labels[r.status]}</span></div><div class="card-body"><div class="card-name"><h3>${escape(r.name)}</h3><span class="card-kind">${labels[r.kind]}</span></div><div class="card-location">${pin}<span>${escape(r.location)}</span></div><p class="card-desc">${escape(r.description)}</p></div></button><div class="card-bottom"><span>Last seen: ${dateText(r.last_seen)}</span><button data-open="${escape(r.id)}">View report ↗</button></div></article>`).join('') : `<div class="empty">${heart}<h3>${state.reports.length ? 'No reports match these filters' : 'Helping starts with sharing'}</h3><p>${state.reports.length ? 'Try another location, name, or status to keep searching.' : 'Create your community’s first report. A photo and a few details can help someone find their way home.'}</p><button class="${state.reports.length ? 'secondary' : 'primary'}" id="empty-action">${state.reports.length ? 'Clear filters' : '＋ Create the first report'}</button></div>`;
  $('#empty-action')?.addEventListener('click',() => state.reports.length ? clearFilters() : editReport());
}
function renderInitiatives() {
  $('#initiative-grid').innerHTML = state.initiatives.length ? state.initiatives.map(i => {
    const reports = state.reports.filter(r => r.initiative_id === i.id);
    return `<article class="initiative-card"><div class="initiative-type">${labels[i.category]}</div><h3>${escape(i.name)}</h3><p class="muted">${escape(i.description || 'A space connecting those who need help with their community.')}</p><div class="initiative-meta"><span>${reports.length} reports · ${reports.filter(r=>r.status==='reunited').length} reunions</span><button class="text-button" data-initiative="${escape(i.id)}">View reports ↗</button></div><div class="initiative-actions"><button data-create-in="${escape(i.id)}">＋ Create report</button><button data-edit-initiative="${escape(i.id)}">Edit initiative</button><button class="delete-link" data-delete-initiative="${escape(i.id)}">Delete</button></div></article>`;
  }).join('') : '<div class="empty"><h3>A new cause starts with you</h3><p>Create an initiative to organize support in your community.</p></div>';
}
function clearFilters() {
  state.kind = 'all';$('#search').value = '';$('#initiative-filter').value = '';$('#status-filter').value = '';renderReports();
}
function setView(view) {
  state.view = view;
  const titles = {reports:'Missing reports',initiatives:'Initiatives',reunited:'Reunions'};
  $('#page-title').textContent = titles[view];$('#crumb').textContent = titles[view];
  document.title = `Aid Network · ${titles[view]}`;
  $('#page-description').textContent = {reports:'Help bring them home. Share what you know.',initiatives:'One platform. Many ways to help your community.',reunited:'Every reunion is a story worth sharing.'}[view];
  $('#primary-action').textContent = view === 'initiatives' ? '＋ Create initiative' : '＋ Create report';
  $('#reports-view').hidden = view === 'initiatives';$('#initiatives-view').hidden = view !== 'initiatives';
  $('#results-title').textContent = view === 'reunited' ? 'Reunion stories' : 'Community reports';
  $('#status-filter').hidden = view === 'reunited';
  $$('.nav-button').forEach(b=>b.classList.toggle('active',b.dataset.view===view));
  $('.sidebar').classList.remove('open');$('#menu').setAttribute('aria-expanded','false');
  clearFilters();
}
function initiativeReports(id) {setView('reports');$('#initiative-filter').value=id;renderReports();}
function field(name,title,value='',options={}) {
  return `<label class="field ${options.full ? 'full' : ''}"><span>${title}</span><input name="${name}" value="${escape(value)}" ${options.required === false ? '' : 'required'} maxlength="${options.max || 200}" type="${options.type || 'text'}" ${options.type === 'date' ? `max="${today()}"` : ''} ${options.placeholder ? `placeholder="${escape(options.placeholder)}"` : ''}></label>`;
}
function select(name,title,values,value) {return `<label class="field"><span>${title}</span><select name="${name}" required>${values.map(([id,label])=>`<option value="${escape(id)}" ${id===value?'selected':''}>${escape(label)}</option>`).join('')}</select></label>`;}
function openEditor(type, existing) {
  state.editing = {type, id:existing?.id};state.photo=undefined;state.saving=false;
  $('#editor-form').reset();$('#form-error').hidden=true;$('#save-button').disabled=false;
  $('#editor-title').textContent = `${existing ? 'Edit' : 'Create'} ${type==='reports'?'report':'initiative'}`;
  $('#save-button').textContent = `Save ${type==='reports'?'report':'initiative'}`;
  $('#editor-subtitle').textContent = type==='reports' ? 'Clear details help connect the clues.' : 'Give your community space a name and a purpose.';
}
function editReport(id, initiativeId) {
  if (!state.initiatives.length) {toast('Create an initiative first to organize your reports.');editInitiative();return;}
  const r = state.reports.find(r=>r.id===id);
  openEditor('reports',r);
  const selected = r?.initiative_id || initiativeId || $('#initiative-filter').value || state.initiatives.find(i=>i.category==='pets')?.id || state.initiatives[0].id;
  $('#form-fields').innerHTML = `<div class="form-grid">${select('initiative_id','Initiative',state.initiatives.map(i=>[i.id,i.name]),selected)}${select('kind','Report type',[],r?.kind)}${field('name','Name',r?.name,{max:100,placeholder:'Name or short description'})}${select('status','Status',['missing','spotted','reunited'].map(s=>[s,labels[s]]),r?.status||'missing')}${field('location','Last known location',r?.location,{placeholder:'District, city, region'})}${field('last_seen','Date last seen',r?.last_seen||today(),{type:'date'})}<label class="field full"><span>Description and distinguishing features</span><textarea name="description" required maxlength="3000" placeholder="Appearance, clothing or collar, and anything that helps others recognize them…">${escape(r?.description||'')}</textarea></label>${field('contact','Contact for information',r?.contact,{full:true,placeholder:'Phone number or email address',max:200})}<div class="field full"><span>Report photo <span class="muted">(optional)</span></span><div class="upload-field">${heart}<div><input id="photo-upload" type="file" accept="image/jpeg,image/png,image/webp" aria-label="Upload photo" aria-describedby="photo-help"><small id="photo-help">JPG, PNG or WebP · Up to 4 MB</small></div></div><img id="photo-preview" class="photo-preview" alt="Photo preview" ${r?.has_photo ? `src="/api/reports/${encodeURIComponent(r.id)}/photo"` : 'hidden'}><button type="button" id="remove-photo" class="text-button" ${r?.has_photo?'':'hidden'}>Remove photo</button></div></div><label class="checkbox-label" id="consent-row" hidden><input type="checkbox" name="consent"><span>I have authorization from the family or responsible person to share this person’s information and photo.</span></label>`;
  const updateKinds = () => {
    const category = state.initiatives.find(i=>i.id===$('[name=initiative_id]').value).category;
    const old = $('[name=kind]').value || r?.kind;
    $('[name=kind]').innerHTML = kinds[category].map(k=>`<option value="${k}" ${k===old?'selected':''}>${labels[k]}</option>`).join('');
    $('#consent-row').hidden=category!=='people';$('[name=consent]').required=category==='people';
  };
  updateKinds();$('[name=initiative_id]').addEventListener('change',updateKinds);
  $('#photo-upload').addEventListener('change', readPhoto);
  $('#remove-photo').addEventListener('click',()=>{state.photo=null;$('#photo-preview').hidden=true;$('#remove-photo').hidden=true;$('#photo-upload').value='';});
  $('#editor').showModal();
}
async function readPhoto() {
  const file = $('#photo-upload').files[0];
  if (!file) return;
  $('#form-error').hidden=true;
  if (file.size>4*1024*1024 || !['image/jpeg','image/png','image/webp'].includes(file.type)) {
    $('#form-error').textContent='Choose a JPG, PNG, or WebP photo up to 4 MB.';$('#form-error').hidden=false;$('#photo-upload').value='';return;
  }
  $('#save-button').disabled=true;
  const reader = new FileReader();
  reader.onload=()=>{state.photo=reader.result;$('#photo-preview').src=reader.result;$('#photo-preview').hidden=false;$('#remove-photo').hidden=false;$('#save-button').disabled=false;};
  reader.onerror=()=>{$('#form-error').textContent='Could not read the photo. Please try again.';$('#form-error').hidden=false;$('#save-button').disabled=false;};
  reader.readAsDataURL(file);
}
function editInitiative(id) {
  const i=state.initiatives.find(i=>i.id===id);openEditor('initiatives',i);
  $('#form-fields').innerHTML=`<div class="form-grid">${field('name','Initiative name',i?.name,{full:true,max:80,placeholder:'For example, Neighborhood Paws'})}${select('category','Type of support',Object.keys(kinds).map(k=>[k,labels[k]]),i?.category||'pets')}<label class="field full"><span>Purpose <span class="muted">(optional)</span></span><textarea name="description" maxlength="500" placeholder="Who does it help, and what do you want to achieve?">${escape(i?.description||'')}</textarea></label></div><p class="muted small">The support type determines which reports you can create. Initiatives with existing reports keep their type.</p>`;
  $('#editor').showModal();
}
$('#editor-form').addEventListener('submit',async e=>{
  e.preventDefault();if(state.saving)return;state.saving=true;$('#save-button').disabled=true;$('#form-error').hidden=true;
  const data=Object.fromEntries(new FormData(e.target));
  if(state.editing.type==='reports'){data.consent=$('[name=consent]').checked;if(state.photo!==undefined)data.photo=state.photo;}
  try {
    const {type,id}=state.editing;
    await api(`${type}${id?`/${id}`:''}`,id?'PUT':'POST',data);
    $('#editor').close();toast('Changes saved.');await load();
  }catch(error){$('#form-error').textContent=error.message;$('#form-error').hidden=false;}
  finally{state.saving=false;$('#save-button').disabled=false;}
});
function openReport(id) {
  const r=state.reports.find(r=>r.id===id);if(!r)return;
  const initiative=state.initiatives.find(i=>i.id===r.initiative_id);
  $('#detail-content').innerHTML=`<div class="dialog-heading"><div><span class="status ${r.status}">${labels[r.status]}</span></div><button type="button" class="icon-button" data-close aria-label="Close">×</button></div>${r.has_photo?`<img class="detail-photo" src="/api/reports/${encodeURIComponent(r.id)}/photo?v=${encodeURIComponent(r.updated_at)}" alt="Photo of ${escape(r.name)}">`:''}<div class="detail-title-row"><h2 id="detail-title">${escape(r.name)}</h2><span class="muted">${labels[r.kind]}</span></div><dl class="detail-facts"><div><dt>Last known location</dt><dd>${escape(r.location)}</dd></div><div><dt>Last seen</dt><dd>${dateText(r.last_seen)}</dd></div><div><dt>Initiative</dt><dd>${escape(initiative?.name)}</dd></div><div><dt>Published</dt><dd>${dateText(r.created_at.slice(0,10))}</dd></div></dl><h3>What we know</h3><p class="detail-description">${escape(r.description)}</p><div class="contact-panel"><strong>Have information? Get in touch with the report’s contact.</strong><p>${escape(r.contact)}</p><button class="text-button" id="copy-contact">Copy contact</button></div><div class="detail-actions"><button class="secondary" id="edit-current">Edit report</button>${r.status!=='reunited'?'<button class="secondary" id="reunite-current">Record a reunion</button>':''}<button class="text-button delete-link" id="delete-current">Delete</button></div>`;
  $('#details').showModal();
  $('#edit-current').onclick=()=>{$('#details').close();editReport(id);};
  $('#copy-contact').onclick=async()=>{try{await navigator.clipboard.writeText(r.contact);toast('Contact copied.');}catch{toast('You can select and copy the contact details.');}};
  $('#reunite-current')?.addEventListener('click',()=>{$('#details').close();editReport(id);$('[name=status]').value='reunited';});
  $('#delete-current').onclick=()=>{$('#details').close();confirmDelete('reports',id);};
}
function confirmDelete(type,id) {
  const initiative=type==='initiatives';
  $('#confirm-title').textContent=`Delete ${initiative?'this initiative':'this report'}?`;
  $('#confirm-message').textContent=initiative?'Only initiatives without reports can be deleted. This cannot be undone.':'The report and its photo will be permanently deleted. This cannot be undone.';
  $('#delete-error').hidden=true;$('#confirmation').showModal();
  $('#confirm-form').onsubmit=async e=>{e.preventDefault();const button=$('[type=submit]',e.target);button.disabled=true;try{await api(`${type}/${id}`,'DELETE',{});$('#confirmation').close();toast(initiative?'Initiative deleted.':'Report deleted.');await load();}catch(error){$('#delete-error').textContent=error.message;$('#delete-error').hidden=false;}finally{button.disabled=false;}};
}
document.addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b)return;
  if(b.hasAttribute('data-close'))b.closest('dialog').close();
  else if(b.dataset.view)setView(b.dataset.view);
  else if(b.dataset.kind){state.kind=b.dataset.kind;renderReports();}
  else if(b.dataset.open)openReport(b.dataset.open);
  else if(b.dataset.initiative)initiativeReports(b.dataset.initiative);
  else if(b.dataset.createIn)editReport(null,b.dataset.createIn);
  else if(b.dataset.editInitiative)editInitiative(b.dataset.editInitiative);
  else if(b.dataset.deleteInitiative)confirmDelete('initiatives',b.dataset.deleteInitiative);
});
$('#primary-action').onclick=()=>state.view==='initiatives'?editInitiative():editReport();
$('#side-new').onclick=()=>editInitiative();
$('#search').addEventListener('input',renderReports);
$('#initiative-filter').addEventListener('change',renderReports);
$('#status-filter').addEventListener('change',renderReports);
$('#retry').onclick=load;
$('#menu').onclick=()=>{$('.sidebar').classList.toggle('open');$('#menu').setAttribute('aria-expanded',$('.sidebar').classList.contains('open'));};
$('#about-button').onclick=()=>{
  $('#detail-content').innerHTML=`<div class="dialog-heading"><h2 id="detail-title">A network that starts with you</h2><button class="icon-button" data-close aria-label="Close">×</button></div><p>Aid Network is a foundation for community support systems. Each initiative brings together its own reports and contacts.</p><ul class="about-list"><li>Reports for pets, people, and other causes.</li><li>Photos, filters, and reunion tracking.</li><li>Data stored in SQLite on this device.</li></ul><p class="muted">This version supports text search. AI-assisted image search is planned for a future version.</p><p class="muted small">Only share information you are authorized to publish. This local installation does not have user accounts.</p>`;
  $('#details').showModal();
};
load();

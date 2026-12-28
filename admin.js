'use strict';
let adminState={sites:[],employees:[],hours:[]};
let adminTab='register', registerSection='employees';
let selectedSite=null, selectedEmployee=null;
const adminRoot=()=>document.getElementById('admin-content');
const safe=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const days=['Segunda-feira','Terça-feira','Quarta-feira','Quinta-feira','Sexta-feira','Sábado','Domingo'];
async function loadAdmin() {
  try {
    const data=await api('/api/admin/data');
    if(user?.role!=='admin') return;
    adminState=data; renderAdmin();
  } catch(e) { message(e.message); }
}
async function adminSave(route,body) {
  try { await api('/api/admin/'+route,body); await loadAdmin(); message('Dados salvos.'); return true; }
  catch(e) { message(e.message); return false; }
}
function options(items,selected,empty) {
  return (empty ? '<option value="">'+safe(empty)+'</option>' : '')+
    items.map(i=>'<option value="'+i.id+'" '+(Number(selected)===i.id?'selected':'')+'>'+safe(i.name)+'</option>').join('');
}
function renderAdmin() {
  document.querySelectorAll('.admin-tab').forEach(b=>b.classList.toggle('selected',b.dataset.tab===adminTab));
  document.getElementById('register-nav').hidden=adminTab!=='register';
  document.querySelectorAll('.register-tab').forEach(b=>b.classList.toggle('selected',b.dataset.section===registerSection));
  if(adminTab==='reports') { renderReports(); return; }
  if(registerSection==='sites') renderSites();
  if(registerSection==='employees') renderEmployees();
  if(registerSection==='hours') renderHours();
}
document.querySelectorAll('.admin-tab').forEach(b=>b.addEventListener('click',()=>{
  adminTab=b.dataset.tab; message(''); renderAdmin();
}));
document.querySelectorAll('.register-tab').forEach(b=>b.addEventListener('click',()=>{
  registerSection=b.dataset.section; message(''); renderAdmin();
}));
function renderSites() {
  const site=adminState.sites.find(s=>s.id===selectedSite);
  adminRoot().innerHTML=`
    <h3>Locais de trabalho</h3>
    <label>Local cadastrado<select id="site-select">${options(adminState.sites,selectedSite,'Novo local')}</select></label>
    <form id="site-form">
      <label>Nome do local<input name="name" required maxlength="160"></label>
      <label>Endereço<input name="address" required maxlength="300"></label>
      <div class="admin-grid">
        <label>Latitude<input name="latitude" type="number" step="any" min="-90" max="90" required></label>
        <label>Longitude<input name="longitude" type="number" step="any" min="-180" max="180" required></label>
      </div>
      <button type="button" class="button quiet" id="site-gps">Usar localização deste dispositivo</button>
      <label>Raio permitido em metros<input name="radiusM" type="number" min="1" step="1" value="100" required></label>
      <label>Fuso horário<input name="timezone" required value="America/Fortaleza"></label>
      <button class="button primary" type="submit">Salvar local</button>
    </form>`;
  const form=document.getElementById('site-form');
  if(site) for(const key of ['name','address','latitude','longitude','radiusM','timezone']) form.elements[key].value=site[key];
  document.getElementById('site-select').onchange=e=>{selectedSite=Number(e.target.value)||null;renderSites();};
  document.getElementById('site-gps').onclick=()=>{
    if(!navigator.geolocation || !window.isSecureContext) { message('Localização exige HTTPS ou localhost.'); return; }
    navigator.geolocation.getCurrentPosition(p=>{
      form.elements.latitude.value=p.coords.latitude;
      form.elements.longitude.value=p.coords.longitude;
      message('Coordenadas obtidas. Confira se está no local da empresa.');
    },()=>message('Não foi possível obter a localização. Confira a permissão.'),{enableHighAccuracy:true,timeout:15000,maximumAge:0});
  };
  form.onsubmit=async e=>{
    e.preventDefault(); const f=new FormData(form);
    const site={name:f.get('name'),address:f.get('address'),latitude:Number(f.get('latitude')),
      longitude:Number(f.get('longitude')),radiusM:Number(f.get('radiusM')),timezone:f.get('timezone')};
    try { const result=await api('/api/admin/site',{id:selectedSite,site}); selectedSite=result.id; await loadAdmin(); message('Local salvo.'); }
    catch(err) { message(err.message); }
  };
}
function renderEmployees() {
  const emp=adminState.employees.find(u=>u.id===selectedEmployee);
  adminRoot().innerHTML=`
    <h3>Cadastro de funcionários</h3>
    <label>Funcionário<select id="employee-select">${options(adminState.employees,selectedEmployee,'Novo funcionário')}</select></label>
    <form id="employee-form">
      <label>Nome completo<input name="name" required maxlength="160"></label>
      <label>Login<input name="username" required maxlength="80" autocomplete="off"></label>
      <label>${emp?'Nova senha (opcional)':'Senha inicial'}<input name="password" type="password" minlength="12" maxlength="256" autocomplete="new-password" ${emp?'':'required'}></label>
      <label>Local de trabalho<select name="siteId" required>${options(adminState.sites,emp?.siteId,'Selecione o local')}</select></label>
      ${emp?'<label class="check-label"><input type="checkbox" name="active"> Conta ativa</label>':''}
      <button class="button primary" type="submit">Salvar funcionário</button>
    </form>`;
  const form=document.getElementById('employee-form');
  if(emp) { form.elements.name.value=emp.name;form.elements.username.value=emp.username;form.elements.active.checked=!!emp.active; }
  document.getElementById('employee-select').onchange=e=>{selectedEmployee=Number(e.target.value)||null;renderEmployees();};
  form.onsubmit=async e=>{
    e.preventDefault();const f=new FormData(form);
    const employee={name:f.get('name'),username:f.get('username'),password:f.get('password'),siteId:Number(f.get('siteId')),active:f.has('active')};
    try { const result=await api('/api/admin/employee',{id:selectedEmployee,employee}); selectedEmployee=result.id; await loadAdmin(); message('Funcionário salvo.'); }
    catch(err) { message(err.message); }
  };
}
function addBreak(start='',end='') {
  const row=document.createElement('div');row.className='break-row admin-grid';
  row.innerHTML='<label>Início do intervalo<input type="time" class="break-start" required></label><label>Fim do intervalo<input type="time" class="break-end" required></label><button class="button quiet remove-break" type="button">Remover intervalo</button>';
  row.querySelector('.break-start').value=start;row.querySelector('.break-end').value=end;
  row.querySelector('button').onclick=()=>row.remove(); document.getElementById('breaks-list').append(row);
}
let hoursUser=null,hoursDay=1;
function renderHours() {
  if(!adminState.employees.some(e=>e.id===hoursUser)) hoursUser=adminState.employees[0]?.id || null;
  adminRoot().innerHTML=`
    <h3>Horário de trabalho</h3>
    <label>Funcionário<select id="hours-user">${options(adminState.employees,hoursUser,'Selecione')}</select></label>
    <label>Dia da semana<select id="hours-day">${days.map((d,i)=>'<option value="'+(i+1)+'">'+d+'</option>').join('')}</select></label>
    <form id="hours-form">
      <label class="check-label"><input name="dayOff" type="checkbox"> Sem expediente neste dia</label>
      <div id="hours-fields">
        <div class="admin-grid">
          <label>Entrada<input name="start" type="time" required></label>
          <label>Saída<input name="end" type="time" required></label>
        </div>
        <div id="breaks-list"></div><button class="button quiet" type="button" id="add-break">Adicionar intervalo</button>
      </div>
      <button class="button primary" type="submit" ${hoursUser?'':'disabled'}>Salvar horário</button>
    </form>
    <div id="week-summary"></div>`;
  document.getElementById('hours-day').value=String(hoursDay);
  document.getElementById('hours-user').onchange=e=>{hoursUser=Number(e.target.value)||null;renderHours();};
  document.getElementById('hours-day').onchange=e=>{hoursDay=Number(e.target.value);renderHours();};
  const form=document.getElementById('hours-form');
  const h=adminState.hours.find(h=>h.userId===hoursUser && h.weekday===hoursDay);
  form.elements.start.value=h?.start||'';form.elements.end.value=h?.end||'';
  if(h) h.breaks.forEach(b=>addBreak(b.start,b.end));
  document.getElementById('add-break').onclick=()=>addBreak();
  form.elements.dayOff.onchange=e=>{
    document.getElementById('hours-fields').hidden=e.target.checked;
    form.querySelectorAll('#hours-fields input').forEach(i=>i.disabled=e.target.checked);
  };
  form.onsubmit=async e=>{
    e.preventDefault();const f=new FormData(form);
    const breaks=[...form.querySelectorAll('.break-row')].map(r=>({start:r.querySelector('.break-start').value,end:r.querySelector('.break-end').value}));
    await adminSave('hours',{userId:hoursUser,weekday:hoursDay,dayOff:f.has('dayOff'),start:f.get('start'),end:f.get('end'),breaks});
  };
  document.getElementById('week-summary').innerHTML='<h3>Semana cadastrada</h3>'+days.map((d,i)=>{
    const row=adminState.hours.find(h=>h.userId===hoursUser && h.weekday===i+1);
    return '<p class="history-row">'+d+' · '+(row?safe(row.start+' – '+row.end+(row.nextDay?' (+1 dia)':'')+' · Intervalos: '+(row.breaks.map(b=>b.start+'–'+b.end).join(', ')||'nenhum')):'Sem horário cadastrado')+'</p>';
  }).join('');
}
let reportEmployeeId=null, reportMonth=null, previewRequest=0;
function renderReports() {
  const now=new Date();
  reportMonth ||= now.getFullYear()+'-'+String(now.getMonth()+1).padStart(2,'0');
  if(!adminState.employees.some(e=>e.id===reportEmployeeId)) reportEmployeeId=null;
  adminRoot().innerHTML=`<h3>Relatórios de presença</h3>
    <p>Escolha um funcionário para consultar suas batidas e gerar o PDF individual.</p>
    <label>Funcionário<select id="report-employee">${options(adminState.employees,reportEmployeeId,'Selecione um funcionário')}</select></label>
    <label>Mês de referência<input id="report-month" type="month" value="${reportMonth}" required></label>
    <div id="report-preview" aria-live="polite"></div>`;
  document.getElementById('report-employee').onchange=e=>{
    reportEmployeeId=Number(e.target.value)||null; loadReportPreview();
  };
  document.getElementById('report-month').onchange=e=>{
    reportMonth=e.target.value; loadReportPreview();
  };
  loadReportPreview();
}
async function loadReportPreview() {
  const request=++previewRequest;
  const panel=document.getElementById('report-preview');
  if(!panel) return;
  if(!reportEmployeeId || !reportMonth) {panel.textContent='Selecione o funcionário e o mês.';return;}
  panel.textContent='Consultando presenças…';
  try {
    const params=new URLSearchParams({userId:String(reportEmployeeId),month:reportMonth});
    const data=await api('/api/admin/report-preview?'+params);
    if(request!==previewRequest || !panel.isConnected) return;
    panel.replaceChildren();
    const title=document.createElement('h3');title.textContent=data.employee.name;panel.append(title);
    const info=document.createElement('p');info.textContent='Referência: '+data.month+' · '+data.records.length+' batida(s)';panel.append(info);
    if(data.records.length) {
      const table=document.createElement('table');table.className='report-table';
      table.innerHTML='<thead><tr><th>Data</th><th>Horário</th><th>Tipo</th></tr></thead>';
      const body=document.createElement('tbody');
      for(const row of data.records) {
        const tr=document.createElement('tr');
        for(const value of [row.date,row.time,row.kind]) {const td=document.createElement('td');td.textContent=value;tr.append(td);}
        body.append(tr);
      }
      table.append(body);panel.append(table);
    } else {
      const empty=document.createElement('p');empty.textContent='Nenhuma presença registrada neste mês.';panel.append(empty);
    }
    const limit=document.createElement('p');limit.textContent=data.generations+' de 2 gerações utilizadas neste mês de referência.';panel.append(limit);
    const button=document.createElement('button');button.className='button primary';button.type='button';
    button.textContent='Gerar relatório PDF';button.disabled=data.generations>=2;
    const id=data.employee.id, month=data.month;
    button.onclick=async()=>{await downloadReport(id,month,button);if(panel.isConnected) loadReportPreview();};
    panel.append(button);
  } catch(e) {if(request===previewRequest && panel.isConnected) panel.textContent=e.message;}
}
async function downloadReport(userId,month,button) {
  if(!month) {message('Selecione o mês.');return;}
  button.disabled=true;
  try {
    const response=await fetch('/api/admin/report',{method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':csrf},body:JSON.stringify({userId,month})});
    if(!response.ok) { const data=await response.json();throw new Error(data.error||'Falha ao gerar PDF.'); }
    const blob=await response.blob(), url=URL.createObjectURL(blob), link=document.createElement('a');
    link.href=url;link.download='relatorio-'+userId+'-'+month+'.pdf';link.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);message('Relatório gerado.');
  } catch(e) { message(e.message); }
  finally {button.disabled=false;}
}

'use strict';
const $ = id => document.getElementById(id);
let user = null, csrf = '', position = null, stream = null, photo = null, workSite = null;
let flow = 0, locationRequest = 0, exceptionReason = '';
const labels = {entrada:'Entrada',inicio_intervalo:'Início do intervalo',fim_intervalo:'Fim do intervalo',saida:'Saída'};

function stopCamera() {
  if (stream) stream.getTracks().forEach(track => track.stop());
  stream = null;
  $('video').srcObject = null;
}
function screen(id) {
  flow++;
  stopCamera();
  for (const name of ['login','home','location','camera','receipt']) $(name).hidden = name !== id;
  $('message').textContent = '';
}
function message(text) { $('message').textContent = text; }
async function api(url, body) {
  const response = await fetch(url, body === undefined ? {} : {
    method:'POST', headers:{'Content-Type':'application/json','X-CSRF-Token':csrf}, body:JSON.stringify(body)
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Falha na solicitação.');
  return data;
}
let clockOffset=0, clockZone='America/Fortaleza', clockReady=false, clockSync=0;
function tickClock() {
  if(!clockReady || $('home').hidden) return;
  const now=new Date(Date.now()+clockOffset);
  $('clock-time').dateTime=now.toISOString();
  $('clock-time').textContent=new Intl.DateTimeFormat('pt-BR',{timeZone:clockZone,hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'}).format(now);
  $('clock-date').textContent=new Intl.DateTimeFormat('pt-BR',{timeZone:clockZone,weekday:'long',day:'2-digit',month:'long',year:'numeric'}).format(now);
}
async function syncClock() {
  const request=++clockSync, start=Date.now();
  try {
    const data=await api('/api/clock');
    if(request!==clockSync || !user) return;
    clockOffset=data.now-(start+Date.now())/2; clockZone=data.zone; clockReady=true; tickClock();
  } catch { if(!clockReady) $('clock-date').textContent='Horário do servidor indisponível.'; }
}
setInterval(tickClock,250);
setInterval(()=>{if(user) syncClock();},300000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden && user) syncClock();});
function showHome() {
  screen('home');
  syncClock();
  $('welcome').textContent = 'Olá, ' + user.name;
  $('employee-actions').hidden = user.role !== 'employee';
  $('site-name').textContent = user.role === 'admin' ? 'Painel de registros do administrador' : 'Registro de jornada';
  $('admin-panel').hidden = user.role !== 'admin';
  if (user.role === 'admin') loadAdmin();
  loadHistory();
}
async function loadHistory() {
  $('history').textContent = 'Carregando…';
  try {
    const data = await api('/api/attendance');
    $('history').replaceChildren();
    if (!data.items.length) { $('history').textContent = 'Nenhum registro disponível.'; return; }
    for (const item of data.items) {
      const row = document.createElement('p');
      row.className = 'history-row';
      const date = new Date(item.recordedAt).toLocaleString('pt-BR',{timeZone:item.timezone});
      row.textContent = [item.name,labels[item.kind],date,item.exceptionReason?'Exceção: '+item.exceptionReason:null].filter(Boolean).join(' · ');
      const link=document.createElement('a'); link.href='/api/receipts/'+item.id;
      link.textContent='Comprovante'; link.className='receipt-link'; row.append(' · ',link);
      $('history').append(row);
    }
  } catch (e) { $('history').textContent = e.message; }
}
$('login-form').addEventListener('submit',async event => {
  event.preventDefault();
  const loginForm = event.currentTarget;
  const form = new FormData(loginForm);
  try {
    const data = await api('/api/login',{username:form.get('username'),password:form.get('password')});
    user = data.user; csrf = data.csrf; loginForm.reset(); showHome();
  } catch(e) { message(e.message); }
});
document.querySelector('.logout').addEventListener('click',async () => {
  try { await api('/api/logout',{}); user=null; csrf=''; position=null; photo=null; clockReady=false; clockSync++; screen('login'); }
  catch(e) { message(e.message); }
});
document.querySelectorAll('.back').forEach(button => button.addEventListener('click',() => {
  photo=null; position=null; showHome();
}));
function distanceMeters(lat1,lon1,lat2,lon2) {
  const rad = n => n*Math.PI/180;
  const h = Math.sin(rad(lat2-lat1)/2)**2 + Math.cos(rad(lat1))*Math.cos(rad(lat2))*Math.sin(rad(lon2-lon1)/2)**2;
  return 6371000*2*Math.asin(Math.sqrt(Math.min(1,h)));
}
function locateDevice() {
  const request=++locationRequest;
  position=null;
  $('confirm-location').disabled=true;
  $('location-details').hidden=true;
  $('location-map').removeAttribute('src'); $('location-map').hidden=true;
  $('location-info').textContent='Solicitando localização ao dispositivo…';
  if (!window.isSecureContext) {
    $('location-info').textContent='A localização exige HTTPS ou localhost.';
    return;
  }
  if (!navigator.geolocation) {
    $('location-info').textContent='Este navegador não oferece geolocalização.';
    return;
  }
  const current=flow;
  navigator.geolocation.getCurrentPosition(p => {
    if (flow!==current || request!==locationRequest) return;
    position={latitude:p.coords.latitude,longitude:p.coords.longitude,accuracy:p.coords.accuracy};
    const distance=distanceMeters(position.latitude,position.longitude,workSite.latitude,workSite.longitude);
    $('latitude').textContent=position.latitude.toFixed(6);
    $('longitude').textContent=position.longitude.toFixed(6);
    $('accuracy').textContent='± '+Math.round(position.accuracy)+' m';
    $('distance').textContent=Math.round(distance)+' m · raio permitido '+workSite.radius_m+' m';
    const map=$('location-map');
    // Mantém o ponto do funcionário e a empresa dentro da área visível.
    const lat=position.latitude, lon=position.longitude;
    const dy=Math.max(0.003,Math.abs(lat-workSite.latitude)*0.7);
    const dx=Math.max(0.004,Math.abs(lon-workSite.longitude)*0.7);
    const bbox=[Math.max(-180,(lon+workSite.longitude)/2-dx),Math.max(-85,(lat+workSite.latitude)/2-dy),
      Math.min(180,(lon+workSite.longitude)/2+dx),Math.min(85,(lat+workSite.latitude)/2+dy)].join(',');
    map.removeAttribute('src'); map.hidden=true;
    $('load-map').hidden=false;
    $('load-map').onclick=()=>{
      map.src='https://www.openstreetmap.org/export/embed.html?'+new URLSearchParams({bbox,layer:'mapnik',marker:lat+','+lon});
      map.hidden=false; $('load-map').hidden=true;
    };
    $('location-details').hidden=false;
    const valid=distance<=workSite.radius_m && position.accuracy<=workSite.radius_m;
    $('location-info').textContent=valid ? 'Localização obtida · '+workSite.name :
      position.accuracy>workSite.radius_m ? 'GPS impreciso. Tente novamente com melhor sinal.' :
      'Você está fora do raio permitido da empresa.';
    $('confirm-location').disabled=!valid;
  },e => {
    if (flow!==current || request!==locationRequest) return;
    const messages={1:'Permissão de localização negada. Autorize o acesso nas configurações do dispositivo ou navegador.',
      2:'Localização indisponível. Verifique o GPS do dispositivo.',3:'O GPS demorou a responder. Tente novamente.'};
    $('location-info').textContent=messages[e.code] || 'Não foi possível obter a localização.';
  },{enableHighAccuracy:true,timeout:15000,maximumAge:0});
}
$('locate-start').addEventListener('click',async () => {
  position=null; photo=null; workSite=null; exceptionReason='';
  $('location-reason').value=''; $('camera-reason').value='';
  $('location-map').removeAttribute('src'); $('location-map').hidden=true;
  $('confirm-location').disabled=true;
  $('location-details').hidden=true;
  $('location-info').textContent='Consultando local de trabalho…';
  screen('location');
  const current=flow;
  try {
    const data=await api('/api/work-site');
    if (flow!==current) return;
    if (!data.site) throw new Error('Seu local de trabalho precisa ser cadastrado.');
    workSite=data.site;
    locateDevice();
  } catch(e) { if (flow===current) $('location-info').textContent=e.message; }
});
$('retry-location').addEventListener('click',() => {
  if (workSite) locateDevice();
  else $('locate-start').click();
});
$('location-exception').addEventListener('click',()=>{
  const reason=$('location-reason').value.trim();
  if(!reason || !workSite) {message('Informe o motivo da exceção e confirme seu local de trabalho.');return;}
  exceptionReason=reason;
  if(!position) position={latitude:null,longitude:null,accuracy:null};
  $('confirm-location').disabled=false; $('confirm-location').click();
});
$('confirm-location').addEventListener('click',async () => {
  if (!position) return;
  screen('camera'); photo=null;
  $('snapshot').hidden=true; $('video').hidden=false; $('capture').hidden=false;
  $('capture').disabled=true; $('submit-point').hidden=true; $('retake').hidden=true;
  const current=flow;
  try {
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('A câmera exige HTTPS ou localhost.');
    const camera=await navigator.mediaDevices.getUserMedia({video:{facingMode:'user'},audio:false});
    if (flow!==current) { camera.getTracks().forEach(t=>t.stop()); return; }
    stream=camera; $('video').srcObject=stream; await $('video').play();
    if (flow===current) $('capture').disabled=false;
  } catch { if(flow===current) message('Autorize a câmera em um navegador com HTTPS e volte para tentar novamente.'); }
});
$('capture').addEventListener('click',() => {
  const video=$('video'), canvas=$('snapshot');
  if (!stream || !video.videoWidth || !video.videoHeight) { message('Aguarde a câmera iniciar.'); return; }
  const scale=Math.min(1,1200/Math.max(video.videoWidth,video.videoHeight));
  canvas.width=Math.round(video.videoWidth*scale); canvas.height=Math.round(video.videoHeight*scale);
  canvas.getContext('2d').drawImage(video,0,0,canvas.width,canvas.height);
  photo=canvas.toDataURL('image/jpeg',0.8);
  stopCamera(); video.hidden=true; canvas.hidden=false; $('capture').hidden=true;
  $('submit-point').hidden=false; $('retake').hidden=false; message('');
});
$('retake').addEventListener('click',() => { photo=null; $('confirm-location').click(); });
$('camera-exception').addEventListener('click',()=>{
  const reason=$('camera-reason').value.trim();
  if(!reason || !position) {message('Informe o motivo da ausência de foto.');return;}
  exceptionReason=[exceptionReason,'Sem foto: '+reason].filter(Boolean).join(' · ').slice(0,1000);
  photo=null; $('submit-point').hidden=false; $('submit-point').click();
});
$('submit-point').addEventListener('click',async () => {
  if ((!photo && !exceptionReason) || !position) return;
  $('submit-point').disabled=true;
  try {
    const data=await api('/api/attendance',{...position,kind:$('kind').value,photo,exceptionReason});
    screen('receipt');
    $('receipt-download').href='/api/receipts/'+data.receipt.id;
    $('receipt-info').textContent=labels[data.receipt.kind]+' · '+new Date(data.receipt.recordedAt).toLocaleString('pt-BR')+' · Nº '+data.receipt.id;
    photo=null; position=null; $('snapshot').getContext('2d').clearRect(0,0,$('snapshot').width,$('snapshot').height);
  } catch(e) { message(e.message); }
  finally { $('submit-point').disabled=false; }
});
window.addEventListener('pagehide',stopCamera);
(async () => {
  try { const data=await api('/api/me'); user=data.user; csrf=data.csrf; showHome(); }
  catch { screen('login'); }
})();

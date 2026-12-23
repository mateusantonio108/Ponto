const screens = [...document.querySelectorAll('.screen')];
const state = { coords: null, photo: null, stream: null };

function showScreen(id) {
  if (state.stream) {
    state.stream.getTracks().forEach(track => track.stop());
    state.stream = null;
  }
  screens.forEach(screen => {
    const isActive = screen.id === id;
    screen.classList.toggle('active', isActive);
    screen.hidden = !isActive;
  });
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

document.querySelectorAll('[data-go]').forEach(button => {
  button.addEventListener('click', () => showScreen(button.dataset.go));
});

document.querySelector('#login-form').addEventListener('submit', event => {
  event.preventDefault();
  document.querySelector('#login-message').textContent = 'A autenticação ainda não está conectada. Use “Explorar fluxo de registro” para conhecer a prévia.';
});

document.querySelector('#preview-button').addEventListener('click', () => {
  state.coords = null;
  state.photo = null;
  document.querySelector('#location-status').textContent = 'Aguardando sua localização';
  document.querySelector('#coords').textContent = 'Localização ainda não obtida';
  document.querySelector('#confirm-location').disabled = true;
  document.querySelector('#login-message').textContent = '';
  showScreen('location-screen');
});

document.querySelector('#locate-button').addEventListener('click', () => {
  const status = document.querySelector('#location-status');
  if (!navigator.geolocation) {
    status.textContent = 'Este navegador não oferece geolocalização';
    return;
  }
  status.textContent = 'Solicitando localização ao dispositivo…';
  navigator.geolocation.getCurrentPosition(position => {
    state.coords = position.coords;
    document.querySelector('#coords').textContent = `${position.coords.latitude.toFixed(5)}, ${position.coords.longitude.toFixed(5)} · ±${Math.round(position.coords.accuracy)} m`;
    status.textContent = 'Localização obtida neste dispositivo';
    document.querySelector('#confirm-location').disabled = false;
    document.querySelector('#map-art').classList.add('located');
  }, error => {
    const messages = {
      1: 'Permissão de localização negada. Autorize o acesso e tente novamente.',
      2: 'Não foi possível determinar a localização. Tente novamente.',
      3: 'A solicitação demorou. Tente novamente.'
    };
    status.textContent = messages[error.code] || 'Não foi possível obter a localização';
  }, { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 });
});

document.querySelector('#confirm-location').addEventListener('click', () => {
  if (state.coords) showScreen('camera-screen');
});

const video = document.querySelector('#camera-video');
const placeholder = document.querySelector('#camera-placeholder');
const captureButton = document.querySelector('#capture-button');
const cameraMessage = document.querySelector('#camera-message');

captureButton.addEventListener('click', async () => {
  if (state.stream) {
    const canvas = document.querySelector('#photo-canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext('2d').drawImage(video, 0, 0);
    state.photo = canvas.toDataURL('image/jpeg', .82);
    video.hidden = true;
    canvas.hidden = false;
    placeholder.hidden = true;
    state.stream.getTracks().forEach(track => track.stop());
    state.stream = null;
    captureButton.textContent = 'Usar esta foto e registrar';
    document.querySelector('#camera-tag').textContent = 'FOTO NESTA SESSÃO';
    return;
  }
  if (state.photo) {
    finishPreview();
    return;
  }
  if (!navigator.mediaDevices?.getUserMedia) {
    cameraMessage.textContent = 'A câmera ao vivo não está disponível neste contexto. Escolha uma foto ou abra a página em localhost.';
    return;
  }
  try {
    state.stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' }, audio: false });
    video.srcObject = state.stream;
    video.hidden = false;
    placeholder.hidden = true;
    captureButton.textContent = 'Tirar foto';
    cameraMessage.textContent = '';
  } catch (error) {
    cameraMessage.textContent = error.name === 'NotAllowedError'
      ? 'Acesso à câmera não autorizado. Permita o uso da câmera ou escolha uma foto.'
      : 'Não foi possível abrir a câmera. Escolha uma foto para continuar a prévia.';
  }
});

document.querySelector('#photo-file').addEventListener('change', event => {
  const file = event.target.files?.[0];
  if (!file) return;
  const image = new Image();
  image.onload = () => {
    const canvas = document.querySelector('#photo-canvas');
    const scale = Math.min(1, 1200 / image.width);
    canvas.width = Math.round(image.width * scale);
    canvas.height = Math.round(image.height * scale);
    canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
    state.photo = canvas.toDataURL('image/jpeg', .82);
    canvas.hidden = false;
    video.hidden = true;
    placeholder.hidden = true;
    document.querySelector('#camera-tag').textContent = 'FOTO NESTA SESSÃO';
    captureButton.textContent = 'Usar esta foto e registrar';
    cameraMessage.textContent = '';
  };
  image.src = URL.createObjectURL(file);
});

function finishPreview() {
  const now = new Date();
  document.querySelector('#receipt-time').textContent = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(now);
  document.querySelector('#receipt-coords').textContent = state.coords
    ? `${state.coords.latitude.toFixed(5)}, ${state.coords.longitude.toFixed(5)}`
    : 'Não disponível';
  document.querySelector('#receipt-photo').textContent = 'Selecionada nesta sessão';
  showScreen('done-screen');
}

document.querySelector('#new-record').addEventListener('click', () => {
  state.coords = null;
  state.photo = null;
  showScreen('login-screen');
});

const adminTemplates = {
  cadastro: `<h2>Cadastro de funcionário</h2><p>Os campos refletem os dados citados no briefing. Nenhuma informação será salva.</p><form class="admin-form" id="employee-form"><label>Nome<input placeholder="Nome do funcionário"></label><label>Local de trabalho<input placeholder="Endereço ou coordenadas"></label><label>Login<input placeholder="Login do funcionário"></label><label>Senha<input type="password" placeholder="Senha"></label><button class="button primary" type="submit">Prévia de cadastro <span>→</span></button></form><p class="form-message" id="admin-message"></p>`,
  relatorios: `<h2>Relatório de presença</h2><p>Relatório individual em PDF, com limite de duas gerações por mês conforme o briefing.</p><div class="empty-state"><span class="empty-symbol">↗</span><span>Sem funcionários cadastrados ou registros disponíveis nesta prévia.<br>A regra do limite mensal ainda precisa ser definida.</span></div>`,
  justificativas: `<h2>Anexar justificativa</h2><p>Selecione um documento PDF e associe-o a um funcionário e a um dia.</p><div class="admin-form"><label>Funcionário<input placeholder="Nome do funcionário"></label><label>Dia de referência<input type="date"></label><label class="admin-file">Documento PDF <input type="file" accept="application/pdf"></label></div><p class="form-message" id="admin-message"></p>`
};

function selectAdminTab(tab) {
  document.querySelectorAll('.tab').forEach(button => button.classList.toggle('selected', button.dataset.admin === tab));
  const panel = document.querySelector('#admin-panel');
  panel.innerHTML = adminTemplates[tab];
  panel.querySelector('form')?.addEventListener('submit', event => {
    event.preventDefault();
    panel.querySelector('#admin-message').textContent = 'Prévia apenas: nenhum cadastro foi salvo. O armazenamento e a validação dependem do sistema conectado.';
  });
  panel.querySelector('input[type=file]')?.addEventListener('change', event => {
    const file = event.target.files?.[0];
    if (!file) return;
    panel.querySelector('#admin-message').textContent = file.type === 'application/pdf'
      ? `Arquivo selecionado nesta sessão: ${file.name}. Ainda não foi enviado.`
      : 'Selecione um arquivo PDF.';
  });
}

document.querySelectorAll('.tab').forEach(button => button.addEventListener('click', () => selectAdminTab(button.dataset.admin)));
document.querySelector('#admin-preview').addEventListener('click', () => {
  selectAdminTab('cadastro');
  showScreen('admin-screen');
});

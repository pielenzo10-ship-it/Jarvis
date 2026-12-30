(() => {
  const storageGet = (key, fallback) => {
    try {
      const value = localStorage.getItem(key);
      return value ? JSON.parse(value) : fallback;
    } catch (error) {
      return fallback;
    }
  };
  const storageSet = (key, value) => {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (error) {}
  };
  const normalize = value => value.toLocaleLowerCase('fr').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const make = (tag, className, text) => {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text !== undefined) element.textContent = text;
    return element;
  };
  const makeButton = (label, onClick) => {
    const button = make('button', '', label);
    button.type = 'button';
    button.addEventListener('click', onClick);
    return button;
  };
  async function fetchWithTimeout(url, options = {}) {
    const controller = typeof AbortController === 'function' ? new AbortController() : null;
    const timeout = controller ? setTimeout(() => controller.abort(), 10000) : null;
    try {
      const response = await fetch(url, controller ? {...options, signal: controller.signal} : options);
      return response;
    } finally {
      if (timeout !== null) clearTimeout(timeout);
    }
  }
  const fetchJson = async (url, options) => {
    const response = await fetchWithTimeout(url, options);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return response.json();
  };
  const coreThemes = {
    orange: {particle: '255,190,60', sphere: '255,166,0', spoke: '255,190,0', ring: '255,176,0', ringShadow: '255,170,0', coreStart: '255,240,180', coreMid: '255,200,80', coreEnd: '255,140,0', coreDot: '255,245,200'},
    blue: {particle: '120,200,255', sphere: '111,211,255', spoke: '111,211,255', ring: '80,170,255', ringShadow: '80,170,255', coreStart: '220,245,255', coreMid: '120,210,255', coreEnd: '0,120,255', coreDot: '235,250,255'},
    holographic: {particle: '120,220,255', sphere: '90,210,255', spoke: '140,230,255', ring: '70,180,255', ringShadow: '80,190,255', coreStart: '240,255,255', coreMid: '150,230,255', coreEnd: '0,120,255', coreDot: '255,255,255'},
    green: {particle: '120,255,170', sphere: '80,220,140', spoke: '80,220,140', ring: '60,200,120', ringShadow: '60,200,120', coreStart: '230,255,240', coreMid: '140,255,190', coreEnd: '0,160,90', coreDot: '240,255,245'},
    violet: {particle: '210,160,255', sphere: '190,120,255', spoke: '190,120,255', ring: '170,100,255', ringShadow: '170,100,255', coreStart: '245,230,255', coreMid: '210,160,255', coreEnd: '130,60,220', coreDot: '250,240,255'}
  };
  let coreTheme = storageGet('jarvis_core_theme', 'holographic');
  if (!coreThemes[coreTheme]) coreTheme = 'holographic';
  let voiceCommands = storageGet('jarvis_voice_commands', []);
  if (!Array.isArray(voiceCommands)) voiceCommands = [];
  let localMessages = storageGet('jarvis_messages', []);
  if (!Array.isArray(localMessages)) localMessages = [];
  let countdownTimer = null;
  let memoryTimer = null;
  let cameraStream = null;
  let cameraAnimation = null;
  let lastCameraDraw = -Infinity;
  let cameraRunning = false;
  let cameraRequest = 0;
  let cameraOffset = {x: 0, y: 0};
  let cameraScale = 1;
  let cameraUserRotation = 0;
  const cameraPointers = new Map();
  let cameraGesture = null;
  let cameraVideo = null;
  let cameraCanvas = null;
  let cameraShape = 'cube';
  const headsetPalettes = {
    cyan: {main: '80,215,255', dark: '15,75,120', glow: '190,250,255'},
    orange: {main: '255,180,70', dark: '120,55,10', glow: '255,235,180'},
    violet: {main: '195,140,255', dark: '70,35,120', glow: '240,220,255'}
  };
  let headsetFinish = storageGet('jarvis_headset_finish', 'cyan');
  if (!headsetPalettes[headsetFinish]) headsetFinish = 'cyan';
  let headsetView = storageGet('jarvis_headset_view', 'solid');
  if (!['solid', 'wireframe', 'xray'].includes(headsetView)) headsetView = 'solid';
  let headsetVariant = storageGet('jarvis_headset_variant', 'standard');
  if (!['standard', 'pro', 'ultra'].includes(headsetVariant)) headsetVariant = 'standard';
  let headsetAnimation = null;
  let headsetCanvas = null;
  let headsetRunning = false;
  let headsetDemo = false;
  let headsetRotation = 0;
  let headsetScale = 1;

  function stopTimers() {
    if (countdownTimer) {
      clearInterval(countdownTimer);
      countdownTimer = null;
    }
    if (memoryTimer) {
      clearTimeout(memoryTimer);
      memoryTimer = null;
    }
    stopCamera();
    stopHeadset();
  }

  function renderThemes(content, context) {
    content.replaceChildren();
    content.append(make('p', '', 'Choisis la couleur du noyau 3D.'));
    const grid = make('div', 'theme-grid');
    for (const [name, label] of [['orange', 'Orange'], ['blue', 'Bleu'], ['holographic', 'Holographique'], ['green', 'Vert'], ['violet', 'Violet']]) {
      const button = makeButton(label, () => {
        coreTheme = name;
        storageSet('jarvis_core_theme', name);
        for (const child of grid.children) child.setAttribute('aria-pressed', String(child.textContent === label));
        if (context.redraw) context.redraw();
      });
      button.setAttribute('aria-pressed', String(coreTheme === name));
      grid.append(button);
    }
    content.append(grid);
  }

  function stopHeadset() {
    if (headsetAnimation) {
      if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(headsetAnimation);
      headsetAnimation = null;
    }
    headsetRunning = false;
    headsetDemo = false;
    headsetCanvas = null;
  }

  function projectHeadsetPoint(point, rotation, width, height) {
    const cos = Math.cos(rotation);
    const sin = Math.sin(rotation);
    const x = point[0] * cos - point[2] * sin;
    const z = point[0] * sin + point[2] * cos;
    const tilt = 0.18;
    const y = point[1] * Math.cos(tilt) - z * Math.sin(tilt);
    const depth = point[1] * Math.sin(tilt) + z * Math.cos(tilt);
    const perspective = 1 / (1 - depth * 0.16);
    const variantScale = headsetVariant === 'pro' ? 1.08 : headsetVariant === 'ultra' ? 1.16 : 1;
    const scale = Math.min(width, height) * 0.25 * headsetScale * variantScale * perspective;
    return {x: width / 2 + x * scale, y: height / 2 - y * scale, z: depth};
  }

  function headsetBox(center, size) {
    const [cx, cy, cz] = center;
    const [width, height, depth] = size;
    const vertices = [
      [cx - width / 2, cy - height / 2, cz - depth / 2],
      [cx + width / 2, cy - height / 2, cz - depth / 2],
      [cx + width / 2, cy + height / 2, cz - depth / 2],
      [cx - width / 2, cy + height / 2, cz - depth / 2],
      [cx - width / 2, cy - height / 2, cz + depth / 2],
      [cx + width / 2, cy - height / 2, cz + depth / 2],
      [cx + width / 2, cy + height / 2, cz + depth / 2],
      [cx - width / 2, cy + height / 2, cz + depth / 2]
    ];
    return [
      [0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4],
      [2, 3, 7, 6], [1, 2, 6, 5], [0, 3, 7, 4]
    ].map(face => face.map(index => vertices[index]));
  }

  function drawHeadset(time) {
    if (!headsetCanvas) return;
    const context = headsetCanvas.getContext('2d');
    const width = headsetCanvas.width;
    const height = headsetCanvas.height;
    const palette = headsetPalettes[headsetFinish] || headsetPalettes.cyan;
    const seconds = (time || 0) / 1000;
    const project = point => projectHeadsetPoint(point, headsetRotation, width, height);
    const trace = points => {
      context.beginPath();
      points.forEach((point, index) => {
        if (index === 0) context.moveTo(point.x, point.y);
        else context.lineTo(point.x, point.y);
      });
      context.lineTo(points[0].x, points[0].y);
    };
    context.clearRect(0, 0, width, height);
    context.lineWidth = 1;
    context.strokeStyle = `rgba(${palette.main},0.12)`;
    for (let index = -2; index <= 2; index += 1) {
      const first = project([index, -1.35, -2]);
      const second = project([index, -1.35, 2]);
      const third = project([-2, -1.35, index]);
      const fourth = project([2, -1.35, index]);
      context.beginPath();
      context.moveTo(first.x, first.y);
      context.lineTo(second.x, second.y);
      context.moveTo(third.x, third.y);
      context.lineTo(fourth.x, fourth.y);
      context.stroke();
    }
    for (let index = 0; index < 24; index += 1) {
      const angle = index * 2.4 + seconds * 0.08;
      const point = project([Math.cos(angle) * 1.8, Math.sin(angle * 1.3) * 1.1, Math.sin(angle) * 1.4]);
      context.fillStyle = `rgba(${palette.main},0.35)`;
      context.fillRect(point.x, point.y, 2, 2);
    }
    const faces = [];
    for (const center of [[-1.05, -0.2, 0], [1.05, -0.2, 0]]) {
      faces.push(...headsetBox(center, [0.62, 0.95, 0.62]));
    }
    const faceDepth = face => face.reduce((sum, point) => sum + project(point).z, 0) / face.length;
    faces.sort((first, second) => faceDepth(first) - faceDepth(second));
    for (const face of faces) {
      trace(face.map(project));
      if (headsetView !== 'wireframe') {
        context.fillStyle = `rgba(${headsetView === 'xray' ? palette.main : palette.dark},${headsetView === 'xray' ? 0.08 : 0.55})`;
        context.fill();
      }
      context.strokeStyle = `rgba(${palette.main},0.85)`;
      context.lineWidth = 1.4;
      context.stroke();
    }
    for (const [z, alpha, lineWidth] of [[-0.28, 0.35, 3], [0.28, 0.9, 5]]) {
      context.beginPath();
      for (let index = 0; index <= 24; index += 1) {
        const angle = Math.PI * index / 24;
        const point = project([Math.cos(angle) * 1.35, Math.sin(angle) * 1.05 + 0.2, z]);
        if (index === 0) context.moveTo(point.x, point.y);
        else context.lineTo(point.x, point.y);
      }
      context.strokeStyle = `rgba(${palette.main},${alpha})`;
      context.lineWidth = lineWidth;
      context.stroke();
    }
    const visor = [
      [-0.78, 0.48, 0.48], [0.78, 0.48, 0.48], [0.92, 0.05, 0.65],
      [0.62, -0.58, 0.62], [-0.62, -0.58, 0.62], [-0.92, 0.05, 0.65]
    ].map(project);
    trace(visor);
    context.fillStyle = `rgba(${palette.main},0.12)`;
    context.fill();
    context.strokeStyle = `rgba(${palette.glow},0.8)`;
    context.lineWidth = 2;
    context.stroke();
    const core = project([0, -0.05, 0.82]);
    const radius = Math.max(1, 20 * headsetScale + (headsetDemo ? Math.sin(seconds * 4) * 4 : 0));
    const gradient = context.createRadialGradient(core.x, core.y, 0, core.x, core.y, radius);
    gradient.addColorStop(0, `rgba(${palette.glow},1)`);
    gradient.addColorStop(0.35, `rgba(${palette.main},0.8)`);
    gradient.addColorStop(1, `rgba(${palette.main},0)`);
    context.fillStyle = gradient;
    context.beginPath();
    context.arc(core.x, core.y, radius, 0, Math.PI * 2);
    context.fill();
    for (const x of [-1.05, 1.05]) {
      const point = project([x, -0.2, 0.36]);
      context.fillStyle = `rgba(${palette.glow},0.9)`;
      context.beginPath();
      context.arc(point.x, point.y, Math.max(1, 4 * headsetScale), 0, Math.PI * 2);
      context.fill();
    }
  }

  function animateHeadset(time) {
    if (!headsetRunning || !headsetCanvas) return;
    headsetRotation += headsetDemo ? 0.012 : 0.003;
    drawHeadset(time || 0);
    headsetAnimation = requestAnimationFrame(animateHeadset);
  }

  function renderHeadset(content, context) {
    stopHeadset();
    content.replaceChildren();
    content.append(make('h3', '', 'Ton casque'));
    content.append(make('p', '', 'Approximation interactive inspirée de la capture. Glisse pour tourner ; aucune connexion réelle n’est simulée.'));
    const layout = make('div', 'headset-layout');
    const optionsPanel = make('div', 'headset-options feature-card');
    optionsPanel.append(make('h3', '', 'Options'));
    const finish = make('select');
    finish.id = 'headsetFinish';
    finish.setAttribute('aria-label', 'Coque du casque');
    for (const [value, label] of [['cyan', 'Cyan'], ['orange', 'Orange'], ['violet', 'Violet']]) {
      const option = make('option', '', label);
      option.value = value;
      finish.append(option);
    }
    finish.value = headsetFinish;
    finish.addEventListener('change', () => {
      headsetFinish = finish.value;
      storageSet('jarvis_headset_finish', headsetFinish);
      drawHeadset(Date.now());
    });
    const variant = make('select');
    variant.id = 'headsetVariant';
    variant.setAttribute('aria-label', 'Millésime du casque');
    for (const [value, label] of [['standard', 'Standard'], ['pro', 'Pro'], ['ultra', 'Ultra']]) {
      const option = make('option', '', label);
      option.value = value;
      variant.append(option);
    }
    variant.value = headsetVariant;
    variant.addEventListener('change', () => {
      headsetVariant = variant.value;
      storageSet('jarvis_headset_variant', headsetVariant);
      drawHeadset(Date.now());
    });
    const view = make('select');
    view.id = 'headsetView';
    view.setAttribute('aria-label', 'Visuels du casque');
    for (const [value, label] of [['solid', 'Solide'], ['wireframe', 'Filaire'], ['xray', 'X-ray']]) {
      const option = make('option', '', label);
      option.value = value;
      view.append(option);
    }
    view.value = headsetView;
    view.addEventListener('change', () => {
      headsetView = view.value;
      storageSet('jarvis_headset_view', headsetView);
      drawHeadset(Date.now());
    });
    for (const [label, control] of [['Coque', finish], ['Millésime', variant], ['Visuels', view]]) {
      const labelElement = make('label', '', label);
      labelElement.htmlFor = control.id;
      optionsPanel.append(labelElement);
      optionsPanel.append(control);
    }
    const stage = make('div', 'camera-stage headset-stage');
    const canvas = make('canvas');
    canvas.width = 640;
    canvas.height = 480;
    canvas.setAttribute('aria-label', 'Casque 3D interactif');
    stage.append(canvas);
    stage.style.touchAction = 'none';
    layout.append(optionsPanel);
    layout.append(stage);
    content.append(layout);
    headsetCanvas = canvas;
    headsetRunning = true;
    const status = make('p', '', 'Glisse pour tourner. Choisis une coque, un millésime et des visuels.');
    const controls = make('div', 'feature-actions');
    const demoButton = makeButton('Démonstre-le', () => {
      headsetDemo = !headsetDemo;
      status.textContent = headsetDemo ? 'Démonstration en cours.' : 'Démonstration arrêtée.';
      if (!context.reducedMotion && !headsetAnimation) headsetAnimation = requestAnimationFrame(animateHeadset);
      drawHeadset(Date.now());
    });
    demoButton.className = 'headset-demo';
    controls.append(demoButton);
    controls.append(makeButton('Réinitialiser', () => {
      headsetRotation = 0;
      headsetScale = 1;
      headsetDemo = false;
      status.textContent = 'Casque réinitialisé.';
      drawHeadset(0);
    }));
    controls.append(makeButton('Zoom +', () => {
      headsetScale = Math.min(1.8, headsetScale + 0.15);
      drawHeadset(Date.now());
    }));
    controls.append(makeButton('Zoom −', () => {
      headsetScale = Math.max(0.6, headsetScale - 0.15);
      drawHeadset(Date.now());
    }));
    content.append(controls);
    content.append(status);
    let drag = null;
    stage.addEventListener('pointerdown', event => {
      drag = {id: event.pointerId, x: event.clientX, rotation: headsetRotation};
      if (stage.setPointerCapture) {
        try { stage.setPointerCapture(event.pointerId); } catch (error) {}
      }
    });
    stage.addEventListener('pointermove', event => {
      if (!drag || drag.id !== event.pointerId) return;
      headsetRotation = drag.rotation + (event.clientX - drag.x) * 0.01;
      drawHeadset(Date.now());
    });
    const endDrag = () => { drag = null; };
    stage.addEventListener('pointerup', endDrag);
    stage.addEventListener('pointercancel', endDrag);
    drawHeadset(0);
    if (!context.reducedMotion) headsetAnimation = requestAnimationFrame(animateHeadset);
  }

  function renderMessages(content) {
    content.replaceChildren();
    content.append(make('p', '', 'Écris un message, enregistre-le dans Jarvis ou prépare-le dans SMS, WhatsApp ou e-mail. Jarvis ne l’envoie pas automatiquement.'));
    const messageInput = make('textarea');
    messageInput.placeholder = 'Ton message';
    messageInput.setAttribute('aria-label', 'Message à envoyer');
    content.append(messageInput);
    const status = make('p', '', 'Les messages enregistrés restent sur cet appareil.');
    const refreshLinks = [];
    const channels = [
      {
        label: 'SMS',
        placeholder: 'Numéro de téléphone (facultatif)',
        type: 'tel',
        url: (recipient, text) => `sms:${recipient.replace(/[^\d+]/g, '')}?body=${encodeURIComponent(text)}`
      },
      {
        label: 'WhatsApp',
        placeholder: 'Numéro international (facultatif)',
        type: 'tel',
        url: (recipient, text) => {
          const phone = recipient.replace(/\D/g, '');
          return `https://wa.me/${phone ? `${phone}/` : ''}?text=${encodeURIComponent(text)}`;
        }
      },
      {
        label: 'E-mail',
        placeholder: 'Adresse e-mail (facultative)',
        type: 'email',
        url: (recipient, text) => `mailto:${encodeURIComponent(recipient)}?subject=${encodeURIComponent('Message de Jarvis')}&body=${encodeURIComponent(text)}`
      }
    ];
    for (const channel of channels) {
      const card = make('div', 'feature-card');
      card.append(make('h3', '', channel.label));
      const recipient = make('input');
      recipient.type = channel.type;
      recipient.placeholder = channel.placeholder;
      recipient.setAttribute('aria-label', `${channel.label} : destinataire`);
      const link = make('a', 'action', `Préparer ${channel.label}`);
      link.rel = 'noopener';
      if (channel.label === 'WhatsApp') link.target = '_blank';
      const updateLink = () => {
        link.href = channel.url(recipient.value.trim(), messageInput.value.trim());
      };
      refreshLinks.push(updateLink);
      messageInput.addEventListener('input', updateLink);
      recipient.addEventListener('input', updateLink);
      link.addEventListener('click', event => {
        if (!messageInput.value.trim()) {
          event.preventDefault();
          status.textContent = 'Écris d’abord un message.';
          messageInput.focus();
        }
      });
      updateLink();
      card.append(recipient);
      card.append(link);
      content.append(card);
    }
    const localActions = make('div', 'feature-actions');
    localActions.append(makeButton('Enregistrer dans Jarvis', () => {
      const text = messageInput.value.trim();
      if (!text) {
        status.textContent = 'Écris d’abord un message.';
        return;
      }
      localMessages.push({id: Date.now(), text});
      storageSet('jarvis_messages', localMessages);
      renderMessages(content);
    }));
    content.append(localActions);
    content.append(status);
    const list = make('div');
    for (const message of localMessages) {
      const item = make('div', 'feature-card');
      item.append(make('p', '', message.text));
      const actions = make('div', 'feature-actions');
      actions.append(makeButton('Utiliser', () => {
        messageInput.value = message.text;
        for (const refresh of refreshLinks) refresh();
        messageInput.focus();
      }));
      actions.append(makeButton('Supprimer', () => {
        localMessages = localMessages.filter(entry => entry.id !== message.id);
        storageSet('jarvis_messages', localMessages);
        renderMessages(content);
      }));
      item.append(actions);
      list.append(item);
    }
    if (!localMessages.length) list.append(make('p', '', 'Aucun message enregistré dans Jarvis.'));
    content.append(list);
  }

  const voiceActions = [
    ['weather', 'Météo'],
    ['today', 'Actualités du jour'],
    ['briefing', 'Briefing'],
    ['map', 'Carte'],
    ['messages', 'Messages'],
    ['headset', 'Casque 3D'],
    ['games', 'Jeux'],
    ['countdown', 'Compte à rebours'],
    ['images', 'Images'],
    ['summarize', 'Résumé'],
    ['news', 'Actualités par catégorie'],
    ['search', 'Recherche Google']
  ];
  voiceCommands = voiceCommands.filter(command => voiceActions.some(([action]) => action === command.action));

  function renderVoiceCommands(content) {
    content.replaceChildren();
    content.append(make('p', '', 'Crée une phrase vocale qui ouvre une page ou lance une recherche.'));
    const form = make('div', 'feature-form');
    const phraseInput = make('input');
    phraseInput.placeholder = 'Phrase vocale';
    phraseInput.setAttribute('aria-label', 'Phrase vocale');
    const queryInput = make('input');
    queryInput.placeholder = 'Recherche Google facultative';
    queryInput.setAttribute('aria-label', 'Recherche Google facultative');
    const select = make('select');
    select.setAttribute('aria-label', 'Action de la commande');
    for (const [value, label] of voiceActions) {
      const option = make('option', '', label);
      option.value = value;
      select.append(option);
    }
    form.append(phraseInput);
    form.append(queryInput);
    form.append(select);
    form.append(makeButton('Ajouter la commande', () => {
      const phrase = phraseInput.value.trim();
      if (!phrase) return;
      voiceCommands.push({phrase, action: select.value || 'weather', query: queryInput.value.trim()});
      storageSet('jarvis_voice_commands', voiceCommands);
      phraseInput.value = '';
      queryInput.value = '';
      renderVoiceCommands(content);
    }));
    content.append(form);
    const list = make('div');
    for (const command of voiceCommands) {
      const item = make('div', 'feature-card note-item');
      item.append(make('span', '', `${command.phrase} → ${command.action === 'search' ? 'Google' : command.action}`));
      item.append(makeButton('Supprimer', () => {
        voiceCommands = voiceCommands.filter(entry => entry.phrase !== command.phrase);
        storageSet('jarvis_voice_commands', voiceCommands);
        renderVoiceCommands(content);
      }));
      list.append(item);
    }
    if (!voiceCommands.length) list.append(make('p', '', 'Aucune commande personnalisée.'));
    content.append(list);
  }

  function matchVoiceCommand(transcript) {
    const q = normalize(transcript);
    return voiceCommands.find(command => q.includes(normalize(command.phrase))) || null;
  }

  const newsCategories = [
    ['france', 'France'],
    ['tech', 'Tech'],
    ['sport', 'Sport'],
    ['sciences', 'Sciences']
  ];

  async function fetchNews(category) {
    const queries = {tech: 'technologie', sport: 'sport', sciences: 'sciences'};
    const rssUrl = queries[category]
      ? `https://news.google.com/rss/search?q=${encodeURIComponent(queries[category])}&hl=fr&gl=FR&ceid=FR:fr`
      : 'https://news.google.com/rss?hl=fr&gl=FR&ceid=FR:fr';
    const data = await fetchJson(`https://api.rss2json.com/v1/api.json?rss_url=${encodeURIComponent(rssUrl)}`);
    if (data.status !== 'ok' || !Array.isArray(data.items)) throw new Error('Actualités indisponibles');
    return {
      title: data.feed && data.feed.title ? data.feed.title : 'Actualités',
      items: data.items.slice(0, 6).map(item => ({title: item.title, link: item.link, pubDate: item.pubDate}))
    };
  }

  async function renderNews(content, context, category) {
    content.replaceChildren();
    const bar = make('div', 'news-categories');
    for (const [id, label] of newsCategories) {
      const button = makeButton(label, () => context.navigate('news', id));
      if (id === category) button.setAttribute('aria-pressed', 'true');
      bar.append(button);
    }
    content.append(bar);
    const result = await fetchNews(category);
    content.append(make('h3', '', result.title));
    content.append(make('p', '', new Intl.DateTimeFormat('fr-FR', {dateStyle: 'full'}).format(new Date())));
    for (const item of result.items) {
      const article = make('div', 'news-item');
      const link = make('a');
      link.href = item.link;
      link.textContent = item.title;
      link.target = '_blank';
      link.rel = 'noopener';
      article.append(link);
      article.append(make('small', '', item.pubDate ? new Date(item.pubDate).toLocaleString('fr-FR') : ''));
      content.append(article);
    }
  }

  function renderGames(content) {
    content.replaceChildren();
    content.append(make('h3', '', 'Devine le nombre'));
    let target = Math.floor(Math.random() * 100) + 1;
    const form = make('div', 'feature-form');
    const input = make('input');
    input.type = 'number';
    input.min = '1';
    input.max = '100';
    input.placeholder = 'Entre 1 et 100';
    const feedback = make('p', '', 'Choisis un nombre entre 1 et 100.');
    form.append(input);
    form.append(makeButton('Deviner', () => {
      const value = Number(input.value);
      if (!Number.isFinite(value)) {
        feedback.textContent = 'Écris un nombre.';
        return;
      }
      if (value === target) {
        feedback.textContent = `Bravo ! C’était ${target}.`;
        target = Math.floor(Math.random() * 100) + 1;
      } else if (value < target) {
        feedback.textContent = 'C’est plus grand.';
      } else {
        feedback.textContent = 'C’est plus petit.';
      }
    }));
    form.append(feedback);
    content.append(form);
    content.append(makeButton('Nouvelle partie', () => {
      target = Math.floor(Math.random() * 100) + 1;
      feedback.textContent = 'Nouveau nombre entre 1 et 100.';
      input.value = '';
    }));
    content.append(make('h3', '', 'Memory'));
    content.append(make('p', '', 'Retrouve les paires d’emojis.'));
    const emojis = ['🍀', '🚀', '🌙', '🔥', '💧', '⭐'];
    const cards = [...emojis, ...emojis].sort(() => Math.random() - 0.5);
    const state = {cards, flipped: [], matched: new Set(), locked: false};
    const grid = make('div', 'memory-grid');
    const memoryFeedback = make('p', '', '');
    const renderMemory = () => {
      grid.replaceChildren();
      state.cards.forEach((emoji, index) => {
        const visible = state.matched.has(index) || state.flipped.includes(index);
        const button = makeButton(visible ? emoji : '?', () => {
          if (state.locked || state.matched.has(index) || state.flipped.includes(index)) return;
          state.flipped.push(index);
          renderMemory();
          if (state.flipped.length === 2) {
            const [first, second] = state.flipped;
            if (state.cards[first] === state.cards[second]) {
              state.matched.add(first);
              state.matched.add(second);
              state.flipped = [];
              renderMemory();
              if (state.matched.size === state.cards.length) memoryFeedback.textContent = 'Bravo, toutes les paires sont trouvées !';
            } else {
              state.locked = true;
              memoryTimer = setTimeout(() => {
                state.flipped = [];
                state.locked = false;
                memoryTimer = null;
                renderMemory();
              }, 800);
            }
          }
        });
        button.className = 'memory-card';
        grid.append(button);
      });
    };
    content.append(grid);
    content.append(memoryFeedback);
    renderMemory();
  }

  function renderCountdown(content) {
    if (countdownTimer) {
      clearInterval(countdownTimer);
      countdownTimer = null;
    }
    content.replaceChildren();
    let savedEvent = storageGet('jarvis_countdown', null);
    const form = make('div', 'feature-form');
    const nameInput = make('input');
    nameInput.placeholder = 'Nom de l’événement';
    nameInput.setAttribute('aria-label', 'Nom de l’événement');
    const dateInput = make('input');
    dateInput.type = 'datetime-local';
    dateInput.setAttribute('aria-label', 'Date de l’événement');
    form.append(nameInput);
    form.append(dateInput);
    const display = make('div', 'countdown');
    const renderDisplay = () => {
      if (!savedEvent || !savedEvent.target) {
        display.textContent = 'Choisis un événement et une date.';
        return;
      }
      const remaining = new Date(savedEvent.target).getTime() - Date.now();
      if (remaining <= 0) {
        display.textContent = `${savedEvent.name} : c’est le moment !`;
        return;
      }
      const days = Math.floor(remaining / 86400000);
      const hours = Math.floor(remaining / 3600000) % 24;
      const minutes = Math.floor(remaining / 60000) % 60;
      const seconds = Math.floor(remaining / 1000) % 60;
      display.textContent = `${savedEvent.name} : ${days} j ${hours} h ${minutes} min ${seconds} s`;
    };
    const startTimer = () => {
      if (countdownTimer) clearInterval(countdownTimer);
      countdownTimer = setInterval(renderDisplay, 1000);
      renderDisplay();
    };
    form.append(makeButton('Démarrer le compte à rebours', () => {
      const name = nameInput.value.trim() || 'Événement';
      const target = new Date(dateInput.value);
      if (!dateInput.value || Number.isNaN(target.getTime())) {
        display.textContent = 'Choisis une date valide.';
        return;
      }
      savedEvent = {name, target: target.toISOString()};
      storageSet('jarvis_countdown', savedEvent);
      startTimer();
    }));
    form.append(makeButton('Effacer', () => {
      savedEvent = null;
      storageSet('jarvis_countdown', null);
      if (countdownTimer) {
        clearInterval(countdownTimer);
        countdownTimer = null;
      }
      renderDisplay();
    }));
    content.append(form);
    content.append(display);
    if (savedEvent) startTimer();
    else renderDisplay();
  }

  async function renderImageSearch(content) {
    content.replaceChildren();
    content.append(make('p', '', 'Cherche des images libres de droits avec Openverse.'));
    const form = make('div', 'feature-form');
    const input = make('input');
    input.placeholder = 'Ex. nature, chat, espace';
    input.setAttribute('aria-label', 'Recherche d’images');
    const results = make('div', 'image-grid');
    form.append(input);
    form.append(makeButton('Rechercher', async () => {
      const query = input.value.trim();
      if (!query) return;
      results.replaceChildren();
      results.append(make('p', '', 'Recherche en cours…'));
      try {
        const data = await fetchJson(`https://api.openverse.org/v1/images/?q=${encodeURIComponent(query)}&page_size=6`);
        results.replaceChildren();
        if (!Array.isArray(data.results) || !data.results.length) {
          results.append(make('p', '', 'Aucune image trouvée.'));
          return;
        }
        for (const item of data.results) {
          const card = make('div', 'feature-card');
          const link = make('a');
          link.href = item.foreign_landing_url || item.url;
          link.target = '_blank';
          link.rel = 'noopener';
          const image = make('img');
          image.src = item.thumbnail || item.url;
          image.alt = item.title || query;
          image.loading = 'lazy';
          image.decoding = 'async';
          link.append(image);
          card.append(link);
          card.append(make('small', '', item.title || query));
          if (item.creator) card.append(make('small', '', `Par ${item.creator}`));
          results.append(card);
        }
      } catch (error) {
        results.replaceChildren();
        results.append(make('p', '', 'Recherche d’images indisponible. Réessaie.'));
      }
    }));
    content.append(form);
    content.append(results);
  }

  async function renderSummarize(content, groqKey) {
    content.replaceChildren();
    content.append(make('p', '', 'Colle un texte long et Jarvis le résumera avec Groq.'));
    const form = make('div', 'feature-form');
    const textarea = make('textarea');
    textarea.placeholder = 'Colle ton texte ici…';
    textarea.setAttribute('aria-label', 'Texte à résumer');
    const result = make('div', 'feature-card');
    result.hidden = true;
    form.append(textarea);
    form.append(makeButton('Résumer le texte', async () => {
      const text = textarea.value.trim();
      if (!text) return;
      result.hidden = false;
      result.textContent = 'Groq résume…';
      try {
        const response = await fetchWithTimeout('https://api.groq.com/openai/v1/chat/completions', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${groqKey}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            model: 'openai/gpt-oss-20b',
            messages: [
              {role: 'system', content: 'Tu résumes en français en 3 à 5 phrases, clairement.'},
              {role: 'user', content: text}
            ],
            temperature: 0.3,
            max_tokens: 300
          })
        });
        if (!response.ok) throw new Error('Groq indisponible');
        const data = await response.json();
        const summary = data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
        result.textContent = summary ? summary.trim() : 'Aucune réponse.';
      } catch (error) {
        result.textContent = 'Groq est indisponible. Réessaie.';
      }
    }));
    content.append(form);
    content.append(result);
  }

  const cameraShapes = {
    cube: (() => {
      const vertices = [
        [-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1],
        [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]
      ];
      const edges = [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]];
      return edges.map(([first, second]) => [vertices[first], vertices[second]]);
    })(),
    pyramid: (() => {
      const vertices = [[-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1], [0, 1.4, 0]];
      const edges = [[0, 1], [1, 2], [2, 3], [3, 0], [0, 4], [1, 4], [2, 4], [3, 4]];
      return edges.map(([first, second]) => [vertices[first], vertices[second]]);
    })(),
    sphere: (() => {
      const segments = [];
      const addCircle = pointAt => {
        let previous = pointAt(0);
        for (let index = 1; index <= 32; index += 1) {
          const current = pointAt(index / 32 * Math.PI * 2);
          segments.push([previous, current]);
          previous = current;
        }
      };
      for (const y of [-0.5, 0, 0.5]) {
        const radius = Math.sqrt(1 - y * y);
        addCircle(angle => [Math.cos(angle) * radius, y, Math.sin(angle) * radius]);
      }
      for (let longitude = 0; longitude < Math.PI * 2; longitude += Math.PI / 3) {
        addCircle(angle => {
          const phi = -Math.PI / 2 + angle;
          return [Math.cos(phi) * Math.cos(longitude), Math.sin(phi), Math.cos(phi) * Math.sin(longitude)];
        });
      }
      return segments;
    })()
  };

  function projectCameraPoint(point, seconds, width, height) {
    const rotationY = seconds * 0.7 + cameraUserRotation;
    const rotationX = 0.35;
    const cosY = Math.cos(rotationY);
    const sinY = Math.sin(rotationY);
    const cosX = Math.cos(rotationX);
    const sinX = Math.sin(rotationX);
    const x = point[0] * cosY - point[2] * sinY;
    const z = point[0] * sinY + point[2] * cosY;
    const y = point[1] * cosX - z * sinX;
    const depth = point[1] * sinX + z * cosX;
    const perspective = 1 / (1 - depth * 0.22);
    const scale = Math.min(width, height) * 0.22 * cameraScale;
    return {x: width / 2 + cameraOffset.x + x * scale * perspective, y: height / 2 + cameraOffset.y + y * scale * perspective};
  }

  function drawCameraObject(time) {
    if (!cameraRunning || !cameraCanvas) return;
    const currentTime = time || 0;
    if (currentTime - lastCameraDraw < 40) {
      cameraAnimation = requestAnimationFrame(drawCameraObject);
      return;
    }
    lastCameraDraw = currentTime;
    const context = cameraCanvas.getContext('2d');
    const width = cameraCanvas.width;
    const height = cameraCanvas.height;
    context.clearRect(0, 0, width, height);
    const seconds = currentTime / 1000;
    const segments = cameraShapes[cameraShape] || cameraShapes.cube;
    context.lineCap = 'round';
    context.strokeStyle = 'rgba(111,211,255,0.85)';
    context.lineWidth = 2;
    context.shadowColor = 'rgba(111,211,255,0.8)';
    context.shadowBlur = 8;
    context.beginPath();
    for (const [start, end] of segments) {
      const first = projectCameraPoint(start, seconds, width, height);
      const second = projectCameraPoint(end, seconds, width, height);
      context.moveTo(first.x, first.y);
      context.lineTo(second.x, second.y);
    }
    context.stroke();
    context.shadowBlur = 0;
    cameraAnimation = requestAnimationFrame(drawCameraObject);
  }

  function stopCamera() {
    cameraRequest += 1;
    cameraRunning = false;
    if (cameraAnimation) {
      if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(cameraAnimation);
      cameraAnimation = null;
    }
    if (cameraStream && cameraStream.getTracks) {
      for (const track of cameraStream.getTracks()) track.stop();
    }
    cameraStream = null;
    lastCameraDraw = -Infinity;
    if (cameraVideo) cameraVideo.srcObject = null;
    cameraOffset = {x: 0, y: 0};
    cameraScale = 1;
    cameraUserRotation = 0;
    cameraPointers.clear();
    cameraGesture = null;
  }

  async function startCamera(status, request, video) {
    if (cameraStream) return;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      status.textContent = 'Caméra non disponible sur ce navigateur.';
      return;
    }
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({video: {facingMode: 'environment'}, audio: false});
    } catch (error) {
      if (request !== cameraRequest) return;
      if (error.name === 'OverconstrainedError') {
        try {
          stream = await navigator.mediaDevices.getUserMedia({video: true, audio: false});
        } catch (fallbackError) {
          status.textContent = 'Caméra indisponible.';
          return;
        }
      } else if (error.name === 'NotAllowedError') {
        status.textContent = 'Autorise la caméra dans ton navigateur.';
        return;
      } else if (error.name === 'NotFoundError') {
        status.textContent = 'Caméra introuvable.';
        return;
      } else {
        status.textContent = 'Caméra indisponible.';
        return;
      }
    }
    if (request !== cameraRequest) {
      if (stream.getTracks) for (const track of stream.getTracks()) track.stop();
      return;
    }
    cameraStream = stream;
    cameraVideo = video;
    video.srcObject = stream;
    try { await video.play(); } catch (error) {}
    if (request !== cameraRequest) {
      stopCamera();
      return;
    }
    cameraRunning = true;
    lastCameraDraw = -Infinity;
    status.textContent = 'Caméra active. La vidéo reste sur ton appareil.';
    drawCameraObject(0);
  }

  function renderCamera(content) {
    content.replaceChildren();
    content.append(make('p', '', 'Active la caméra pour visualiser des objets 3D en direct par-dessus. Glisse avec un doigt pour déplacer, pince avec deux doigts pour zoomer et tourner. La vidéo n’est ni enregistrée ni envoyée.'));
    const stage = make('div', 'camera-stage');
    const video = make('video');
    video.autoplay = true;
    video.playsInline = true;
    video.muted = true;
    video.setAttribute('aria-label', 'Vidéo de la caméra');
    const canvas = make('canvas');
    canvas.width = 640;
    canvas.height = 480;
    canvas.setAttribute('aria-hidden', 'true');
    stage.append(video);
    stage.append(canvas);
    content.append(stage);
    cameraVideo = video;
    cameraCanvas = canvas;
    stage.style.touchAction = 'none';
    const pointers = cameraPointers;
    const distance = (first, second) => Math.hypot(first.x - second.x, first.y - second.y);
    const angle = (first, second) => Math.atan2(second.y - first.y, second.x - first.x);
    const redraw = () => { if (cameraRunning) drawCameraObject(Date.now()); };
    stage.addEventListener('pointerdown', event => {
      if (stage.setPointerCapture) {
        try { stage.setPointerCapture(event.pointerId); } catch (error) {}
      }
      pointers.set(event.pointerId, {x: event.clientX, y: event.clientY});
      if (pointers.size === 1) {
        const [point] = pointers.values();
        cameraGesture = {type: 'drag', startX: point.x, startY: point.y, offsetX: cameraOffset.x, offsetY: cameraOffset.y};
      } else if (pointers.size === 2) {
        const [first, second] = [...pointers.values()];
        cameraGesture = {
          type: 'pinch',
          startDistance: distance(first, second),
          startAngle: angle(first, second),
          startScale: cameraScale,
          startRotation: cameraUserRotation,
          startMidX: (first.x + second.x) / 2,
          startMidY: (first.y + second.y) / 2,
          offsetX: cameraOffset.x,
          offsetY: cameraOffset.y
        };
      }
    });
    stage.addEventListener('pointermove', event => {
      if (!pointers.has(event.pointerId)) return;
      pointers.set(event.pointerId, {x: event.clientX, y: event.clientY});
      const scaleX = stage.clientWidth ? canvas.width / stage.clientWidth : 1;
      const scaleY = stage.clientHeight ? canvas.height / stage.clientHeight : 1;
      if (pointers.size === 1 && cameraGesture && cameraGesture.type === 'drag') {
        const [point] = pointers.values();
        cameraOffset.x = cameraGesture.offsetX + (point.x - cameraGesture.startX) * scaleX;
        cameraOffset.y = cameraGesture.offsetY + (point.y - cameraGesture.startY) * scaleY;
      } else if (pointers.size === 2 && cameraGesture && cameraGesture.type === 'pinch') {
        const [first, second] = [...pointers.values()];
        const currentDistance = distance(first, second);
        const currentAngle = angle(first, second);
        if (cameraGesture.startDistance > 0) cameraScale = Math.min(3, Math.max(0.4, cameraGesture.startScale * currentDistance / cameraGesture.startDistance));
        cameraUserRotation = cameraGesture.startRotation + currentAngle - cameraGesture.startAngle;
        const midX = (first.x + second.x) / 2;
        const midY = (first.y + second.y) / 2;
        cameraOffset.x = cameraGesture.offsetX + (midX - cameraGesture.startMidX) * scaleX;
        cameraOffset.y = cameraGesture.offsetY + (midY - cameraGesture.startMidY) * scaleY;
      }
      redraw();
    });
    const endPointer = event => {
      pointers.delete(event.pointerId);
      if (pointers.size === 1) {
        const [point] = pointers.values();
        cameraGesture = {type: 'drag', startX: point.x, startY: point.y, offsetX: cameraOffset.x, offsetY: cameraOffset.y};
      } else if (pointers.size === 0) {
        cameraGesture = null;
      }
    };
    stage.addEventListener('pointerup', endPointer);
    stage.addEventListener('pointercancel', endPointer);
    const status = make('p', '', 'Caméra hors.');
    const controls = make('div', 'feature-actions');
    controls.append(makeButton('Activer la caméra', () => {
      const request = ++cameraRequest;
      return startCamera(status, request, video);
    }));
    controls.append(makeButton('Arrêter', () => {
      stopCamera();
      status.textContent = 'Caméra arrêtée.';
    }));
    controls.append(makeButton('Recentrer', () => {
      cameraOffset = {x: 0, y: 0};
      cameraScale = 1;
      cameraUserRotation = 0;
      redraw();
    }));
    content.append(controls);
    const select = make('select');
    select.setAttribute('aria-label', 'Objet 3D');
    for (const [value, label] of [['cube', 'Cube'], ['pyramid', 'Pyramide'], ['sphere', 'Sphère']]) {
      const option = make('option', '', label);
      option.value = value;
      select.append(option);
    }
    select.value = cameraShape;
    select.addEventListener('change', () => {
      cameraShape = select.value;
      if (cameraRunning) drawCameraObject(0);
    });
    content.append(select);
    content.append(status);
  }

  async function open(type, context) {
    stopTimers();
    if (type === 'camera') return renderCamera(context.content);
    if (type === 'headset') return renderHeadset(context.content, context);
    if (type === 'messages') return renderMessages(context.content);
    if (type === 'themes') return renderThemes(context.content, context);
    if (type === 'voice') return renderVoiceCommands(context.content);
    if (type === 'news') return renderNews(context.content, context, context.category || 'france');
    if (type === 'games') return renderGames(context.content);
    if (type === 'countdown') return renderCountdown(context.content);
    if (type === 'images') return renderImageSearch(context.content);
    if (type === 'summarize') return renderSummarize(context.content, context.groqKey);
  }

  globalThis.JarvisFeatures = {
    coreThemes,
    fetchWithTimeout,
    fetchJson,
    getCoreTheme: () => coreTheme,
    matchVoiceCommand,
    stopTimers,
    open
  };
})();

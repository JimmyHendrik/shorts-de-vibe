// --- 1. Dados ---
const videoData = window.vibeVideoData;
const demoCommentsData = window.vibeDemoCommentsData;

const INTEREST_GROUPS = {
    'Interesses gerais': ['Investimentos', 'Dividendos', 'Renda fixa', 'Empreendedorismo', 'Tecnologia', 'Esportes', 'Entretenimento', 'Educação'],
    'Esportes & Lazer': ['Futebol', 'Basquete', 'Fórmula 1 e automobilismo', 'Esportes radicais', 'Musculação e fitness', 'Lutas e artes marciais', 'Skate e patins', 'Vôlei', 'Corrida de rua', 'Ciclismo'],
    'Entretenimento & Cultura Pop': ['Música', 'Filmes e séries', 'Animes e mangás', 'Games e eSports', 'Celebridades e fofocas', 'Humor e memes', 'Dança e coreografias', 'Livros e literatura', 'Teatro e artes cênicas', 'Podcasts e talk shows'],
    'Estilo de Vida & Conhecimento': ['Finanças e investimentos', 'Tecnologia e gadgets', 'Ciência e curiosidades', 'Psicologia e autoconhecimento', 'Empreendedorismo', 'Educação e estudos', 'Marketing digital', 'Produtividade', 'Idiomas', 'Criptomoedas e Web3'],
    'Moda, Bem-estar & Casa': ['Viagens e turismo', 'Gastronomia e receitas', 'Moda e tendências', 'Maquiagem e skincare', 'Arquitetura e decoração', 'Sustentabilidade e meio ambiente', 'Pets e animais de estimação', 'Carros e motos', 'Jardinagem e plantas', 'Astrologia e horóscopo'],
    'Criatividade & Inspiração': ['Fotografia e vídeo', 'Design e ilustração', 'Artesanato e DIY', 'Culinária saudável', 'Vlogs do dia a dia', 'Histórias e relatos', 'Moda sustentável', 'Cinema independente', 'Colecionáveis e geek', 'Desenvolvimento pessoal'],
    'Inovação, Carreira & Negócios': ['Inteligência artificial', 'Mercado de trabalho e vagas', 'Liderança e gestão', 'Vendas e negociação', 'Direito e concursos públicos', 'Freelancers e autônomos', 'Startups e inovação', 'Gestão de tempo', 'Oratória e comunicação', 'Sustentabilidade corporativa'],
    'Saúde, Mente & Corpo': ['Saúde e bem-estar', 'Medicina e enfermagem', 'Nutrição e dietas', 'Yoga e meditação', 'Skincare avançado', 'Saúde mental', 'Sono e descanso', 'Terapias alternativas', 'Longevidade e qualidade de vida', 'Primeiros socorros'],
    'Curiosidades, Sociedade & Cultura': ['História e guerras', 'Geografia e geopolítica', 'Filosofia e pensamentos', 'Religiões e espiritualidade', 'Sustentabilidade urbana', 'Arqueologia e mistérios', 'Biografias famosas', 'Linguística e idiomas raros', 'Causas sociais e voluntariado', 'Cultura internacional'],
    'Hobbies, DIY & Coleções': ['Marcenaria e carpintaria', 'Eletrônica e robótica', 'Cerveja artesanal e drinks', 'Churrasco e técnicas de fogo', 'Colecionismo de moedas e selos', 'Restauração de veículos antigos', 'Pesca e esportes náuticos', 'Acampamento e trilhas', 'Puzzles e jogos de tabuleiro', 'Modelismo e drones'],
    'Vida Urbana & Tendências': ['Vida noturna e festas', 'Cafeterias e cafés especiais', 'Arquitetura minimalista', 'Design de interiores', 'Moda streetwear', 'Tênis de coleção', 'Podcasts de true crime', 'Crônicas e poesias urbanas', 'Humor ácido e stand-up', 'Viagens econômicas e mochilão'],
    'Mais para você': ['Notícias e atualidades', 'Relacionamentos', 'Maternidade e família', 'Finanças pessoais', 'Receitas rápidas', 'Decoração sustentável', 'Fotografia mobile', 'Comunidades e voluntariado'],
};

let commentsData = [];
const velocidade = window.VibeVelocidade;
let profileTargetIsPrivate = false;
let commentReplyTarget = null;
let commentsRequestId = 0;
// Mantém o host da página para que a API use o mesmo endereço de loopback ou da rede.
const DEFAULT_API_BASE_URL = window.location.protocol === 'https:'
    ? new URL('/api', window.location.origin).toString()
    : `http://${window.location.hostname === '::1' ? '[::1]' : window.location.hostname}:8000/api`;
const FEED_PAGE_SIZE = 8;
const API_BASE_URL = (document.body.dataset.apiBaseUrl || DEFAULT_API_BASE_URL).replace(/\/+$/, '');
const useDemoFallback = document.body.dataset.demoFallback === 'true';

let feedVideos = [];
let nextFeedUrl = null;
let isLoadingFeed = false;
let isUsingDemoFeed = false;
let feedMode = 'discover';
let activeVideoId = null;
let activeVideoElement = null;
const resetSpeedByVideo = new WeakMap();
let detailVideoItems = [];
let detailVideoIndex = 0;
const viewedVideoIds = new Set();
const SAVED_VIDEOS_STORAGE_KEY = 'vibe_saved_videos_v1';
const DIRECT_MESSAGES_STORAGE_KEY = 'vibe_direct_messages_v1';
const VIDEO_DRAFT_DB_NAME = 'vibe-video-drafts';
let localDraftObjectUrls = [];
let authToken = sessionStorage.getItem('vibe_auth_token');
let authenticatedUser = null;
let authMode = 'login';
let legalSetupPending = false;
let googleSetupToken = null;
let deepLinkHandled = false;
let reportTarget = null;
const { apiUrl, apiRequest, getApiErrorMessage } = window.VibeApiClient({
    baseUrl: API_BASE_URL,
    getToken: () => authToken,
    getUserId: () => authenticatedUser?.id ?? null,
});
const { fetchFeedPage, normalizeApiVideo } = window.VibeFeedClient({
    baseUrl: API_BASE_URL,
    pageSize: FEED_PAGE_SIZE,
    getToken: () => authToken,
});
const { formatCount, formatTime, safeMediaUrl, createIcon, createSidebarAction } = window.VibeUiHelpers;
const {
    getPlayIcon,
    getProgressBar,
    getProgressFill,
    getProgressRange,
    bindProgressAnimation,
    getProgressTime,
    setPlayIconState,
    atualizarBarraProgresso,
} = window.VibeVideoUi(formatTime);

function readSavedVideoStore() {
    try {
        const store = JSON.parse(localStorage.getItem(SAVED_VIDEOS_STORAGE_KEY) || '{}');
        return store && typeof store === 'object' && store.users && typeof store.users === 'object'
            ? store
            : { version: 1, users: {} };
    } catch {
        return { version: 1, users: {} };
    }
}

function getSavedVideoBucket(userId = authenticatedUser?.id) {
    if (userId === null || userId === undefined) return null;
    const bucket = readSavedVideoStore().users[String(userId)];
    if (!bucket || typeof bucket !== 'object') return { knownIds: [], videos: [] };
    return {
        knownIds: Array.isArray(bucket.knownIds) ? bucket.knownIds.map(String) : [],
        videos: Array.isArray(bucket.videos) ? bucket.videos : [],
    };
}

function getLocalSavedVideoState(videoId) {
    const bucket = getSavedVideoBucket();
    if (!bucket) return null;
    const id = String(videoId);
    if (!bucket.knownIds.includes(id)) return null;
    return bucket.videos.some(video => String(video.id) === id);
}

function storeSavedVideoState(video, isSaved, userId = authenticatedUser?.id) {
    if (!video?.id || userId === null || userId === undefined) return false;
    try {
        const store = readSavedVideoStore();
        const userKey = String(userId);
        const bucket = getSavedVideoBucket(userId) || { knownIds: [], videos: [] };
        const videoId = String(video.id);
        const knownIds = new Set([...bucket.knownIds, videoId]);
        const videos = bucket.videos.filter(item => String(item.id) !== videoId);
        if (isSaved) {
            videos.push({
                id: video.id,
                src: video.src || video.video_url || '',
                video_url: video.video_url || video.src || '',
                thumbnail_url: video.thumbnail_url || '',
                description: video.description || '',
                view_count: Number(video.view_count) || 0,
                likes_count: Number(video.likes_count ?? video.likes) || 0,
                comments_count: Number(video.comments_count ?? video.comments) || 0,
                duration_seconds: Number(video.duration_seconds) || 0,
                visibility: video.visibility || 'public',
                isFavorite: true,
            });
        }
        store.version = 1;
        store.users[userKey] = { knownIds: [...knownIds], videos };
        localStorage.setItem(SAVED_VIDEOS_STORAGE_KEY, JSON.stringify(store));
        return true;
    } catch {
        return false;
    }
}

function mergeLocalSavedVideos(serverVideos = []) {
    const bucket = getSavedVideoBucket();
    if (!bucket) return serverVideos;
    const savedIds = new Set(bucket.videos.map(video => String(video.id)));
    const knownIds = new Set(bucket.knownIds);
    const merged = serverVideos.filter(video => !knownIds.has(String(video.id)) || savedIds.has(String(video.id)));
    const displayedIds = new Set(merged.map(video => String(video.id)));
    bucket.videos.forEach(video => {
        if (!displayedIds.has(String(video.id))) merged.push(video);
    });
    return merged;
}

function isOptionalIntegrationError(error) {
    return [404, 405, 500, 501].includes(Number(error?.status)) || error?.status === undefined;
}

function readLocalDirectMessages() {
    try {
        const store = JSON.parse(localStorage.getItem(DIRECT_MESSAGES_STORAGE_KEY) || '{}');
        return store && typeof store === 'object' && store.users && typeof store.users === 'object'
            ? store
            : { version: 1, users: {} };
    } catch {
        return { version: 1, users: {} };
    }
}

function getLocalDirectMessageThread(recipientId) {
    if (!authenticatedUser) return [];
    const store = readLocalDirectMessages();
    const userThreads = store.users[String(authenticatedUser.id)] || {};
    const thread = userThreads[String(recipientId)];
    return Array.isArray(thread) ? thread : [];
}

function saveLocalDirectMessage(recipientId, message) {
    if (!authenticatedUser) return false;
    try {
        const store = readLocalDirectMessages();
        const userId = String(authenticatedUser.id);
        const recipientKey = String(recipientId);
        const userThreads = store.users[userId] || {};
        userThreads[recipientKey] = [...(Array.isArray(userThreads[recipientKey]) ? userThreads[recipientKey] : []), message].slice(-500);
        store.version = 1;
        store.users[userId] = userThreads;
        localStorage.setItem(DIRECT_MESSAGES_STORAGE_KEY, JSON.stringify(store));
        return true;
    } catch {
        return false;
    }
}

function openVideoDraftDatabase() {
    return new Promise((resolve, reject) => {
        const request = indexedDB.open(VIDEO_DRAFT_DB_NAME, 1);
        request.onupgradeneeded = () => {
            if (!request.result.objectStoreNames.contains('drafts')) {
                request.result.createObjectStore('drafts', { keyPath: 'id' });
            }
        };
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error || new Error('Não foi possível abrir os rascunhos.'));
    });
}

async function saveLocalVideoDraft(file, metadata) {
    const database = await openVideoDraftDatabase();
    const id = crypto.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`;
    await new Promise((resolve, reject) => {
        const transaction = database.transaction('drafts', 'readwrite');
        transaction.objectStore('drafts').put({
            id,
            owner_id: String(authenticatedUser.id),
            file,
            file_name: file.name,
            content_type: file.type,
            metadata,
            created_at: new Date().toISOString(),
        });
        transaction.oncomplete = resolve;
        transaction.onerror = () => reject(transaction.error || new Error('Não foi possível salvar o rascunho.'));
    });
    database.close();
}

async function getLocalVideoDrafts() {
    const database = await openVideoDraftDatabase();
    const drafts = await new Promise((resolve, reject) => {
        const request = database.transaction('drafts', 'readonly').objectStore('drafts').getAll();
        request.onsuccess = () => resolve(request.result || []);
        request.onerror = () => reject(request.error || new Error('Não foi possível carregar os rascunhos.'));
    });
    database.close();
    return drafts.filter(draft => draft.owner_id === String(authenticatedUser?.id));
}

async function deleteLocalVideoDraft(id) {
    const database = await openVideoDraftDatabase();
    await new Promise((resolve, reject) => {
        const transaction = database.transaction('drafts', 'readwrite');
        transaction.objectStore('drafts').delete(id);
        transaction.oncomplete = resolve;
        transaction.onerror = () => reject(transaction.error || new Error('Não foi possível excluir o rascunho.'));
    });
    database.close();
}

// --- 2. Renderização ---

if ('serviceWorker' in navigator && window.location.protocol !== 'file:') {
    window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).catch(() => {}), { once: true });
}

function createVideoElement(data) {
    const videoContainer = document.createElement('article');
    videoContainer.className = 'video-container';

    const video = document.createElement('video');
    video.src = safeMediaUrl(data.src);
    video.poster = safeMediaUrl(data.thumbnail_url);
    video.loop = true;
    video.playsInline = true;
    video.muted = true;
    video.preload = 'metadata';
    video.dataset.videoId = String(data.id ?? '');
    video.dataset.authorId = String(data.authorId ?? '');
    video.dataset.isDemo = String(data.isDemo === true);
    video.dataset.allowComments = String(data.allowComments !== false);
    video.setAttribute('aria-label', `Vídeo de ${data.user || 'Vibe'}`);
    const ajustarFaixaDoVideo = () => {
        if (!videoContainer.classList.contains('landscape-video-container')) {
            videoContainer.style.removeProperty('--media-offset-bottom');
            return;
        }
        const containerRect = videoContainer.getBoundingClientRect();
        const mediaRect = video.getBoundingClientRect();
        const offsetBottom = Math.max(0, containerRect.bottom - mediaRect.bottom);
        videoContainer.style.setProperty('--media-offset-bottom', `${offsetBottom}px`);
    };

    video.addEventListener('loadedmetadata', () => {
        const ratio = video.videoWidth > 0 && video.videoHeight > 0
            ? video.videoWidth / video.videoHeight
            : 1;
        const isLandscape = ratio >= 1.35;
        videoContainer.classList.toggle('landscape-video-container', isLandscape);
        videoContainer.classList.toggle('portrait-video-container', !isLandscape);
        if (isLandscape) {
            requestAnimationFrame(ajustarFaixaDoVideo);
        } else {
            videoContainer.style.removeProperty('--media-offset-bottom');
        }
    });
    video.addEventListener('error', () => marcarVideoIndisponivel(video));

    const progressBar = document.createElement('div');
    progressBar.className = 'progress-bar';
    progressBar.setAttribute('aria-label', 'Progresso do vídeo');

    const progress = document.createElement('div');
    progress.className = 'progress';

    const progressTime = document.createElement('div');
    progressTime.className = 'progress-time';
    progressTime.textContent = '00:00 / 00:00';
    const progressThumb = document.createElement('span');
    progressThumb.className = 'progress-thumb';
    progressThumb.setAttribute('aria-hidden', 'true');
    progressBar.append(progress, progressThumb);

    const videoInfo = document.createElement('div');
    videoInfo.className = 'video-info';
    const videoUser = document.createElement('div');
    videoUser.className = 'video-user';
    const user = document.createElement('h3');
    user.textContent = data.user || '@vibe';
    user.dataset.userId = String(data.authorId || '');
    user.classList.toggle('profile-link', Boolean(data.authorId));
    if (data.authorId && !data.isDemo) {
        const follow = document.createElement('button');
        follow.type = 'button';
        follow.className = 'video-follow';
        follow.dataset.userId = String(data.authorId);
        follow.dataset.privateAccount = data.authorIsPrivate ? 'true' : 'false';
        follow.textContent = data.isFollowing ? 'Seguindo' : 'Seguir';
        follow.setAttribute('aria-label', `${data.isFollowing ? 'Deixar de seguir' : 'Seguir'} ${data.user || 'usuário'}`);
        videoUser.append(user, follow);
    } else {
        videoUser.appendChild(user);
    }
    const description = document.createElement('p');
    renderizarTextoComHashtags(description, data.description || '');
    videoUser.appendChild(description);
    const views = document.createElement('small');
    views.className = 'video-views';
    views.textContent = `${formatCount(data.view_count)} visualizações`;
    videoUser.appendChild(views);
    if (data.location) {
        const location = document.createElement('a');
        location.className = 'video-location';
        location.href = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(data.location)}`;
        location.target = '_blank';
        location.rel = 'noopener noreferrer';
        location.textContent = `📍 ${data.location}`;
        videoUser.appendChild(location);
    }
    videoInfo.appendChild(videoUser);

    const playIcon = document.createElement('div');
    playIcon.className = 'play-icon active';
    playIcon.setAttribute('aria-hidden', 'true');
    playIcon.appendChild(createIcon('ri-play-fill'));

    const speedIndicator = document.createElement('div');
    speedIndicator.className = 'speed-indicator';
    speedIndicator.setAttribute('aria-hidden', 'true');
    speedIndicator.textContent = '2x';

    const sidebar = document.createElement('div');
    sidebar.className = 'video-sidebar';
    const localSavedState = getLocalSavedVideoState(data.id);
    const isFavorite = localSavedState === null ? Boolean(data.isFavorite) : localSavedState;
    const favoritesCount = localSavedState === null
        ? Number(data.favorites) || 0
        : Math.max(0, (Number(data.favorites) || 0) + Number(isFavorite) - Number(Boolean(data.isFavorite)));
    sidebar.append(
        createSidebarAction('like', 'ri-poker-hearts-fill', data.likes, 'Curtir vídeo', data.isLiked),
        createSidebarAction('comment', 'ri-chat-1-fill', data.comments, 'Abrir comentários'),
        createSidebarAction('favorite', 'ri-bookmark-fill', favoritesCount, isFavorite ? 'Remover dos favoritos' : 'Salvar vídeo', isFavorite),
        createSidebarAction('share', 'ri-share-forward-fill', data.shares, 'Compartilhar vídeo'),
        createSidebarAction('more', 'ri-more-2-fill', null, 'Mais opções do vídeo'),
    );

    videoContainer.append(video, progressBar, progressTime, videoInfo, playIcon, speedIndicator, sidebar);
    return videoContainer;
}

function renderizarTextoComHashtags(element, text) {
    element.replaceChildren();
    const parts = String(text).split(/(#[\p{L}\p{N}_-]+)/gu);
    parts.forEach(part => {
        if (/^#[\p{L}\p{N}_-]+$/u.test(part)) {
            const link = document.createElement('button');
            link.type = 'button';
            link.className = 'hashtag-link';
            link.textContent = part;
            link.setAttribute('aria-label', `Ver vídeos da hashtag ${part}`);
            link.addEventListener('click', event => {
                event.preventDefault();
                event.stopPropagation();
                abrirHashtag(part);
            });
            element.appendChild(link);
        } else if (part) {
            element.appendChild(document.createTextNode(part));
        }
    });
}

function renderVideos(videosToRender, append = false) {
    if (!append) container.replaceChildren();

    const fragment = document.createDocumentFragment();
    videosToRender.forEach(data => fragment.appendChild(createVideoElement(data)));
    container.appendChild(fragment);
}

function renderComments() {
    commentsList.replaceChildren();

    [...commentsData]
        .sort((first, second) => Number(Boolean(second.isPinned)) - Number(Boolean(first.isPinned)))
        .forEach(comment => {
        const commentItem = document.createElement('article');
        commentItem.className = 'comment-item';
        commentItem.classList.toggle('is-pinned', Boolean(comment.isPinned));
        commentItem.classList.toggle('is-pending', Boolean(comment.pending));
        commentItem.classList.toggle('is-failed', Boolean(comment.failed));

        const avatar = document.createElement('img');
        avatar.src = safeMediaUrl(comment.avatar) || 'img/vibe-mark.png';
        avatar.alt = `Avatar de ${comment.user}`;

        const content = document.createElement('div');
        content.className = 'comment-content';
        const user = document.createElement('h4');
        user.textContent = comment.user;
        const meta = document.createElement('div');
        meta.className = 'comment-meta';
        meta.appendChild(user);
        const commentTime = formatCommentTime(comment.createdAt);
        if (commentTime) {
            const time = document.createElement('time');
            time.className = 'comment-time';
            time.dateTime = comment.createdAt;
            time.textContent = commentTime;
            meta.appendChild(time);
        }
        if (comment.isPinned) {
            const pinnedLabel = document.createElement('span');
            pinnedLabel.className = 'comment-pinned-label';
            pinnedLabel.textContent = 'Fixado';
            meta.appendChild(pinnedLabel);
        }
        if (comment.pending || comment.failed) {
            const statusLabel = document.createElement('span');
            statusLabel.className = comment.failed ? 'comment-send-status is-failed' : 'comment-send-status';
            statusLabel.textContent = comment.failed ? 'Não enviado' : 'Enviando…';
            meta.appendChild(statusLabel);
        }
        const text = document.createElement('p');
        text.textContent = comment.text;
        content.append(meta, text);

        const actions = document.createElement('div');
        actions.className = 'comment-actions';
        const reaction = document.createElement('div');
        reaction.className = 'comment-reaction';
        reaction.setAttribute('aria-label', `${comment.likesCount || 0} curtidas`);
        const reactionIcon = document.createElement('i');
        reactionIcon.className = 'ri-heart-line';
        reactionIcon.setAttribute('aria-hidden', 'true');
        const reactionCount = document.createElement('span');
        reactionCount.textContent = String(comment.likesCount || 0);
        reaction.append(reactionIcon, reactionCount);

        const replies = document.createElement('div');
        replies.className = 'comment-replies';
        replies.hidden = true;
        if (comment.repliesCount > 0) {
            const viewReplies = document.createElement('button');
            viewReplies.type = 'button';
            viewReplies.textContent = `Ver ${comment.repliesCount} resposta${comment.repliesCount === 1 ? '' : 's'}`;
            viewReplies.addEventListener('click', () => void carregarRespostas(comment, replies, viewReplies));
            actions.appendChild(viewReplies);
        }
        if (comment.failed) {
            const retry = document.createElement('button');
            retry.type = 'button';
            retry.className = 'comment-retry';
            retry.textContent = 'Tentar de novo';
            retry.addEventListener('click', () => void reenviarComentario(comment));
            const discard = document.createElement('button');
            discard.type = 'button';
            discard.textContent = 'Excluir';
            discard.addEventListener('click', () => descartarComentario(comment));
            actions.append(retry, discard);
            content.append(actions, replies);
            commentItem.append(avatar, content, reaction);
            commentsList.appendChild(commentItem);
            return;
        }
        if (comment.pending) {
            content.append(replies);
            commentItem.append(avatar, content, reaction);
            commentsList.appendChild(commentItem);
            return;
        }
        const reply = document.createElement('button');
        reply.type = 'button';
        reply.textContent = comment.repliesCount ? `Responder (${comment.repliesCount})` : 'Responder';
        reply.addEventListener('click', () => {
            commentReplyTarget = comment.id;
            commentInput.placeholder = `Responder a ${comment.user}`;
            commentInput.focus();
        });
        actions.appendChild(reply);

        const isCommentAuthor = comentarioPertenceAoUsuario(comment);
        const isVideoOwner = usuarioEhDonoDoVideo();
        const menu = document.createElement('div');
        menu.className = 'comment-menu';
        const menuTrigger = document.createElement('button');
        menuTrigger.type = 'button';
        menuTrigger.className = 'comment-menu-trigger';
        menuTrigger.setAttribute('aria-label', 'Mais ações do comentário');
        menuTrigger.setAttribute('aria-haspopup', 'menu');
        menuTrigger.setAttribute('aria-expanded', 'false');
        menuTrigger.append(createIcon('ri-more-2-fill'), document.createTextNode(' Mais'));
        const menuItems = document.createElement('div');
        menuItems.className = 'comment-menu-items';
        menuItems.setAttribute('role', 'menu');
        menuItems.hidden = true;
        const addMenuItem = (label, action, dangerous = false) => {
            const item = document.createElement('button');
            item.type = 'button';
            item.className = dangerous ? 'comment-menu-item is-danger' : 'comment-menu-item';
            item.setAttribute('role', 'menuitem');
            item.textContent = label;
            item.addEventListener('click', () => {
                fecharMenusComentario();
                void action();
            });
            menuItems.appendChild(item);
        };
        addMenuItem('Copiar texto', () => copiarTextoComentario(comment));
        if (isVideoOwner && !comment.parentId) {
            addMenuItem(
                comment.isPinned ? 'Desafixar comentário' : 'Fixar comentário',
                () => alternarComentarioFixado(comment),
            );
        }
        if (isCommentAuthor) {
            addMenuItem('Editar', () => editarComentario(comment));
        }
        if (isCommentAuthor || isVideoOwner) {
            addMenuItem('Excluir', () => excluirComentario(comment), true);
        }
        if (!isCommentAuthor) {
            addMenuItem('Denunciar', () => denunciarComentario(comment), true);
        }
        menuTrigger.addEventListener('click', event => {
            event.stopPropagation();
            const shouldOpen = menuItems.hidden;
            fecharMenusComentario();
            menuItems.hidden = !shouldOpen;
            menuTrigger.setAttribute('aria-expanded', String(shouldOpen));
        });
        menu.append(menuTrigger, menuItems);
        actions.appendChild(menu);

        content.append(actions, replies);

        commentItem.append(avatar, content, reaction);
        commentsList.appendChild(commentItem);
    });
}

function fecharMenusComentario() {
    commentsList.querySelectorAll('.comment-menu-items').forEach(menu => {
        menu.hidden = true;
        menu.parentElement?.querySelector('.comment-menu-trigger')?.setAttribute('aria-expanded', 'false');
    });
}

async function copiarTextoComentario(comment) {
    try {
        if (!navigator.clipboard?.writeText) throw new Error('A cópia não está disponível neste navegador.');
        await navigator.clipboard.writeText(comment.text);
        setFeedStatus('Comentário copiado.', { visible: true });
    } catch (error) {
        setFeedStatus(error.message || 'Não foi possível copiar o comentário.', { visible: true });
    }
}

async function alternarComentarioFixado(comment) {
    if (!usuarioEhDonoDoVideo()) return;

    if (activeVideoElement?.dataset.isDemo === 'true') {
        const wasPinned = Boolean(comment.isPinned);
        commentsData.forEach(item => { item.isPinned = false; });
        const target = commentsData.find(item => String(item.id) === String(comment.id));
        if (target) target.isPinned = !wasPinned;
        salvarComentariosDemo(
            activeVideoElement.dataset.videoId || activeVideoElement.currentSrc || activeVideoElement.src,
            commentsData,
        );
        renderComments();
        setFeedStatus(wasPinned ? 'Comentário desafixado.' : 'Comentário fixado.', { visible: true });
        return;
    }

    try {
        const payload = await apiRequest(`/comments/${comment.id}/pin`, { method: 'PATCH' });
        const updatedComment = normalizeApiComment(payload.data);
        commentsData = commentsData.map(item => String(item.id) === String(comment.id)
            ? updatedComment
            : { ...item, isPinned: false });
        renderComments();
        setFeedStatus(updatedComment.isPinned ? 'Comentário fixado.' : 'Comentário desafixado.', { visible: true });
    } catch (error) {
        setFeedStatus(error.message || 'Não foi possível atualizar o comentário fixado.', { visible: true });
    }
}

async function denunciarComentario(comment) {
    if (!authenticatedUser) {
        solicitarAutenticacao('Entre para denunciar um comentário.');
        return;
    }
    if (activeVideoElement?.dataset.isDemo === 'true') {
        setFeedStatus('Não é possível denunciar comentários de demonstração.', { visible: true });
        return;
    }

    abrirDenuncia('comment', comment.id);
}

// --- 3. Seleção dos elementos ---
const container = document.querySelector('.videos-container');
const commentsModal = document.querySelector('.comments-modal');
const commentsContent = document.querySelector('.comments-content');
const videoDetailOverlay = document.getElementById('video-detail-overlay');
const videoDetailContent = document.getElementById('video-detail-content');
const videoDetailClose = document.getElementById('video-detail-close');
const videoDetailPrevious = document.getElementById('video-detail-previous');
const videoDetailNext = document.getElementById('video-detail-next');
const commentsList = document.querySelector('.comments-list');
const closeComments = document.querySelector('.close-comments');
const commentInput = document.querySelector('.comment-input input');
const sendComment = document.querySelector('.comment-send-button');
const commentComposer = document.querySelector('.comment-composer');
const commentEmojiButton = document.querySelector('.comment-emoji-button');
const commentEmojiPicker = document.querySelector('.comment-emoji-picker');
const btnInicio = document.getElementById('btnInicio');
const btnDiscover = document.getElementById('btnDiscover');
const btnProfile = document.getElementById('btnProfile');
const profileNavAvatar = document.getElementById('profile-nav-avatar');
const btnUpload = document.getElementById('btnUpload');
const btnInbox = document.getElementById('btnInbox');
const videoFileInput = document.getElementById('video-file-input');
const publishModal = document.getElementById('publish-modal');
const publishContent = document.querySelector('.publish-content');
const closePublish = document.querySelector('.close-publish');
const publishFile = document.getElementById('publish-file');
const publishRecord = document.getElementById('publish-record');
const publishStop = document.getElementById('publish-stop');
const publishPreview = document.getElementById('publish-preview');
const publishStatus = document.getElementById('publish-status');
const publishActions = document.querySelector('.publish-actions');
const publishEditor = document.getElementById('publish-editor');
const publishDetailPreview = document.getElementById('publish-detail-preview');
const publishCoverCanvas = document.getElementById('publish-cover-canvas');
const publishCoverRange = document.getElementById('publish-cover-range');
const publishTrimStart = document.getElementById('publish-trim-start');
const publishTrimEnd = document.getElementById('publish-trim-end');
const publishTrimTime = document.getElementById('publish-trim-time');
const publishTrimVideo = document.getElementById('publish-trim-video');
const publishTrimTimeline = document.getElementById('publish-trim-timeline');
const publishTrimStrip = document.getElementById('publish-trim-strip');
const publishTrimSelection = document.getElementById('publish-trim-selection');
const publishTrimStartRange = document.getElementById('publish-trim-start-range');
const publishTrimEndRange = document.getElementById('publish-trim-end-range');
const publishDescription = document.getElementById('publish-description');
const publishDescriptionCount = document.getElementById('publish-description-count');
const publishLocation = document.getElementById('publish-location');
const publishVisibility = document.getElementById('publish-visibility');
const publishSchedule = document.getElementById('publish-schedule');
const publishAllowComments = document.getElementById('publish-allow-comments');
const publishAllowReuse = document.getElementById('publish-allow-reuse');
const publishAiGenerated = document.getElementById('publish-ai-generated');
const publishAgeRestricted = document.getElementById('publish-age-restricted');
const publishHighQuality = document.getElementById('publish-high-quality');
const publishBack = document.getElementById('publish-back');
const publishSubmit = document.getElementById('publish-submit');
const publishSaveDraft = document.getElementById('publish-save-draft');
const publishProgress = document.getElementById('publish-progress');
const publishProgressCircle = document.getElementById('publish-progress-circle');
const publishProgressValue = document.getElementById('publish-progress-value');
const publishProgressLabel = document.getElementById('publish-progress-label');
const publishDropzone = document.getElementById('publish-dropzone');
const publishBtnHashtag = document.getElementById('publish-btn-hashtag');
const publishBtnMention = document.getElementById('publish-btn-mention');
const welcomeGate = document.getElementById('welcome-gate');
const welcomeLogin = document.getElementById('welcome-login');
const welcomeVisitor = document.getElementById('welcome-visitor');
const headerItems = document.querySelectorAll('.header-item');
const btnFollowing = document.getElementById('btnFollowing');
const btnSearch = document.getElementById('btnSearch');
const searchToolbar = document.getElementById('search-toolbar');
const searchForm = document.getElementById('search-form');
const searchInput = document.getElementById('search-input');
const searchClose = document.getElementById('search-close');
const searchStatus = document.getElementById('search-status');
const searchRecentList = document.getElementById('search-recent-list');
const searchSort = document.getElementById('search-sort');
const searchPage = document.getElementById('search-page');
const searchResultsGrid = document.getElementById('search-results-grid');
const discoverSuggestions = document.getElementById('discover-suggestions');
const discoverSuggestionsList = document.getElementById('discover-suggestions-list');
const discoverSuggestionsRefresh = document.getElementById('discover-suggestions-refresh');
const feedStatus = document.getElementById('feed-status');
const feedNotice = document.getElementById('feed-notice');
const feedNoticeText = document.getElementById('feed-notice-text');
const dismissFeedNotice = document.getElementById('dismiss-feed-notice');
const retryFeed = document.getElementById('retry-feed');
const audioUnlockButton = document.getElementById('audio-unlock');
const audioControl = document.getElementById('audio-control');
const audioIcon = document.getElementById('audio-icon');
const volumeRange = document.getElementById('volume-range');
const commentsNotice = document.getElementById('comments-notice');
const videoOptionsModal = document.getElementById('video-options-modal');
const closeVideoOptions = document.querySelector('.close-video-options');
let optionsVideo = null;
let playlistVideoTarget = null;
const commentsTitle = document.getElementById('comments-title');
const authModal = document.getElementById('auth-modal');
const authForm = document.getElementById('auth-form');
const authTitle = document.getElementById('auth-title');
const authError = document.getElementById('auth-error');
const authSubmit = document.getElementById('auth-submit');
const authForgot = document.getElementById('auth-forgot');
const authResendVerification = document.getElementById('auth-resend-verification');
const authContinueReset = document.getElementById('auth-continue-reset');
const authRights = document.getElementById('auth-rights');
const accountFlowModal = document.getElementById('account-flow-modal');
let pendingResetToken = null;
let pendingResetEmail = null;
const authToggle = document.getElementById('auth-toggle');
const authGoogleBtn = document.getElementById('auth-google-btn');
const authBirthDate = document.getElementById('auth-birth-date');
const authTermsAccepted = document.getElementById('auth-terms-accepted');
const cookieConsent = document.getElementById('cookie-consent');
const reportModal = document.getElementById('report-modal');
const reportForm = document.getElementById('report-form');
const reportError = document.getElementById('report-error');
const inboxMessagesList = document.getElementById('inbox-messages-list');
const inboxNotificationsTab = document.getElementById('inbox-tab-notifications');
const inboxMessagesTab = document.getElementById('inbox-tab-messages');
const closeAuth = document.querySelector('.close-auth');
const authAccount = document.getElementById('auth-account');
const authUserName = document.getElementById('auth-user-name');
const logoutButton = document.getElementById('logout-button');

document.querySelectorAll('[data-password-toggle]').forEach(button => {
    button.addEventListener('click', () => {
        const input = document.getElementById(button.dataset.passwordToggle);
        if (!input) return;
        const visible = input.type === 'text';
        input.type = visible ? 'password' : 'text';
        button.setAttribute('aria-pressed', String(!visible));
        button.setAttribute('aria-label', visible ? 'Mostrar senha' : 'Ocultar senha');
        const icon = button.querySelector('i');
        icon?.classList.toggle('ri-eye-line', visible);
        icon?.classList.toggle('ri-eye-off-line', !visible);
    });
});
const profileModal = document.getElementById('profile-modal');
const closeProfile = document.querySelector('.close-profile');
const profileAvatar = document.getElementById('profile-avatar');
const editProfileAvatar = document.getElementById('editProfileAvatarImg');
const profileCover = document.getElementById('profile-cover');
const profileAvatarUpload = document.getElementById('profile-avatar-upload');
const profileImageInput = document.getElementById('profile-image-input');
const profileCoverUpload = document.getElementById('profile-cover-upload');
const profileBack = document.getElementById('profile-back');
const profileImageViewer = document.getElementById('profile-image-viewer');
const profileImageViewerMedia = document.getElementById('profile-image-viewer-media');
const profileImageViewerTitle = document.getElementById('profile-image-viewer-title');
const profileImageViewerClose = document.getElementById('profile-image-viewer-close');
const profileImageViewerChange = document.getElementById('profile-image-viewer-change');
const profileTitle = document.getElementById('profile-title');
const profileName = document.getElementById('profile-name');
const profileUsername = document.getElementById('profile-username');
const profileBio = document.getElementById('profile-bio');
const profileVideoCount = document.getElementById('profile-video-count');
const profileViewCount = document.getElementById('profile-view-count');
const profileFollowerCount = document.getElementById('profile-follower-count');
const profileFollowingCount = document.getElementById('profile-following-count');
const profileVideos = document.getElementById('profile-videos');
const profileVideoViewer = document.getElementById('profile-video-viewer');
const profileVideoViewerMedia = document.getElementById('profile-video-viewer-media');
const profileVideoViewerClose = document.getElementById('profile-video-viewer-close');
const profileVideosTitle = document.querySelector('.profile-videos-title');
const profileEdit = document.getElementById('profile-edit');
const profileFollow = document.getElementById('profile-follow');
const profileMessageButton = document.getElementById('profileMessageBtn');
const profileShare = document.getElementById('profile-share');
const profilePlaylists = document.getElementById('profile-playlists');
const profileHiddenUsers = document.getElementById('profile-hidden-users');
const profileLogout = document.getElementById('profile-logout');
const profileSettings = document.getElementById('profile-settings');
const profileSettingsMenu = document.getElementById('profile-settings-menu');
const profileForm = document.getElementById('profile-form');
const profileError = document.getElementById('profile-error');
const profileAnalytics = document.getElementById('profile-analytics');
const profileAnalyticsToggle = document.getElementById('profile-analytics-toggle');
const profileAnalyticsGrid = document.getElementById('profile-analytics-grid');
const profileStatLikes = document.getElementById('profile-stat-likes');
const profileStatComments = document.getElementById('profile-stat-comments');
const profileStatShares = document.getElementById('profile-stat-shares');
const profileStatAverageViews = document.getElementById('profile-stat-average-views');
const peopleModal = document.getElementById('people-modal');
const peopleList = document.getElementById('people-list');
const peopleTitle = document.getElementById('people-title');
const playlistsModal = document.getElementById('playlists-modal');
const playlistsList = document.getElementById('playlists-list');
const playlistForm = document.getElementById('playlist-form');
const cropModal = document.getElementById('crop-modal');
const cropTitle = document.getElementById('crop-title');
const cropHelp = document.querySelector('.crop-help');
const cropImage = document.getElementById('crop-image');
const cropPreview = document.querySelector('.crop-preview');
const cropX = document.getElementById('crop-x');
const cropY = document.getElementById('crop-y');
const cropZoom = document.getElementById('crop-zoom');
const confirmCrop = document.getElementById('confirm-crop');
let cropObjectUrl = null;
let cropFile = null;
let cropImageType = 'cover';
let cropDragging = false;
let cropDragStart = null;
const notificationsModal = document.getElementById('notifications-modal');
const notificationsList = document.getElementById('notifications-list');
const notificationBadges = document.querySelectorAll('.notification-badge');
const closeNotifications = document.querySelector('.close-notifications');
const notificationTabAll = document.getElementById('notifications-tab-all');
const notificationTabMentions = document.getElementById('notifications-tab-mentions');
const notificationTabHistory = document.getElementById('notifications-tab-history');
const notificationTabModeration = document.getElementById('notifications-tab-moderation');
const profileTabs = document.querySelectorAll('.profile-tab');
const interestsModal = document.getElementById('interests-modal');
const interestOptions = document.getElementById('interest-options');
const saveInterestsButton = document.getElementById('save-interests');
const skipInterestsButton = document.getElementById('skip-interests');
const interestsError = document.getElementById('interests-error');
const legalModal = document.getElementById('legal-modal');
const legalTitle = document.getElementById('legal-title');
const legalContent = document.getElementById('legal-content');
const directMessagesModal = document.getElementById('directMessagesModal');
const directMessagesTitle = document.getElementById('directMessagesTitle');
const directMessagesStatus = document.getElementById('directMessagesStatus');
const directMessagesList = document.getElementById('directMessagesList');
const directMessageForm = document.getElementById('directMessageForm');
const directMessageInput = document.getElementById('directMessageInput');
const directMessageSend = document.getElementById('directMessageSend');

window.addEventListener('offline', () => setFeedStatus('Você está sem conexão. As ações serão sincronizadas quando a internet voltar.', { visible: true }));
window.addEventListener('online', () => setFeedStatus('Conexão restaurada. Sincronizando ações pendentes…'));
window.addEventListener('vibe:offline-queued', event => setFeedStatus(`${event.detail?.count || 1} ação(ões) aguardando sincronização.`, { visible: true }));
window.addEventListener('vibe:offline-sync', event => {
    const pending = Number(event.detail?.pending || 0);
    setFeedStatus(pending ? `${pending} ação(ões) ainda aguardam sincronização.` : 'Ações sincronizadas com sucesso.');
});

let videos = null;
let audioUnlocked = false;
let audioVolume = 0;
const playbackAttempts = new WeakMap();
const manuallyStartedVideos = new WeakSet();
const completedVideos = new WeakSet();
let activeVideoIndex = -1;
let searchMode = false;
let searchFilter = 'top';
const SEARCH_HISTORY_KEY = 'vibe_search_history';
let notificationPollTimer = null;

function carregarHistoricoPesquisa() {
    let terms = [];
    try { terms = JSON.parse(localStorage.getItem(SEARCH_HISTORY_KEY) || '[]'); } catch { terms = []; }
    if (searchRecentList) searchRecentList.replaceChildren(...terms.map(term => { const option = document.createElement('option'); option.value = term; return option; }));
    return terms;
}

function salvarHistoricoPesquisa(term) {
    const value = term.trim();
    if (!value) return;
    const terms = [value, ...carregarHistoricoPesquisa().filter(item => item.toLowerCase() !== value.toLowerCase())].slice(0, 8);
    localStorage.setItem(SEARCH_HISTORY_KEY, JSON.stringify(terms));
    carregarHistoricoPesquisa();
}

carregarHistoricoPesquisa();
let publishRecorder = null;
let publishStream = null;
let publishChunks = [];
let pendingPublishFile = null;
let publishDetailUrl = null;
let publishCoverBlob = null;
const PUBLISH_DRAFT_KEY = 'vibe_publish_draft';
const MAX_VIDEO_MB = 100;

function interestOptionButtons() {
    return [...interestOptions.querySelectorAll('[data-interest]')];
}

async function carregarRespostas(comment, target, trigger) {
    if (!target.hidden) {
        target.hidden = true;
        trigger.textContent = `Ver ${comment.repliesCount} resposta${comment.repliesCount === 1 ? '' : 's'}`;
        return;
    }
    target.replaceChildren();
    target.hidden = false;
    trigger.textContent = 'Carregando…';
    try {
        let replies = [];
        if (activeVideoElement?.dataset.isDemo === 'true') {
            replies = commentsData.filter(item => String(item.parentId) === String(comment.id));
        } else {
            const payload = await apiRequest(`/comments/${comment.id}/replies`);
            replies = payload.data.map(normalizeApiComment);
        }
        if (!replies.length) target.textContent = 'Nenhuma resposta ainda.';
        replies.forEach(item => {
            const line = document.createElement('p');
            line.textContent = `${item.user}: ${item.text}`;
            target.appendChild(line);
        });
        trigger.textContent = 'Ocultar respostas';
    } catch {
        target.textContent = 'Não foi possível carregar as respostas.';
        trigger.textContent = `Ver ${comment.repliesCount} respostas`;
    }
}

function renderInterestOptions() {
    interestOptions.replaceChildren();
    Object.entries(INTEREST_GROUPS).forEach(([groupName, interests]) => {
        const group = document.createElement('section');
        group.className = 'interest-group';
        const title = document.createElement('h3');
        title.textContent = groupName;
        const options = document.createElement('div');
        options.className = 'interest-group-options';
        interests.forEach(interest => {
            const button = document.createElement('button');
            button.type = 'button';
            button.dataset.interest = interest.toLocaleLowerCase();
            button.textContent = interest;
            button.addEventListener('click', () => button.classList.toggle('selected'));
            options.appendChild(button);
        });
        group.append(title, options);
        interestOptions.appendChild(group);
    });
}

function mostrarControleDeSom(visible) {
    if (!audioUnlockButton || !audioIcon) return;
    const muted = !audioUnlocked || audioVolume <= 0;
    audioIcon.className = muted ? 'ri-volume-mute-line' : 'ri-volume-up-line';
    audioUnlockButton.setAttribute('aria-label', muted ? 'Ativar som' : 'Silenciar som');
    if (volumeRange && Number(volumeRange.value) !== audioVolume) volumeRange.value = String(audioVolume);
}

function marcarCabecalhoAtivo(activeItem) {
    headerItems.forEach(item => item.classList.toggle('active', item === activeItem));
}

function renderizarSugestoesPesquisa(items) {
    searchResultsGrid.replaceChildren();
    if (searchFilter === 'users') {
        const users = [...new Map(items.filter(item => item.authorId).map(item => [String(item.authorId), item])).values()];
        if (!users.length) {
            const empty = document.createElement('p');
            empty.className = 'feed-message';
            empty.textContent = 'Nenhum usuário encontrado.';
            searchResultsGrid.appendChild(empty);
            return;
        }
        users.slice(0, 30).forEach(videoData => {
            const card = document.createElement('button');
            card.type = 'button';
            card.className = 'search-user-card';
            const avatar = document.createElement('img');
            avatar.src = safeMediaUrl(videoData.author?.avatar_url) || 'img/vibe-mark.png';
            avatar.alt = '';
            const details = document.createElement('span');
            const name = document.createElement('strong');
            name.textContent = videoData.user || '@vibe';
            const description = document.createElement('small');
            description.textContent = videoData.description || 'Ver perfil';
            details.append(name, description);
            card.append(avatar, details);
            card.addEventListener('click', () => void abrirPerfil('videos', videoData.authorId));
            searchResultsGrid.appendChild(card);
        });
        return;
    }
    if (!items.length) {
        const empty = document.createElement('p');
        empty.className = 'feed-message';
        empty.textContent = 'Nenhum vídeo encontrado.';
        searchResultsGrid.appendChild(empty);
        return;
    }

    const orderedItems = searchFilter === 'top'
        ? [...items].sort((a, b) => Number(b.likes ?? b.likes_count ?? 0) - Number(a.likes ?? a.likes_count ?? 0))
        : items;
    orderedItems.slice(0, 24).forEach((videoData, index) => {
        const card = document.createElement('article');
        card.className = 'search-video-card';
        const video = document.createElement('video');
        video.src = safeMediaUrl(videoData.src || videoData.video_url);
        video.poster = safeMediaUrl(videoData.thumbnail_url);
        video.muted = true;
        video.playsInline = true;
        video.preload = 'metadata';
        card.addEventListener('click', event => {
            if (event.target.closest('.hashtag-link')) return;
            abrirDetalheDoVideo(orderedItems.slice(0, 24), index);
        });
        const info = document.createElement('div');
        info.className = 'search-video-info';
        const description = document.createElement('strong');
        renderizarTextoComHashtags(description, videoData.description || 'Vídeo no Vibe');
        const meta = document.createElement('span');
        meta.textContent = `◉ ${formatCount(videoData.view_count)} visualizações · ${videoData.user || videoData.author?.username || '@vibe'}`;
        info.append(description, meta);
        card.append(video, info);
        searchResultsGrid.appendChild(card);
    });
}

function abrirHashtag(hashtag) {
    const normalized = String(hashtag).startsWith('#') ? String(hashtag) : `#${hashtag}`;
    if (!searchMode) abrirPesquisa();
    searchInput.value = normalized;
    searchFilter = 'videos';
    document.querySelectorAll('[data-search-filter]').forEach(item => item.classList.toggle('active', item.dataset.searchFilter === 'videos'));
    salvarHistoricoPesquisa(normalized);
    void executarPesquisa();
}

function renderizarUsuariosRecomendados(users) {
    if (!discoverSuggestions || !discoverSuggestionsList) return;
    discoverSuggestionsList.replaceChildren();
    if (!users.length) {
        discoverSuggestions.hidden = true;
        return;
    }
    users.slice(0, 8).forEach(user => {
        const card = document.createElement('button');
        card.type = 'button';
        card.className = 'discover-user-card';
        const avatar = document.createElement('img');
        avatar.src = safeMediaUrl(user.avatar_url) || 'img/vibe-mark.png';
        avatar.alt = '';
        const details = document.createElement('span');
        const name = document.createElement('strong');
        name.textContent = `@${user.username || 'vibe'}`;
        const reason = document.createElement('small');
        reason.textContent = user.shared_interests?.length ? `Interesse em ${user.shared_interests.slice(0, 2).join(', ')}` : `${formatCount(user.followers_count || 0)} seguidores`;
        details.append(name, reason);
        card.append(avatar, details);
        card.addEventListener('click', () => void abrirPerfil('videos', user.id));
        discoverSuggestionsList.appendChild(card);
    });
    discoverSuggestions.hidden = false;
}

async function carregarUsuariosRecomendados() {
    if (!discoverSuggestions) return;
    try {
        const payload = await apiRequest('/users/recommended', { includeAuth: Boolean(authToken) });
        renderizarUsuariosRecomendados(payload.data || []);
    } catch {
        const users = [...new Map(feedVideos.filter(item => item.authorId).map(item => [String(item.authorId), {
            id: item.authorId,
            username: String(item.user || '').replace(/^@/, ''),
            avatar_url: item.author?.avatar_url,
            followers_count: 0,
        }])).values()];
        renderizarUsuariosRecomendados(users);
    }
}

function abrirPesquisa() {
    searchMode = true;
    document.getElementById('top').classList.add('search-page-active');
    marcarCabecalhoAtivo(btnSearch);
    searchToolbar.hidden = false;
    searchPage.hidden = false;
    renderizarSugestoesPesquisa(feedVideos);
    searchInput.focus();
    searchStatus.textContent = 'Digite um termo para buscar vídeos, usuários ou hashtags.';
    void carregarUsuariosRecomendados();
}

function fecharPesquisa({ reloadFeed = true } = {}) {
    searchMode = false;
    document.getElementById('top').classList.remove('search-page-active');
    searchToolbar.hidden = true;
    searchPage.hidden = true;
    searchInput.value = '';
    searchStatus.textContent = '';
    marcarCabecalhoAtivo(btnFollowing);
    if (reloadFeed) void loadInitialFeed();
}

async function voltarParaInicio({ randomize = false } = {}) {
    fecharNotificacoes();
    if (document.getElementById('top').classList.contains('profile-page-active')) fecharPerfil();
    if (searchMode) fecharPesquisa({ reloadFeed: false });
    await loadInitialFeed('discover', { randomize });

    // Clicou em Início ou no logo: o primeiro vídeo já começa a tocar
    const firstVideo = container.querySelector('video');
    if (firstVideo) {
        manuallyStartedVideos.add(firstVideo);
        firstVideo.dataset.userRequested = 'true';
        if (!audioUnlocked) unlockAudio(firstVideo);
        playVideo(firstVideo);
    }
}

function abrirFeedDePesquisa(items, selectedIndex = 0, { preserveOrder = false, mode = 'search', headerButton = btnSearch, autoplay = false } = {}) {
    if (!items?.length) return;
    const normalizedItems = items.map(item => (item.src ? item : normalizeApiVideo(item)));
    const orderedItems = preserveOrder
        ? [...normalizedItems.slice(selectedIndex), ...normalizedItems.slice(0, selectedIndex)]
        : normalizedItems;
    const selected = orderedItems[0];
    const related = preserveOrder
        ? orderedItems.slice(1)
        : ordenarFeedPorInteresses(normalizedItems.filter(item => item !== selected));
    feedVideos = [selected, ...related];
    nextFeedUrl = null;
    feedMode = mode;
    searchMode = false;
    document.getElementById('top').classList.remove('search-page-active');
    searchToolbar.hidden = true;
    searchPage.hidden = true;
    marcarCabecalhoAtivo(headerButton);
    renderVideos(feedVideos);
    refreshVideoBindings();
    const firstVideo = container.querySelector('video');
    if (firstVideo) {
        manuallyStartedVideos.add(firstVideo);
        firstVideo.dataset.userRequested = 'true';
        if (autoplay) {
            if (!audioUnlocked) unlockAudio(firstVideo);
            playVideo(firstVideo);
        }
    }
    requestAnimationFrame(() => container.scrollTo({ top: 0, behavior: 'auto' }));
}

function abrirDetalheDoVideo(items, selectedIndex = 0, { preserveOrder = false } = {}) {
    if (!items?.length) return;
    if (commentsModal.classList.contains('active')) {
        commentsRequestId++;
        commentsModal.classList.remove('active');
    }
    const normalizedItems = items.map(item => (item.src ? item : normalizeApiVideo(item)));
    const safeIndex = Math.max(0, Math.min(Number(selectedIndex) || 0, normalizedItems.length - 1));
    detailVideoItems = normalizedItems;
    detailVideoIndex = safeIndex;
    feedVideos = detailVideoItems;
    document.body.classList.add('video-detail-open');
    videoDetailOverlay.hidden = false;
    videoDetailOverlay.setAttribute('aria-hidden', 'false');
    renderDetalheDoVideo();
}

function renderDetalheDoVideo() {
    const data = detailVideoItems[detailVideoIndex];
    if (!data) return;
    const videoContainer = createVideoElement(data);
    videoContainer.classList.add('video-detail-card');
    const video = videoContainer.querySelector('video');
    const info = videoContainer.querySelector('.video-info');
    const sidebar = videoContainer.querySelector('.video-sidebar');
    const detailPanel = document.createElement('aside');
    detailPanel.className = 'video-detail-panel';
    const detailTabs = document.createElement('div');
    detailTabs.className = 'video-detail-tabs';
    detailTabs.setAttribute('role', 'tablist');
    const commentsTab = document.createElement('button');
    commentsTab.type = 'button';
    commentsTab.className = 'active';
    commentsTab.dataset.detailTab = 'comments';
    commentsTab.setAttribute('role', 'tab');
    commentsTab.textContent = `Comentários (${formatCount(data.comments ?? data.comments_count ?? 0)})`;
    const creatorTab = document.createElement('button');
    creatorTab.type = 'button';
    creatorTab.dataset.detailTab = 'creator';
    creatorTab.setAttribute('role', 'tab');
    creatorTab.textContent = 'Vídeos do criador';
    detailTabs.append(commentsTab, creatorTab);
    const creatorVideos = document.createElement('div');
    creatorVideos.className = 'video-detail-creator-videos';
    creatorVideos.hidden = true;
    renderVideosDoCriador(creatorVideos, data);
    detailPanel.append(info, sidebar, detailTabs, creatorVideos);
    videoContainer.appendChild(detailPanel);
    videoDetailContent.replaceChildren(videoContainer);
    videoDetailContent.appendChild(commentsModal);
    commentsModal.hidden = false;
    commentsModal.classList.add('active');
    commentsModal.setAttribute('aria-hidden', 'false');
    commentsModal.querySelector('.close-comments').hidden = true;
    commentsModal.querySelector('.comments-header span').textContent = 'Comentários';
    creatorTab.addEventListener('click', () => {
        commentsModal.hidden = true;
        creatorVideos.hidden = false;
        creatorTab.classList.add('active');
        commentsTab.classList.remove('active');
    });
    commentsTab.addEventListener('click', () => {
        creatorVideos.hidden = true;
        commentsModal.hidden = false;
        creatorTab.classList.remove('active');
        commentsTab.classList.add('active');
    });
    videoDetailPrevious.disabled = detailVideoIndex <= 0;
    videoDetailNext.disabled = detailVideoIndex >= detailVideoItems.length - 1;
    if (activeVideoElement && activeVideoElement !== video) pauseVideo(activeVideoElement);
    activeVideoElement = video;
    activeVideoId = video.dataset.videoId || null;
    manuallyStartedVideos.add(video);
    video.dataset.userRequested = 'true';
    configurarVideo(video);
    void abrirComentarios(video);
    playVideo(video);
}

function renderVideosDoCriador(target, currentVideo) {
    const creatorVideos = detailVideoItems.filter(item => String(item.authorId || '') === String(currentVideo.authorId || ''));
    if (!creatorVideos.length) {
        const empty = document.createElement('p');
        empty.className = 'video-detail-empty';
        empty.textContent = 'Nenhum outro vídeo deste criador.';
        target.appendChild(empty);
        return;
    }
    creatorVideos.forEach(item => {
        const card = document.createElement('button');
        card.type = 'button';
        card.className = 'video-detail-creator-card';
        const image = document.createElement('img');
        image.src = safeMediaUrl(item.thumbnail_url) || safeMediaUrl(item.src || item.video_url);
        image.alt = '';
        const caption = document.createElement('span');
        caption.textContent = item.description || 'Vídeo do criador';
        card.append(image, caption);
        card.addEventListener('click', () => {
            const index = detailVideoItems.indexOf(item);
            if (index >= 0) {
                detailVideoIndex = index;
                renderDetalheDoVideo();
            }
        });
        target.appendChild(card);
    });
}

function fecharDetalheDoVideo() {
    const video = videoDetailContent.querySelector('video');
    if (video) pauseVideo(video);
    commentsRequestId++;
    commentReplyTarget = null;
    fecharSeletorEmoji();
    commentsModal.classList.remove('active');
    commentsModal.hidden = false;
    commentsModal.setAttribute('aria-hidden', 'false');
    commentsModal.querySelector('.close-comments').hidden = false;
    commentsModal.querySelector('.comments-header span').textContent = 'Comentários (0)';
    commentsContent.style.transform = '';
    document.querySelector('.app-container').insertBefore(commentsModal, videoOptionsModal);
    videoDetailOverlay.hidden = true;
    videoDetailOverlay.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('video-detail-open');
    activeVideoElement = null;
    activeVideoId = null;
    refreshVideoBindings();
}

async function executarPesquisa() {
    const query = searchInput.value.trim();
    if (!query) {
        searchStatus.textContent = 'Digite algo para pesquisar.';
        return;
    }

    searchStatus.textContent = 'Pesquisando…';
    registrarSinalTermos(query, 2);
    try {
        if (feedVideos.some(video => video.isDemo === true)) {
            const normalizedQuery = query.toLocaleLowerCase();
            feedVideos = feedVideos.filter(video => `${video.user} ${video.description}`.toLocaleLowerCase().includes(normalizedQuery));
            if (searchSort?.value === 'popular') feedVideos.sort((a, b) => (b.view_count || 0) - (a.view_count || 0));
            if (searchSort?.value === 'recent') feedVideos.sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || '')));
            if (searchSort?.value === 'longest') feedVideos.sort((a, b) => (b.duration_seconds || 0) - (a.duration_seconds || 0));
            nextFeedUrl = null;
            renderizarSugestoesPesquisa(feedVideos);
            searchStatus.textContent = `${feedVideos.length} resultado(s) encontrado(s).`;
            return;
        }

        const sort = searchSort?.value || 'relevance';
        const payload = await apiRequest(`/videos?search=${encodeURIComponent(query)}&sort=${encodeURIComponent(sort)}&per_page=30`, { includeAuth: Boolean(authToken) });
        feedVideos = (payload.data || []).map(normalizeApiVideo);
        nextFeedUrl = null;
        renderizarSugestoesPesquisa(feedVideos);
        searchStatus.textContent = `${feedVideos.length} resultado(s) encontrado(s).`;
    } catch (error) {
        searchStatus.textContent = error.message || 'Não foi possível realizar a pesquisa.';
    }
}

// --- 4. Eventos ---
commentsContent.addEventListener('click', event => {
    if (!commentEmojiPicker.contains(event.target) && !commentEmojiButton.contains(event.target)) {
        fecharSeletorEmoji();
    }
    if (!event.target.closest('.comment-menu')) fecharMenusComentario();
    event.stopPropagation();
});
dismissFeedNotice.addEventListener('click', () => { feedNotice.hidden = true; });
retryFeed.addEventListener('click', () => {
    feedNotice.hidden = true;
    void loadInitialFeed(feedMode);
});
commentsNotice.addEventListener('click', () => {
    if (!authenticatedUser) solicitarAutenticacao('Entre para publicar um comentário.');
});
closeComments.addEventListener('click', () => {
    if (!videoDetailOverlay.hidden) fecharDetalheDoVideo();
    else fecharComentarios();
});
videoDetailClose.addEventListener('click', fecharDetalheDoVideo);
videoDetailPrevious.addEventListener('click', () => {
    if (detailVideoIndex <= 0) return;
    detailVideoIndex -= 1;
    renderDetalheDoVideo();
});
videoDetailNext.addEventListener('click', () => {
    if (detailVideoIndex >= detailVideoItems.length - 1) return;
    detailVideoIndex += 1;
    renderDetalheDoVideo();
});
videoDetailOverlay.addEventListener('click', event => {
    if (event.target === videoDetailOverlay) fecharDetalheDoVideo();
});
closeVideoOptions.addEventListener('click', fecharOpcoesVideo);
videoOptionsModal.addEventListener('click', event => { if (event.target === videoOptionsModal) fecharOpcoesVideo(); });
videoOptionsModal.querySelectorAll('[data-video-option]').forEach(button => button.addEventListener('click', () => void executarOpcaoVideo(button.dataset.videoOption)));
commentsModal.addEventListener('click', e => {
    if (!videoDetailOverlay.hidden) {
        if (e.target === commentsModal) fecharDetalheDoVideo();
        return;
    }
    if (!commentsContent.contains(e.target)) {
        fecharComentarios();
    }
});
document.addEventListener('click', e => {
    if (!commentsModal.classList.contains('active')) return;
    if (!videoDetailOverlay.hidden) return;
    if (commentsContent.contains(e.target)) return;
    if (e.target.closest('.sidebar-icon.comment')) return;
    fecharComentarios();
});

btnSearch.addEventListener('click', () => {
    fecharNotificacoes();
    abrirPesquisa();
});
document.querySelector('.brand').addEventListener('click', event => {
    event.preventDefault();
    void voltarParaInicio({ randomize: true });
});
btnFollowing.addEventListener('click', () => {
    fecharNotificacoes();
    if (searchMode) fecharPesquisa();
    void loadInitialFeed('following');
});
searchClose.addEventListener('click', fecharPesquisa);
searchForm.addEventListener('submit', event => {
    event.preventDefault();
    salvarHistoricoPesquisa(searchInput.value);
    void executarPesquisa();
});
document.querySelectorAll('[data-search-filter]').forEach(button => button.addEventListener('click', () => {
    searchFilter = button.dataset.searchFilter || 'top';
    document.querySelectorAll('[data-search-filter]').forEach(item => item.classList.toggle('active', item === button));
    renderizarSugestoesPesquisa(feedVideos);
}));
renderInterestOptions();
saveInterestsButton.addEventListener('click', () => void salvarInteresses());
skipInterestsButton.addEventListener('click', () => void pularInteresses());

btnInicio.addEventListener('click', () => void voltarParaInicio());
btnDiscover.addEventListener('click', () => void voltarParaInicio());
btnProfile.addEventListener('click', () => {
    fecharNotificacoes();
    if (authenticatedUser) void abrirPerfil();
    else abrirAutenticacao();
});
btnInbox.addEventListener('click', () => {
    if (document.getElementById('top').classList.contains('profile-page-active')) fecharPerfil();
    abrirNotificacoes();
});
closeNotifications.addEventListener('click', fecharNotificacoes);
discoverSuggestionsRefresh?.addEventListener('click', () => void carregarUsuariosRecomendados());
notificationsModal.addEventListener('click', event => {
    if (event.target === notificationsModal) fecharNotificacoes();
});
welcomeLogin.addEventListener('click', () => {
    welcomeGate.hidden = true;
    abrirAutenticacao();
});
welcomeVisitor.addEventListener('click', () => { welcomeGate.hidden = true; });
function fecharPublicacao() {
    if (publishRecorder && publishRecorder.state !== 'inactive') publishRecorder.stop();
    publishStream?.getTracks().forEach(track => track.stop());
    publishStream = null;
    publishPreview.srcObject = null;
    publishPreview.hidden = true;
    publishStop.hidden = true;
    publishRecord.disabled = false;
    publishSubmit.disabled = false;
    publishBack.disabled = false;
    pendingPublishFile = null;
    if (publishDetailUrl) URL.revokeObjectURL(publishDetailUrl);
    publishDetailUrl = null;
    publishDetailPreview.removeAttribute('src');
    publishDetailPreview.load();
    publishTrimVideo.removeAttribute('src');
    publishTrimVideo.load();
    publishCoverRange.value = '0';
    publishCoverRange.max = '0';
    publishCoverBlob = null;
    publishTrimStart.value = '0';
    publishTrimEnd.value = '0';
    publishTrimStartRange.value = '0';
    publishTrimStartRange.max = '0';
    publishTrimEndRange.value = '0';
    publishTrimEndRange.max = '0';
    publishTrimTime.textContent = '0:00 – 0:00';
    publishTrimSelection.style.left = '0%';
    publishTrimSelection.style.right = '0%';
    publishCoverCanvas.getContext('2d')?.clearRect(0, 0, publishCoverCanvas.width, publishCoverCanvas.height);
    publishActions.hidden = false;
    publishEditor.hidden = true;
    publishDescription.value = '';
    publishDescriptionCount.textContent = '0/1000 · # 0/10';
    publishLocation.value = '';
    fecharSugestoesLocalizacao();
    publishVisibility.value = 'public';
    publishSchedule.value = '';
    publishAllowComments.checked = true;
    publishAllowReuse.checked = true;
    publishAiGenerated.checked = false;
    publishAgeRestricted.checked = false;
    publishHighQuality.checked = true;
    atualizarProgressoPublicacao(0, false);
    publishStatus.textContent = 'Escolha uma opção para publicar no Vibe.';
    publishContent.classList.remove('editor-active');
    publishModal.classList.remove('active');
    publishModal.setAttribute('aria-hidden', 'true');
}

function abrirPublicacao() {
    videos?.forEach(video => video.pause());
    publishModal.classList.add('active');
    publishModal.setAttribute('aria-hidden', 'false');
}

function prepararPublicacao(file) {
    if (!file) return;
    if (!file.type.startsWith('video/')) {
        setFeedStatus('Escolha um arquivo de vídeo válido.', { visible: true });
        return;
    }


    pendingPublishFile = file;
    if (publishDetailUrl) URL.revokeObjectURL(publishDetailUrl);
    publishDetailUrl = URL.createObjectURL(file);
    publishDetailPreview.src = publishDetailUrl;
    publishTrimVideo.src = publishDetailUrl;
    try {
        const draft = JSON.parse(localStorage.getItem(PUBLISH_DRAFT_KEY) || 'null');
        if (draft) {
            publishDescription.value = String(draft.description || '').slice(0, 1000);
            publishLocation.value = String(draft.location || '').slice(0, 120);
            publishVisibility.value = ['public', 'followers', 'private'].includes(draft.visibility) ? draft.visibility : 'public';
            publishAllowComments.checked = draft.allowComments !== false;
            publishSchedule.value = String(draft.scheduledAt || '');
            publishAllowReuse.checked = draft.allowReuse !== false;
            publishAiGenerated.checked = draft.aiGenerated === true;
            publishAgeRestricted.checked = draft.ageRestricted === true;
            publishHighQuality.checked = draft.highQuality !== false;
            atualizarContadorDescricao();
        }
    } catch { /* rascunho inválido é ignorado */ }
    publishActions.hidden = true;
    publishStop.hidden = true;
    publishPreview.hidden = true;
    publishEditor.hidden = false;
    publishContent.classList.add('editor-active');
    publishStatus.textContent = 'Revise os detalhes antes de publicar.';
    publishModal.classList.add('active');
    publishModal.setAttribute('aria-hidden', 'false');
}

function atualizarProgressoPublicacao(percent, visible = true, label = 'Enviando vídeo…', { processando = false } = {}) {
    const value = Math.max(0, Math.min(100, Math.round(percent)));
    publishProgress.hidden = !visible;
    publishContent.inert = visible;
    publishProgress.classList.toggle('is-processing', visible && processando);
    publishProgressCircle.style.setProperty('--progress', `${value}%`);
    // Processando: sem % parado em 100 — o círculo gira e o texto diz a etapa.
    publishProgressValue.textContent = processando ? '…' : `${value}%`;
    publishProgressLabel.textContent = label;
}

function capturarCapaPublicacao() {
    const video = publishDetailPreview;
    const canvas = publishCoverCanvas;
    if (!video.videoWidth || !video.videoHeight || video.readyState < 2) return;
    const ratio = video.videoWidth / video.videoHeight;
    canvas.width = 320;
    canvas.height = Math.max(180, Math.round(320 / ratio));
    const context = canvas.getContext('2d');
    context.drawImage(video, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(blob => {
        if (blob && blob.size > 0) publishCoverBlob = blob;
    }, 'image/jpeg', .86);
}

function desenharFaixaCorte() {
    if (!publishDetailPreview.videoWidth || !publishDetailPreview.videoHeight) return;
    const context = publishTrimStrip.getContext('2d');
    const width = publishTrimStrip.width;
    const height = publishTrimStrip.height;
    context.clearRect(0, 0, width, height);
    context.drawImage(publishDetailPreview, 0, 0, width, height);
}

function formatTimePad(seconds) {
    const s = Math.max(0, Math.round(seconds));
    const mins = Math.floor(s / 60);
    const secs = s % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function atualizarFaixaCorte(previewTime = null) {
    const duration = Number(publishDetailPreview.duration) || 0;
    if (!duration) return;
    let start = Math.max(0, Math.min(Number(publishTrimStartRange.value) || 0, duration));
    let end = Math.max(0, Math.min(Number(publishTrimEndRange.value) || duration, duration));
    if (end <= start) end = Math.min(duration, start + .1);
    publishTrimStartRange.value = String(start);
    publishTrimEndRange.value = String(end);
    publishTrimStart.value = start.toFixed(1);
    publishTrimEnd.value = end.toFixed(1);
    publishTrimSelection.style.left = `${(start / duration) * 100}%`;
    publishTrimSelection.style.right = `${100 - (end / duration) * 100}%`;
    publishTrimTime.textContent = `${formatTimePad(start)} – ${formatTimePad(end)}`;
    const nextPreviewTime = previewTime === null ? start : previewTime;
    if (publishTrimVideo.readyState >= 1) publishTrimVideo.currentTime = nextPreviewTime;
    if (publishDetailPreview.readyState >= 1) publishDetailPreview.currentTime = nextPreviewTime;
}

publishDetailPreview.addEventListener('loadedmetadata', () => {
    const duration = Number.isFinite(publishDetailPreview.duration) ? publishDetailPreview.duration : 0;
    publishCoverRange.max = String(duration);
    publishCoverRange.value = '0';
    publishTrimStart.value = '0';
    publishTrimEnd.value = duration.toFixed(1);
    publishTrimStartRange.max = String(duration);
    publishTrimEndRange.max = String(duration);
    publishTrimEndRange.value = String(duration);
    desenharFaixaCorte();
    atualizarFaixaCorte();
    const trimTicks = document.getElementById('publish-trim-ticks');
    if (trimTicks && duration > 0) {
        const steps = 7;
        let ticksHtml = '';
        for (let i = 0; i <= steps; i++) {
            const t = (duration / steps) * i;
            ticksHtml += `<span>${formatTimePad(t)}</span>`;
        }
        trimTicks.innerHTML = ticksHtml;
    }
    if (publishDetailPreview.readyState >= 2) {
        capturarCapaPublicacao();
    } else {
        publishDetailPreview.addEventListener('loadeddata', capturarCapaPublicacao, { once: true });
    }
});
publishCoverRange.addEventListener('input', () => {
    const targetTime = Number(publishCoverRange.value) || 0;
    publishDetailPreview.currentTime = targetTime;
    publishDetailPreview.removeEventListener('seeked', capturarCapaPublicacao);
    publishDetailPreview.addEventListener('seeked', capturarCapaPublicacao, { once: true });
});
publishTrimStartRange.addEventListener('input', () => atualizarFaixaCorte(Number(publishTrimStartRange.value)));
publishTrimEndRange.addEventListener('input', () => atualizarFaixaCorte(Number(publishTrimEndRange.value)));
publishTrimStart.addEventListener('input', () => {
    publishTrimStartRange.value = publishTrimStart.value;
    atualizarFaixaCorte(Number(publishTrimStart.value));
});
publishTrimEnd.addEventListener('input', () => {
    publishTrimEndRange.value = publishTrimEnd.value;
    atualizarFaixaCorte(Number(publishTrimEnd.value));
});
let activeTrimHandle = null;
function atualizarCortePelaPosicao(clientX) {
    const duration = Number(publishDetailPreview.duration) || 0;
    if (!duration) return;
    const bounds = publishTrimTimeline.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - bounds.left) / bounds.width));
    const time = ratio * duration;
    if (activeTrimHandle === 'start') {
        publishTrimStartRange.value = String(Math.min(time, Number(publishTrimEndRange.value) - .1));
        atualizarFaixaCorte(Number(publishTrimStartRange.value));
    } else if (activeTrimHandle === 'end') {
        publishTrimEndRange.value = String(Math.max(time, Number(publishTrimStartRange.value) + .1));
        atualizarFaixaCorte(Number(publishTrimEndRange.value));
    }
}
publishTrimTimeline.addEventListener('pointerdown', event => {
    const bounds = publishTrimTimeline.getBoundingClientRect();
    const duration = Number(publishDetailPreview.duration) || 0;
    if (!duration) return;
    const time = Math.max(0, Math.min(1, (event.clientX - bounds.left) / bounds.width)) * duration;
    const start = Number(publishTrimStartRange.value) || 0;
    const end = Number(publishTrimEndRange.value) || duration;
    activeTrimHandle = Math.abs(time - start) <= Math.abs(time - end) ? 'start' : 'end';
    publishTrimTimeline.setPointerCapture(event.pointerId);
    atualizarCortePelaPosicao(event.clientX);
});
publishTrimTimeline.addEventListener('pointermove', event => {
    if (activeTrimHandle) atualizarCortePelaPosicao(event.clientX);
});
publishTrimTimeline.addEventListener('pointerup', event => {
    activeTrimHandle = null;
    if (publishTrimTimeline.hasPointerCapture(event.pointerId)) publishTrimTimeline.releasePointerCapture(event.pointerId);
});
publishTrimTimeline.addEventListener('pointercancel', () => { activeTrimHandle = null; });

btnUpload.addEventListener('click', () => {
    if (document.getElementById('top').classList.contains('profile-page-active')) fecharPerfil();
    if (!authenticatedUser) {
        solicitarAutenticacao('Entre para publicar um vídeo.');
        return;
    }
    abrirPublicacao();
});
document.querySelectorAll('.close-publish').forEach(btn => btn.addEventListener('click', fecharPublicacao));
publishModal.addEventListener('click', event => {
    if (event.target === publishModal) fecharPublicacao();
});
publishFile.addEventListener('click', () => {
    fecharPublicacao();
    videoFileInput.click();
});
if (publishDropzone) {
    ['dragenter', 'dragover'].forEach(eventName => {
        publishDropzone.addEventListener(eventName, event => {
            event.preventDefault();
            event.stopPropagation();
            publishDropzone.classList.add('dragover');
        });
    });
    ['dragleave', 'drop'].forEach(eventName => {
        publishDropzone.addEventListener(eventName, event => {
            event.preventDefault();
            event.stopPropagation();
            publishDropzone.classList.remove('dragover');
        });
    });
    publishDropzone.addEventListener('drop', event => {
        const file = event.dataTransfer?.files?.[0];
        if (!file) return;
        if (!authenticatedUser) {
            solicitarAutenticacao('Entre para publicar um vídeo.');
            return;
        }
        if (!file.type.startsWith('video/')) {
            setFeedStatus('Escolha um arquivo de vídeo válido (MP4 ou WebM).', { visible: true });
            return;
        }
        prepararPublicacao(file);
    });
    publishDropzone.addEventListener('click', event => {
        if (event.target.closest('#publish-file') || event.target.closest('#publish-record')) return;
        fecharPublicacao();
        videoFileInput.click();
    });
    publishDropzone.addEventListener('keydown', event => {
        if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            fecharPublicacao();
            videoFileInput.click();
        }
    });
}
publishRecord.addEventListener('click', async () => {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
        publishStatus.textContent = 'Seu dispositivo não permite gravação pelo navegador.';
        return;
    }
    publishRecord.disabled = true;
    publishStatus.textContent = 'Solicitando acesso à câmera e ao microfone…';
    try {
        let audioAvailable = true;
        try {
            publishStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
        } catch (permissionError) {
            if (permissionError.name !== 'NotAllowedError' && permissionError.name !== 'PermissionDeniedError') throw permissionError;
            publishStatus.textContent = 'Microfone bloqueado. Tentando iniciar somente a câmera…';
            publishStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
            audioAvailable = false;
        }
        publishPreview.srcObject = publishStream;
        publishPreview.hidden = false;
        await publishPreview.play().catch(() => {});
        publishChunks = [];
        const supportedType = [
            'video/webm;codecs=vp9,opus',
            'video/webm;codecs=vp8,opus',
            'video/webm',
        ].find(type => MediaRecorder.isTypeSupported?.(type));
        publishRecorder = new MediaRecorder(publishStream, {
            ...(supportedType ? { mimeType: supportedType } : {}),
            videoBitsPerSecond: 2_500_000,
            audioBitsPerSecond: 128_000,
        });
        publishRecorder.addEventListener('dataavailable', event => {
            if (event.data.size) publishChunks.push(event.data);
        });
        publishRecorder.addEventListener('stop', () => {
            const type = publishRecorder?.mimeType || 'video/webm';
            const blob = new Blob(publishChunks, { type });
            if (!blob.size) {
                publishStatus.textContent = 'A gravação ficou vazia. Tente novamente.';
                fecharPublicacao();
                return;
            }
            const extension = type.includes('mp4') ? 'mp4' : 'webm';
            const file = new File([blob], `vibe-gravacao-${Date.now()}.${extension}`, { type });
            publishStream?.getTracks().forEach(track => track.stop());
            publishStream = null;
            publishPreview.srcObject = null;
            prepararPublicacao(file);
        }, { once: true });
        publishRecorder.addEventListener('error', () => {
            publishStatus.textContent = 'O navegador interrompeu a gravação. Tente novamente.';
            fecharPublicacao();
        }, { once: true });
        publishRecorder.start(250);
        publishStop.hidden = false;
        publishStatus.textContent = audioAvailable
            ? 'Gravando… clique em parar quando terminar.'
            : 'Gravando sem áudio. Clique em parar quando terminar.';
    } catch (error) {
        console.error(error);
        publishStream?.getTracks().forEach(track => track.stop());
        publishStream = null;
        publishRecord.disabled = false;
        publishStatus.textContent = error.name === 'NotAllowedError' || error.name === 'PermissionDeniedError'
            ? 'Acesso bloqueado. No Chrome, clique no cadeado ao lado de localhost, permita câmera e microfone e tente novamente.'
            : 'Não foi possível acessar a câmera e o microfone.';
    }
});
publishStop.addEventListener('click', () => {
    if (publishRecorder && publishRecorder.state !== 'inactive') publishRecorder.stop();
});
publishBack.addEventListener('click', () => {
    fecharPublicacao();
    abrirPublicacao();
});
function contarHashtags(text) {
    return (text.match(/(^|\s)#([\p{L}\p{N}_]+)/gu) || []).length;
}
function atualizarContadorDescricao() {
    const hashtags = contarHashtags(publishDescription.value);
    publishDescriptionCount.textContent = `${publishDescription.value.length}/1000 · # ${hashtags}/10`;
    publishDescriptionCount.classList.toggle('hashtag-limit', hashtags > 10);
}
publishDescription.addEventListener('input', () => {
    atualizarContadorDescricao();
    salvarRascunhoPublicacao();
});
function inserirAtalhoDescricao(prefixo) {
    if (!publishDescription) return;
    const start = publishDescription.selectionStart ?? publishDescription.value.length;
    const end = publishDescription.selectionEnd ?? publishDescription.value.length;
    const val = publishDescription.value;
    const needsSpace = start > 0 && !/\s$/.test(val.slice(0, start));
    const toInsert = (needsSpace ? ' ' : '') + prefixo;
    publishDescription.value = val.slice(0, start) + toInsert + val.slice(end);
    const newPos = start + toInsert.length;
    publishDescription.setSelectionRange(newPos, newPos);
    publishDescription.focus();
    atualizarContadorDescricao();
    salvarRascunhoPublicacao();
}
publishBtnHashtag?.addEventListener('click', () => inserirAtalhoDescricao('#'));
publishBtnMention?.addEventListener('click', () => inserirAtalhoDescricao('@'));
function salvarRascunhoPublicacao() {
    try {
        localStorage.setItem(PUBLISH_DRAFT_KEY, JSON.stringify({
            description: publishDescription.value,
            location: publishLocation.value,
            visibility: publishVisibility.value,
            scheduledAt: publishSchedule.value,
            allowComments: publishAllowComments.checked,
            allowReuse: publishAllowReuse.checked,
            aiGenerated: publishAiGenerated.checked,
            ageRestricted: publishAgeRestricted.checked,
            highQuality: publishHighQuality.checked,
        }));
    } catch { /* armazenamento indisponível não impede a publicação */ }
}
const GOOGLE_MAPS_API_KEY = document.body.dataset.googleMapsApiKey || window.GOOGLE_MAPS_API_KEY || '';
const publishLocationGps = document.getElementById('publish-location-gps');
const publishLocationDropdown = document.getElementById('publish-location-dropdown');

let googlePlacesLoaded = null;
let autocompleteSessionToken = null;
let locationSearchTimer = null;

function carregarGooglePlaces() {
    if (!GOOGLE_MAPS_API_KEY) {
        return Promise.reject(new Error('Google Maps não está configurado neste ambiente.'));
    }
    if (googlePlacesLoaded) return googlePlacesLoaded;
    googlePlacesLoaded = new Promise((resolve, reject) => {
        if (window.google?.maps?.places) {
            resolve(window.google.maps);
            return;
        }
        const script = document.createElement('script');
        script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(GOOGLE_MAPS_API_KEY)}&libraries=places,geocoding&language=pt-BR&region=BR&loading=async`;
        script.async = true;
        script.onload = async () => {
            try {
                await google.maps.importLibrary('places');
                resolve(window.google.maps);
            } catch {
                googlePlacesLoaded = null;
                script.remove();
                reject(new Error('Google Maps indisponível.'));
            }
        };
        script.onerror = () => {
            googlePlacesLoaded = null;
            script.remove();
            reject(new Error('Google Maps indisponível.'));
        };
        document.head.appendChild(script);
    });
    return googlePlacesLoaded;
}

function fecharSugestoesLocalizacao() {
    if (!publishLocationDropdown) return;
    publishLocationDropdown.hidden = true;
    publishLocationDropdown.replaceChildren();
}

publishLocation.addEventListener('input', () => {
    salvarRascunhoPublicacao();
    clearTimeout(locationSearchTimer);
    const input = publishLocation.value.trim();

    if (input.length < 3) {
        fecharSugestoesLocalizacao();
        return;
    }
    if (!GOOGLE_MAPS_API_KEY) {
        fecharSugestoesLocalizacao();
        publishStatus.textContent = 'Sugestões de endereço indisponíveis; você pode informar o local manualmente.';
        return;
    }

    locationSearchTimer = setTimeout(async () => {
        try {
            const maps = await carregarGooglePlaces();
            if (!autocompleteSessionToken) {
                autocompleteSessionToken = new maps.places.AutocompleteSessionToken();
            }

            const { suggestions } = await maps.places.AutocompleteSuggestion.fetchAutocompleteSuggestions({
                input,
                sessionToken: autocompleteSessionToken,
                language: 'pt-BR',
                region: 'br',
            });

            if (!suggestions?.length || !publishLocationDropdown) {
                fecharSugestoesLocalizacao();
                return;
            }

            publishLocationDropdown.replaceChildren();
            suggestions.slice(0, 5).forEach(suggestion => {
                const text = suggestion.placePrediction?.text?.toString();
                if (!text) return;

                const li = document.createElement('li');
                const icon = document.createElement('i');
                icon.className = 'ri-map-pin-2-line';
                const label = document.createElement('span');
                label.textContent = text;
                li.append(icon, label);

                li.addEventListener('click', () => {
                    publishLocation.value = text;
                    autocompleteSessionToken = null;
                    fecharSugestoesLocalizacao();
                    salvarRascunhoPublicacao();
                });

                publishLocationDropdown.appendChild(li);
            });

            publishLocationDropdown.hidden = publishLocationDropdown.children.length === 0;
        } catch {
            fecharSugestoesLocalizacao();
            publishStatus.textContent = 'Sugestões de endereço indisponíveis; você pode informar o local manualmente.';
        }
    }, 400);
});

publishLocationGps?.addEventListener('click', () => {
    if (!navigator.geolocation) {
        publishStatus.textContent = 'Seu navegador não suporta geolocalização.';
        return;
    }

    publishLocationGps.disabled = true;
    publishStatus.textContent = 'Obtendo sua localização atual…';

    navigator.geolocation.getCurrentPosition(
        async position => {
            try {
                const maps = await carregarGooglePlaces();
                const { Geocoder } = await google.maps.importLibrary('geocoding');
                const geocoder = new Geocoder();
                const { results } = await geocoder.geocode({
                    location: {
                        lat: position.coords.latitude,
                        lng: position.coords.longitude,
                    },
                });

                const preferred = results.find(r => r.types.includes('sublocality') || r.types.includes('locality')) || results[0];
                if (preferred) {
                    publishLocation.value = preferred.formatted_address.replace(/, \d{5}-\d{3}/, '').replace(/, Brasil$/, '');
                    salvarRascunhoPublicacao();
                    publishStatus.textContent = 'Localização preenchida.';
                }
            } catch {
                publishStatus.textContent = 'Não foi possível converter as coordenadas em endereço.';
            } finally {
                publishLocationGps.disabled = false;
            }
        },
        () => {
            publishLocationGps.disabled = false;
            publishStatus.textContent = 'Permissão de localização negada no navegador.';
        },
        { enableHighAccuracy: false, timeout: 8000 }
    );
});

document.addEventListener('click', event => {
    if (!event.target.closest('#publish-location') && !event.target.closest('#publish-location-dropdown')) {
        fecharSugestoesLocalizacao();
    }
});
publishVisibility.addEventListener('change', salvarRascunhoPublicacao);
publishAllowComments.addEventListener('change', salvarRascunhoPublicacao);
publishSchedule.addEventListener('change', salvarRascunhoPublicacao);
publishAllowReuse.addEventListener('change', salvarRascunhoPublicacao);
publishAiGenerated.addEventListener('change', salvarRascunhoPublicacao);
publishAgeRestricted.addEventListener('change', salvarRascunhoPublicacao);
publishHighQuality.addEventListener('change', salvarRascunhoPublicacao);

function formatScheduledAtForApi(value) {
    const match = String(value || '').match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/);
    if (!match) return null;
    const [, yearText, monthText, dayText, hourText, minuteText] = match;
    const secondText = match[6] || '00';
    const date = new Date(`${yearText}-${monthText}-${dayText}T${hourText}:${minuteText}:${secondText}`);
    if (Number.isNaN(date.getTime())
        || date.getFullYear() !== Number(yearText)
        || date.getMonth() + 1 !== Number(monthText)
        || date.getDate() !== Number(dayText)
        || date.getHours() !== Number(hourText)
        || date.getMinutes() !== Number(minuteText)
        || date.getSeconds() !== Number(secondText)) return null;
    return `${yearText}-${monthText}-${dayText} ${hourText}:${minuteText}:${secondText}`;
}

publishSubmit.addEventListener('click', async () => {
    if (!pendingPublishFile) return;
    if (!authToken || !authenticatedUser) {
        solicitarAutenticacao('Sua sessão expirou. Entre novamente para publicar.');
        return;
    }
    const hashtagCount = contarHashtags(publishDescription.value);
    if (hashtagCount > 10) {
        publishStatus.textContent = 'Use no máximo 10 hashtags na descrição.';
        publishDescription.focus();
        return;
    }
    const scheduledAt = publishSchedule.value ? formatScheduledAtForApi(publishSchedule.value) : null;
    if (publishSchedule.value && !scheduledAt) {
        publishStatus.textContent = 'Escolha uma data e hora válidas para agendar a publicação.';
        publishSchedule.focus();
        return;
    }
    const originalFile = pendingPublishFile;
    const metadata = {
        description: publishDescription.value.trim(),
        location: publishLocation.value.trim(),
        visibility: publishVisibility.value,
        scheduled_at: scheduledAt,
        allow_comments: publishAllowComments.checked,
        allow_reuse: publishAllowReuse.checked,
        is_ai_generated: publishAiGenerated.checked,
        age_restricted: publishAgeRestricted.checked,
        high_quality: publishHighQuality.checked,
    };
        publishSubmit.disabled = true;
    publishStatus.textContent = 'Preparando o vídeo…';
    const file = await cortarVideoSeNecessario(originalFile);
    if (file.size > MAX_VIDEO_MB * 1024 * 1024) {
        publishStatus.textContent = `O vídeo ficou com ${Math.round(file.size / 1048576)} MB e o limite é ${MAX_VIDEO_MB} MB. Corte um trecho menor ou converta para 1080p antes de enviar.`;
        publishSubmit.disabled = false;
        return;
    }
    void publicarVideo(file, metadata);
});
publishSaveDraft.addEventListener('click', async () => {
    if (!pendingPublishFile || !authenticatedUser) return;
    publishSaveDraft.disabled = true;
    const metadata = {
        description: publishDescription.value.trim(),
        location: publishLocation.value.trim(),
        visibility: publishVisibility.value,
        allow_comments: publishAllowComments.checked,
        allow_reuse: publishAllowReuse.checked,
        is_ai_generated: publishAiGenerated.checked,
        age_restricted: publishAgeRestricted.checked,
        high_quality: publishHighQuality.checked,
    };
    try {
        await saveLocalVideoDraft(pendingPublishFile, metadata);
        publishStatus.textContent = 'Rascunho salvo neste dispositivo. Você pode retomá-lo na aba Rascunhos do perfil.';
        setFeedStatus('Rascunho salvo.');
    } catch (error) {
        publishStatus.textContent = error.message || 'Não foi possível salvar o rascunho neste dispositivo.';
    } finally {
        publishSaveDraft.disabled = false;
    }
});
audioUnlockButton.addEventListener('click', () => {
    const target = activeVideoElement || videos?.[activeVideoIndex] || videos?.[0];
    if (!target) return;

    if (!audioUnlocked || audioVolume <= 0) {
        target.dataset.userRequested = 'true';
        manuallyStartedVideos.add(target);
        unlockAudio(target, 1);
        playVideo(target);
    } else {
        audioVolume = 0;
        target.muted = true;
        mostrarControleDeSom(true);
    }
});
volumeRange.addEventListener('input', () => {
    const target = activeVideoElement || videos?.[activeVideoIndex] || videos?.[0];
    audioVolume = Number(volumeRange.value);
    if (audioVolume > 0) {
        audioUnlocked = true;
        if (target) {
            target.dataset.userRequested = 'true';
            manuallyStartedVideos.add(target);
            target.muted = false;
            target.volume = audioVolume;
            void target.play().catch(() => {});
        }
    } else if (target) {
        target.muted = true;
    }
    mostrarControleDeSom(true);
});
videoFileInput.addEventListener('change', () => {
    if (!authToken || !authenticatedUser) {
        solicitarAutenticacao('Entre na sua conta para publicar vídeos.');
        videoFileInput.value = '';
        return;
    }
    prepararPublicacao(videoFileInput.files?.[0]);
});
closeAuth.addEventListener('click', () => fecharAutenticacao(true));
authModal.addEventListener('click', event => {
    if (event.target === authModal) fecharAutenticacao(true);
});
authToggle.addEventListener('click', alternarModoAutenticacao);
if (authGoogleBtn) {
    authGoogleBtn.addEventListener('click', iniciarGoogleAuth);
}
authForgot.addEventListener('click', () => void solicitarRedefinicaoSenha());
authResendVerification.addEventListener('click', () => abrirEstadoVerificacaoEmail('resend'));
authContinueReset.addEventListener('click', () => abrirRedefinicaoSenha());
authRights.addEventListener('click', abrirDireitosSemLogin);
document.querySelector('.close-account-flow').addEventListener('click', fecharFluxoConta);
accountFlowModal.addEventListener('click', event => {
    if (event.target === accountFlowModal) fecharFluxoConta();
});
document.getElementById('reset-password-form').addEventListener('submit', event => {
    event.preventDefault();
    void concluirRedefinicaoSenha();
});
document.getElementById('resend-verification-form').addEventListener('submit', event => {
    event.preventDefault();
    void reenviarVerificacaoEmail();
});
document.getElementById('email-verification-login').addEventListener('click', () => {
    fecharFluxoConta();
    abrirAutenticacao();
});
document.getElementById('rights-request-code').addEventListener('click', () => void solicitarCodigoDireitos());
document.getElementById('account-rights-form').addEventListener('submit', event => {
    event.preventDefault();
    void concluirDireitosSemLogin();
});
document.getElementById('request-credentials-code').addEventListener('click', () => void solicitarCodigoCredenciais());
authForm.addEventListener('submit', event => {
    event.preventDefault();
    void enviarAutenticacao();
});
logoutButton.addEventListener('click', () => void sairDaConta());
closeProfile.addEventListener('click', fecharPerfil);
profileModal.addEventListener('click', event => {
    if (event.target === profileModal) fecharPerfil();
});
profileBack.addEventListener('click', fecharPerfil);
profileAvatar.addEventListener('click', () => abrirVisualizadorImagemPerfil('avatar'));
profileCover.addEventListener('click', event => {
    if (!event.target.closest('.profile-cover-upload')) abrirVisualizadorImagemPerfil('cover');
});
profileImageViewerClose.addEventListener('click', fecharVisualizadorImagemPerfil);
profileImageViewer.addEventListener('click', event => {
    if (event.target === profileImageViewer) fecharVisualizadorImagemPerfil();
});
profileImageViewerChange.addEventListener('click', () => {
    profileImageInput.dataset.imageType = profileImageViewerChange.dataset.imageType || 'avatar';
    fecharVisualizadorImagemPerfil();
    profileImageInput.click();
});
profileVideoViewerClose.addEventListener('click', fecharVisualizadorVideoPerfil);
profileVideoViewer.addEventListener('click', event => {
    if (event.target === profileVideoViewer) fecharVisualizadorVideoPerfil();
});
profileEdit.addEventListener('click', () => {
    profileSettingsMenu.hidden = true;
    profileSettings.setAttribute('aria-expanded', 'false');
    profileForm.hidden = !profileForm.hidden;
});
profileSettings.addEventListener('click', () => {
    const isOpen = !profileSettingsMenu.hidden;
    profileSettingsMenu.hidden = isOpen;
    profileSettings.setAttribute('aria-expanded', String(!isOpen));
});
profileAnalyticsToggle.addEventListener('click', () => {
    const isOpen = profileAnalytics.classList.toggle('expanded');
    profileAnalyticsToggle.setAttribute('aria-expanded', String(isOpen));
});
document.addEventListener('click', event => {
    if (!event.target.closest('.profile-identity')) {
        profileSettingsMenu.hidden = true;
        profileSettings.setAttribute('aria-expanded', 'false');
    }
    if (!event.target.closest('.profile-video-card')) {
        document.querySelectorAll('.profile-video-mobile-menu').forEach(menu => {
            menu.hidden = true;
        });
        document.querySelectorAll('.profile-video-menu-button').forEach(button => {
            button.setAttribute('aria-expanded', 'false');
        });
    }
});
document.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
        profileSettingsMenu.hidden = true;
        profileSettings.setAttribute('aria-expanded', 'false');
        document.querySelectorAll('.profile-video-mobile-menu').forEach(menu => {
            menu.hidden = true;
        });
        document.querySelectorAll('.profile-video-menu-button').forEach(button => {
            button.setAttribute('aria-expanded', 'false');
        });
    }
});
profileShare.addEventListener('click', compartilharPerfil);
profilePlaylists.addEventListener('click', () => void abrirPlaylists());
profileHiddenUsers.addEventListener('click', () => void abrirPessoas('hidden'));
profileFollow.addEventListener('click', () => void alternarSeguirPerfil());
profileAvatarUpload.addEventListener('click', () => {
    profileImageInput.dataset.imageType = 'avatar';
    profileImageInput.click();
});
profileImageInput.addEventListener('change', () => {
    const file = profileImageInput.files?.[0];
    if (!file) return;
    abrirEditorImagem(file);
});
profileCoverUpload.addEventListener('click', () => {
    profileImageInput.dataset.imageType = 'cover';
    profileImageInput.click();
});
document.querySelectorAll('.close-crop').forEach(button => button.addEventListener('click', fecharEditorImagem));
cropX.addEventListener('input', atualizarPreviaImagem);
cropY.addEventListener('input', atualizarPreviaImagem);
cropZoom.addEventListener('input', atualizarPreviaImagem);
cropImage.addEventListener('load', atualizarPreviaImagem);
cropImage.addEventListener('error', () => {
    fecharEditorImagem();
    profileError.textContent = 'Não foi possível abrir esta imagem. Escolha outro arquivo.';
    profileError.hidden = false;
});
cropImage.addEventListener('pointerdown', iniciarArrasteImagem);
cropImage.addEventListener('pointermove', moverArrasteImagem);
cropImage.addEventListener('pointerup', finalizarArrasteImagem);
cropImage.addEventListener('pointercancel', finalizarArrasteImagem);
cropImage.addEventListener('dragstart', event => event.preventDefault());
confirmCrop.addEventListener('click', () => void confirmarCorteImagem());
window.addEventListener('resize', atualizarPreviaImagem);
profileForm.addEventListener('submit', event => {
    event.preventDefault();
    void salvarPerfil();
});
document.getElementById('profile-account-settings').addEventListener('click', () => {
    profileSettingsMenu.hidden = true;
    document.getElementById('account-settings').hidden = !document.getElementById('account-settings').hidden;
    profileForm.hidden = true;
});
document.getElementById('manage-blocked-users').addEventListener('click', () => void abrirUsuariosBloqueados());
document.getElementById('manage-follow-requests').addEventListener('click', () => void abrirSolicitacoesSeguir());
document.getElementById('export-account-data').addEventListener('click', () => void exportarDadosConta());
document.getElementById('credentials-form').addEventListener('submit', event => {
    event.preventDefault();
    void atualizarCredenciaisConta();
});
document.getElementById('delete-account').addEventListener('click', () => void excluirConta());
document.getElementById('request-deletion-code').addEventListener('click', () => void solicitarCodigoExclusaoConta());
document.getElementById('profile-report').addEventListener('click', () => {
    if (profileTargetUserId) abrirDenuncia('user', profileTargetUserId);
});
document.getElementById('profile-block').addEventListener('click', () => void bloquearPerfilAtual());
document.getElementById('profile-edit-avatar').addEventListener('input', event => {
    editProfileAvatar.src = safeMediaUrl(event.target.value.trim()) || 'img/vibe-mark.png';
});
profileMessageButton.addEventListener('click', () => void abrirMensagensDiretas());
document.querySelector('.close-direct-messages').addEventListener('click', fecharMensagensDiretas);
directMessagesModal.addEventListener('click', event => {
    if (event.target === directMessagesModal) fecharMensagensDiretas();
});
directMessageForm.addEventListener('submit', event => {
    event.preventDefault();
    void enviarMensagemDireta();
});
directMessageInput.addEventListener('keydown', event => {
    if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
        event.preventDefault();
        void enviarMensagemDireta();
    }
});
document.querySelector('.close-legal').addEventListener('click', fecharModalLegal);
legalModal.addEventListener('click', event => {
    if (event.target === legalModal) fecharModalLegal();
});
document.querySelectorAll('[data-legal-document]').forEach(button => {
    button.addEventListener('click', event => {
        event.preventDefault();
        event.stopPropagation();
        abrirModalLegal(button.dataset.legalDocument);
    });
});
profileTabs.forEach(tab => {
    tab.addEventListener('click', () => void abrirPerfil(tab.dataset.profileTab || 'videos'));
});
profileLogout.addEventListener('click', () => void sairDaConta());
document.getElementById('profile-followers').addEventListener('click', () => void abrirPessoas('followers'));
document.getElementById('profile-following').addEventListener('click', () => void abrirPessoas('following'));
document.querySelector('.close-people').addEventListener('click', fecharPessoas);
document.querySelector('.close-playlists').addEventListener('click', fecharPlaylists);
playlistForm.addEventListener('submit', event => { event.preventDefault(); void criarPlaylist(); });
function fecharTelaDoTopo() {
    const telas = [
        [accountFlowModal, fecharFluxoConta],
        [authModal, () => fecharAutenticacao()],
        [profileModal, fecharPerfil],
        [directMessagesModal, fecharMensagensDiretas],
        [legalModal, fecharModalLegal],
        [notificationsModal, fecharNotificacoes],
        [videoOptionsModal, fecharOpcoesVideo],
        [profileImageViewer, fecharVisualizadorImagemPerfil],
        [peopleModal, fecharPessoas],
        [playlistsModal, fecharPlaylists],
        [reportModal, fecharDenuncia],
        [publishModal, fecharPublicacao],
        [cropModal, fecharEditorImagem],
        [interestsModal, fecharEscolhaInteresses],
        // Comentários dentro do detalhe fecham junto com o detalhe.
        [commentsModal, fecharComentarios, () => videoDetailOverlay.hidden],
        [videoDetailOverlay, fecharDetalheDoVideo, () => !videoDetailOverlay.hidden],
    ].filter(([elemento, , aberto]) => elemento
        && (aberto ? aberto() : elemento.classList.contains('active')));
    if (!telas.length) return false;
    const zIndex = elemento => {
        const valor = Number.parseInt(window.getComputedStyle(elemento).zIndex, 10);
        return Number.isFinite(valor) ? valor : 0;
    };
    telas.sort((a, b) => zIndex(a[0]) - zIndex(b[0])
        || (a[0].compareDocumentPosition(b[0]) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
    telas[telas.length - 1][1]();
    return true;
}

document.addEventListener('keydown', event => {
    if (!publishProgress.hidden) {
        event.preventDefault();
        return;
    }
    if (!videoDetailOverlay.hidden && event.key !== 'Escape') {
        if (event.key === 'ArrowUp' && !event.target.matches('input, textarea')) {
            videoDetailPrevious.click();
            return;
        }
        if (event.key === 'ArrowDown' && !event.target.matches('input, textarea')) {
            videoDetailNext.click();
            return;
        }
    }
    if (event.key !== 'Escape') return;
    if (commentsList.querySelector('.comment-menu-items:not([hidden])')) {
        fecharMenusComentario();
        return;
    }
    if (!commentEmojiPicker.hidden) {
        fecharSeletorEmoji();
        return;
    }
    fecharTelaDoTopo();
});

sendComment.addEventListener('click', () => void adicionarComentario());
commentInput.addEventListener('keydown', e => {
    if (e.key === 'Enter') {
        void adicionarComentario();
    }
});
commentEmojiButton.addEventListener('click', () => {
    commentEmojiPicker.hidden = !commentEmojiPicker.hidden;
    commentEmojiButton.setAttribute('aria-expanded', String(!commentEmojiPicker.hidden));
});
commentEmojiPicker.addEventListener('emoji-click', event => {
    const emoji = event.detail?.unicode;
    if (!emoji) return;
    const start = commentInput.selectionStart;
    const end = commentInput.selectionEnd;
    commentInput.setRangeText(emoji, start, end, 'end');
    fecharSeletorEmoji();
    commentInput.focus();
});
document.addEventListener('click', event => {
    if (!commentEmojiPicker.contains(event.target) && !commentEmojiButton.contains(event.target)) {
        fecharSeletorEmoji();
    }
    if (!event.target.closest('.comment-menu')) fecharMenusComentario();
});

function fecharSeletorEmoji() {
    commentEmojiPicker.hidden = true;
    commentEmojiButton.setAttribute('aria-expanded', 'false');
}

container.addEventListener('click', e => {
    const profileLink = e.target.closest('.profile-link');
    if (profileLink?.dataset.userId) {
        void abrirPerfil('videos', profileLink.dataset.userId);
        return;
    }
    const likeButton = e.target.closest('.sidebar-icon.like');
    const favoriteButton = e.target.closest('.sidebar-icon.favorite');
    const commentButton = e.target.closest('.sidebar-icon.comment');
    const shareButton = e.target.closest('.sidebar-icon.share');
    const moreButton = e.target.closest('.sidebar-icon.more');
    const followButton = e.target.closest('.video-follow');

    if (followButton) {
        e.stopPropagation();
        void alternarSeguirNoFeed(followButton);
        return;
    }
    if (moreButton) {
        optionsVideo = moreButton.closest('.video-container')?.querySelector('video') || null;
        const currentData = feedVideos.find(item => String(item.id) === String(optionsVideo?.dataset.videoId));
        const downloadOption = videoOptionsModal.querySelector('[data-video-option="download"]');
        downloadOption.hidden = currentData?.allowDownloads === false;
        videoOptionsModal.classList.add('active');
        videoOptionsModal.setAttribute('aria-hidden', 'false');
        return;
    }

    if (likeButton) {
        void toggleLike(likeButton);
        return;
    }

    if (favoriteButton) {
        void toggleFavorite(favoriteButton);
        return;
    }

    if (commentButton) {
        const video = e.target.closest('.video-container')?.querySelector('video');
        if (video) void abrirComentarios(video);
        return;
    }

    if (shareButton) {
        const video = e.target.closest('.video-container')?.querySelector('video');
        if (!video) return;
        compartilharVideo(video);
    }
});

videoDetailContent.addEventListener('click', event => {
    const profileLink = event.target.closest('.profile-link');
    if (profileLink?.dataset.userId) {
        fecharDetalheDoVideo();
        void abrirPerfil('videos', profileLink.dataset.userId);
        return;
    }
    const card = event.target.closest('.video-container');
    if (!card) return;
    const video = card.querySelector('video');
    const likeButton = event.target.closest('.sidebar-icon.like');
    const favoriteButton = event.target.closest('.sidebar-icon.favorite');
    const commentButton = event.target.closest('.sidebar-icon.comment');
    const shareButton = event.target.closest('.sidebar-icon.share');
    const moreButton = event.target.closest('.sidebar-icon.more');
    const followButton = event.target.closest('.video-follow');

    if (followButton) void alternarSeguirNoFeed(followButton);
    else if (moreButton) {
        optionsVideo = video;
        videoOptionsModal.querySelector('[data-video-option="download"]').hidden = detailVideoItems[detailVideoIndex]?.allowDownloads === false;
        videoOptionsModal.classList.add('active');
        videoOptionsModal.setAttribute('aria-hidden', 'false');
    } else if (likeButton) void toggleLike(likeButton);
    else if (favoriteButton) void toggleFavorite(favoriteButton);
    else if (commentButton) void abrirComentarios(video);
    else if (shareButton) compartilharVideo(video);
});

// --- 5. Vídeos ---

function unlockAudio(video, volume = 1) {
    audioUnlocked = true;
    audioVolume = Math.max(0, Math.min(1, Number(volume) || 0));
    if (typeof mostrarControleDeSom === 'function') mostrarControleDeSom(false);
    if (video) {
        video.muted = audioVolume <= 0;
        video.volume = audioVolume;
    }
}

function alternarReproducao(video) {
    video.dataset.userRequested = 'true';
    manuallyStartedVideos.add(video);
    if (!audioUnlocked || video.muted) {
        unlockAudio(video);
        playVideo(video);
        return;
    }

    if (video.paused) {
        playVideo(video);
    } else {
        video.pause();
        setPlayIconState(video, false);
    }
}

function configurarVideo(video) {
    if (video.dataset.eventsBound === 'true') return;
    video.dataset.eventsBound = 'true';
    const videoContainer = video.closest('.video-container');

    // Indica carregamento sem bloquear os controles e remove o estado assim
    // que o navegador tiver dados suficientes para continuar reproduzindo.
    const marcarBuffering = () => videoContainer?.classList.add('is-buffering');
    const removerBuffering = () => videoContainer?.classList.remove('is-buffering');
    video.addEventListener('waiting', marcarBuffering);
    video.addEventListener('stalled', marcarBuffering);
    video.addEventListener('canplay', removerBuffering);
    video.addEventListener('playing', removerBuffering);
    video.addEventListener('error', removerBuffering);

    let clickTimeout = null;
    const doubleClickThreshold = 250;

    // --- Gesto de velocidade: segurar a lateral acelera para 2x ---
    // Segurar a lateral esquerda/direita por ~300ms acelera; soltar volta
    // para 1x. Ainda segurando, arrastar para baixo trava o 2x; repetir o
    // gesto destrava. Arrastar sem segurar antes continua rolando o feed:
    // qualquer movimento relevante antes dos 300ms cancela o gesto.
    const speedIndicator = videoContainer?.querySelector('.speed-indicator');
    const HOLD_MS = 300;
    const LOCK_DRAG_PX = 60;
    const MOVE_CANCEL_PX = 12;
    let speedLocked = false;
    let holdActive = false;
    let unlockedThisPress = false;
    let lockToggledThisPress = false;
    let holdTimer = null;
    let activePointerId = null;
    let pressStartX = 0;
    let pressStartY = 0;
    let suppressClickUntil = 0;

    const applySpeed = () => {
        const accelerated = speedLocked || (holdActive && !unlockedThisPress);
        video.playbackRate = accelerated ? 2 : 1;
        if (speedIndicator) {
            speedIndicator.classList.toggle('active', accelerated);
            speedIndicator.classList.toggle('is-locked', speedLocked);
            speedIndicator.textContent = speedLocked ? '2x travado' : '2x';
        }
    };

    const resetSpeed = () => {
        clearTimeout(holdTimer);
        holdTimer = null;
        activePointerId = null;
        holdActive = false;
        speedLocked = false;
        unlockedThisPress = false;
        lockToggledThisPress = false;
        applySpeed();
    };
    resetSpeedByVideo.set(video, resetSpeed);

    const endPress = event => {
        if (activePointerId === null || event.pointerId !== activePointerId) return;
        clearTimeout(holdTimer);
        holdTimer = null;
        if (holdActive) {
            // Soltar depois de acelerar não pode pausar nem curtir: o clique
            // que o navegador dispara em seguida é ignorado.
            suppressClickUntil = Date.now() + 700;
            clearTimeout(clickTimeout);
            clickTimeout = null;
        }
        holdActive = false;
        activePointerId = null;
        unlockedThisPress = false;
        lockToggledThisPress = false;
        applySpeed();
    };

    video.addEventListener('pointerdown', event => {
        if (!event.isPrimary || (event.pointerType === 'mouse' && event.button !== 0)) return;
        const rect = video.getBoundingClientRect();
        if (!rect.width) return;
        const ratio = (event.clientX - rect.left) / rect.width;
        // Só as laterais (30% de cada lado); o centro continua só no clique.
        // Botões e barra de progresso são irmãos do vídeo, então pressionar
        // sobre eles nunca chega aqui.
        if (ratio > 0.3 && ratio < 0.7) return;
        activePointerId = event.pointerId;
        pressStartX = event.clientX;
        pressStartY = event.clientY;
        lockToggledThisPress = false;
        unlockedThisPress = false;
        clearTimeout(holdTimer);
        holdTimer = setTimeout(() => {
            holdTimer = null;
            if (activePointerId !== event.pointerId) return;
            holdActive = true;
            try { video.setPointerCapture(event.pointerId); } catch { /* toque já captura */ }
            applySpeed();
        }, HOLD_MS);
    });

    video.addEventListener('pointermove', event => {
        if (activePointerId === null || event.pointerId !== activePointerId) return;
        const deltaX = event.clientX - pressStartX;
        const deltaY = event.clientY - pressStartY;
        if (!holdActive) {
            // Começou a arrastar antes de segurar: é rolagem do feed.
            if (Math.hypot(deltaX, deltaY) > MOVE_CANCEL_PX) {
                clearTimeout(holdTimer);
                holdTimer = null;
                activePointerId = null;
            }
            return;
        }
        if (!lockToggledThisPress && deltaY >= LOCK_DRAG_PX) {
            lockToggledThisPress = true;
            if (speedLocked) {
                speedLocked = false;
                unlockedThisPress = true;
            } else {
                speedLocked = true;
            }
            applySpeed();
        }
    });

    // Depois que o 2x ativou, o arrasto para baixo é do gesto, não do feed.
    video.addEventListener('touchmove', event => {
        if (holdActive) event.preventDefault();
    }, { passive: false });

    video.addEventListener('pointerup', endPress);
    video.addEventListener('pointercancel', endPress);
    video.addEventListener('contextmenu', event => {
        if (activePointerId !== null || holdActive) event.preventDefault();
    });

    video.addEventListener('click', event => {
        if (Date.now() < suppressClickUntil) {
            event.preventDefault();
            clearTimeout(clickTimeout);
            clickTimeout = null;
            return;
        }
        // Inicia dentro do gesto do usuário, sem adiar a autorização de áudio.
        if (!audioUnlocked || (video === videos[0] && !manuallyStartedVideos.has(video))) {
            alternarReproducao(video);
            return;
        }

        if (clickTimeout) {
            clearTimeout(clickTimeout);
        }

        clickTimeout = setTimeout(() => {
            clickTimeout = null;
            alternarReproducao(video);
        }, doubleClickThreshold);
    });

    const progressBar = getProgressBar(video);
    if (progressBar) {
        let draggingProgress = false;
        let pendingSeekTime = null;
        let resumeAfterSeek = false;
        const getSeekTime = event => {
            const range = getProgressRange(video);
            if (!range) return null;
            const rect = progressBar.getBoundingClientRect();
            if (!rect.width) return null;
            const percentage = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
            return range.start + percentage * (range.end - range.start);
        };
        const markAsUserRequested = () => {
            manuallyStartedVideos.add(video);
            video.dataset.userRequested = 'true';
        };
        progressBar.addEventListener('pointerdown', event => {
            if (!event.isPrimary || (event.pointerType === 'mouse' && event.button !== 0)) return;
            event.preventDefault();
            event.stopPropagation();
            markAsUserRequested();
            const seekTime = getSeekTime(event);
            if (seekTime === null) return;

            draggingProgress = true;
            resumeAfterSeek = !video.paused;
            if (resumeAfterSeek) video.pause();
            pendingSeekTime = seekTime;
            atualizarBarraProgresso(video, pendingSeekTime);
            progressBar.setPointerCapture?.(event.pointerId);
        }, true);
        progressBar.addEventListener('pointermove', event => {
            if (!draggingProgress) return;
            event.preventDefault();
            event.stopPropagation();
            const seekTime = getSeekTime(event);
            if (seekTime === null) return;
            pendingSeekTime = seekTime;
            atualizarBarraProgresso(video, pendingSeekTime);
        });
        const stopDragging = event => {
            if (!draggingProgress) return;
            event?.preventDefault();
            event?.stopPropagation();
            draggingProgress = false;
            if (pendingSeekTime !== null) {
                video.currentTime = pendingSeekTime;
                atualizarBarraProgresso(video, pendingSeekTime);
            }
            pendingSeekTime = null;
            if (resumeAfterSeek) playVideo(video);
            resumeAfterSeek = false;
            if (event?.pointerId !== undefined) progressBar.releasePointerCapture?.(event.pointerId);
        };
        progressBar.addEventListener('pointerup', stopDragging);
        progressBar.addEventListener('pointercancel', stopDragging);
        progressBar.addEventListener('click', event => {
            event.preventDefault();
            event.stopPropagation();
        });
    }

    video.addEventListener('dblclick', event => {
        event.preventDefault();
        if (holdActive || Date.now() < suppressClickUntil) return;
        clearTimeout(clickTimeout);
        clickTimeout = null;
        const likeButton = video.parentElement.querySelector('.sidebar-icon.like');
        if (likeButton && !likeButton.querySelector('i').classList.contains('liked')) {
            void toggleLike(likeButton, true);
        }

        const likeIcon = likeButton?.querySelector('i');
        if (!likeIcon) return;

        const likeRect = likeIcon.getBoundingClientRect();
        const heart = document.createElement('i');
        heart.className = 'ri-heart-fill floating-heart';
        heart.style.left = `${event.clientX}px`;
        heart.style.top = `${event.clientY}px`;
        document.body.appendChild(heart);

        const deltaX = likeRect.left + likeRect.width / 2 - event.clientX;
        const deltaY = likeRect.top + likeRect.height / 2 - event.clientY;
        const heartAnimation = heart.animate([
            {
                transform: 'translate(-50%, -50%) scale(0) rotate(-15deg)',
                opacity: 1,
                offset: 0,
            },
            {
                transform: 'translate(-50%, -50%) scale(1.2) rotate(10deg)',
                opacity: 1,
                offset: 0.3,
            },
            {
                transform: `translate(calc(-50% + ${deltaX}px), calc(-50% + ${deltaY}px)) scale(.35) rotate(0deg)`,
                opacity: 0,
            },
        ], { duration: 800, easing: 'ease-out', fill: 'forwards' });
        heartAnimation.onfinish = () => heart.remove();
    });

    video.addEventListener('timeupdate', () => atualizarBarraProgresso(video));
    bindProgressAnimation(video);
    video.addEventListener('timeupdate', () => {
        const progress = video.duration ? video.currentTime / video.duration : 0;
        if (progress >= 0.5 && video.dataset.halfWatched !== 'true') {
            video.dataset.halfWatched = 'true';
            if (typeof registrarSinalVideo === 'function') registrarSinalVideo(video, 1);
        }
        if (progress >= 0.9 && !completedVideos.has(video)) {
            completedVideos.add(video);
            if (typeof registrarSinalVideo === 'function') registrarSinalVideo(video, 2);
        } else if (video.currentTime < 0.2 && completedVideos.has(video)) {
            completedVideos.delete(video);
            video.dataset.halfWatched = 'false';
        }
    });
}

function adicionarEventosVideos() {
    videos.forEach(video => configurarVideo(video));
}

function marcarVideoIndisponivel(video) {
    if (!video || video.dataset.unavailable === 'true') return;
    video.dataset.unavailable = 'true';
    video.pause();
    video.closest('.video-container')?.classList.add('media-unavailable');
    playbackAttempts.delete(video);
    if (activeVideoElement === video) activeVideoElement = null;
}

function playVideo(video) {
    if (videos && video === videos[0] && !manuallyStartedVideos.has(video)) {
        pauseVideo(video);
        setPlayIconState(video, false);
        return;
    }
    const attempt = {};
    playbackAttempts.set(video, attempt);
    const currentVolume = typeof audioVolume === 'number' ? audioVolume : 1;
    video.muted = typeof audioVolume === 'number' ? (!audioUnlocked || currentVolume <= 0) : false;
    video.volume = currentVolume;
    video.play().then(() => {
        if (playbackAttempts.get(video) !== attempt) return;
        audioUnlocked = true;
        registrarVisualizacao(video);
        setPlayIconState(video, !video.paused);
    }).catch(error => {
        if (playbackAttempts.get(video) !== attempt) return;
        if (error.name === 'AbortError') return;
        if (video.error || error.name === 'NotSupportedError' || error.name === 'DecodeError') {
            marcarVideoIndisponivel(video);
            return;
        }
        setPlayIconState(video, false);
        if (error.name === 'NotAllowedError') {
            audioUnlocked = false;
            audioVolume = 0;
            setFeedStatus('O navegador bloqueou o som automático. Use o controle de áudio para liberar o som.');
            if (typeof mostrarControleDeSom === 'function') mostrarControleDeSom(true);
            video.muted = true;
            video.play().then(() => {
                if (playbackAttempts.get(video) === attempt) {
                    registrarVisualizacao(video);
                    setPlayIconState(video, !video.paused);
                }
            }).catch(() => {
                if (playbackAttempts.get(video) === attempt) setPlayIconState(video, false);
            });
        } else if (video.dataset.userRequested === 'true') {
            setFeedStatus('Não foi possível reproduzir este vídeo. Clique para tentar novamente.', { visible: true });
        }
    });
}

function pauseVideo(video) {
    if (!video) return;
    resetSpeedByVideo.get(video)?.();
    playbackAttempts.delete(video);
    const playIcon = getPlayIcon(video);
    video.pause();
    video.currentTime = 0;
    video.muted = true;
    if (playIcon) playIcon.classList.add('active');
}

function registrarVisualizacao(video) {
    const videoId = video?.dataset.videoId;
    if (!videoId || video.dataset.isDemo === 'true' || viewedVideoIds.has(videoId)) return;
    viewedVideoIds.add(videoId);
    void apiRequest(`/videos/${videoId}/view`, { method: 'POST' }).then(payload => {
        const count = Number(payload.data?.view_count) || 0;
        const feedVideo = feedVideos.find(item => String(item.id) === String(videoId));
        if (feedVideo) feedVideo.view_count = count;
    }).catch(() => {
        viewedVideoIds.delete(videoId);
    });
}

function posicionarControleAudio(videoContainer) {
    const videoInfo = videoContainer?.querySelector('.video-info');
    if (!videoInfo) return;
    const aplicar = () => {
        // O primeiro vídeo pode ainda estar calculando fontes e quebras de linha.
        // Medir em dois frames garante que o controle use a altura final do texto.
        // Mantém o ícone alinhado próximo ao início do nome, sem considerar o rodapé.
        videoContainer.style.setProperty('--audio-top-offset', `${Math.max(0, videoInfo.offsetTop - 40)}px`);
    };
    requestAnimationFrame(() => requestAnimationFrame(aplicar));
}

const observerOptions = {
    root: container,
    rootMargin: '0px',
    threshold: 0.6
};

const videoObserver = new IntersectionObserver(entries => {
    entries.forEach(entry => {
        const video = entry.target.querySelector('video');
        if (!video) return;

        const videoIndex = Array.from(videos).indexOf(video);
        if (videoIndex < 0) return;

        if (entry.isIntersecting) {
            const videoContainer = video.closest('.video-container');
            if (videoContainer) {
                videoContainer.appendChild(audioControl);
                audioControl.classList.remove('is-hidden', 'expanded');
                posicionarControleAudio(videoContainer);
            }
            if (commentsModal.classList.contains('active') && activeVideoElement && activeVideoElement !== video) {
                void abrirComentarios(video);
            }
            if (activeVideoIndex >= 0 && activeVideoIndex !== videoIndex) {
                const previousVideo = videos[activeVideoIndex];
                if (previousVideo && previousVideo !== video) {
                    pauseVideo(previousVideo);
                }
            }
            activeVideoIndex = videoIndex;
            activeVideoElement = video;
            resetSpeedByVideo.get(video)?.();
            video.preload = 'auto';
            const nextVideo = videos[videoIndex + 1];
            if (nextVideo && nextVideo.preload === 'metadata') nextVideo.preload = 'auto';
            const visitCount = Number(video.dataset.visitCount) || 0;
            video.dataset.visitCount = String(visitCount + 1);
            if (visitCount > 0 && typeof registrarSinalVideo === 'function') registrarSinalVideo(video, 2);
            playVideo(video);
        } else if (activeVideoIndex === videoIndex) {
            pauseVideo(video);
            activeVideoIndex = -1;
        }
    });
}, observerOptions);

const audioInfoObserver = typeof ResizeObserver === 'function'
    ? new ResizeObserver(entries => entries.forEach(entry => posicionarControleAudio(entry.target.closest('.video-container'))))
    : null;

function ativarObservador() {
    const videoContainers = document.querySelectorAll('.video-container');
    videoObserver.disconnect();
    audioInfoObserver?.disconnect();
    videoContainers.forEach(videoContainer => {
        videoObserver.observe(videoContainer);
        const info = videoContainer.querySelector('.video-info');
        if (info) audioInfoObserver?.observe(info);
    });
}

function setFeedStatus(message, { visible = false } = {}) {
    feedStatus.textContent = visible ? '' : message;
    if (visible) {
        feedNoticeText.textContent = message;
        feedNotice.hidden = false;
    }
}

function refreshVideoBindings() {
    videos = container.querySelectorAll('video');
    adicionarEventosVideos();
    ativarObservador();
}

function showEmptyFeed(message) {
    const emptyMessage = document.createElement('p');
    emptyMessage.className = 'feed-message';
    emptyMessage.textContent = message;
    container.replaceChildren(emptyMessage);
}

// Esqueleto pulsante no formato do conteúdo que está carregando.
// O invólucro anuncia o carregamento uma vez (role=status); os blocos
// são decorativos (aria-hidden) e somem quando o conteúdo real entra.
function criarEsqueleto(tipo, rotulo) {
    const wrapper = document.createElement('div');
    wrapper.className = `skeleton-wrap skeleton-${tipo}`;
    wrapper.setAttribute('role', 'status');
    wrapper.setAttribute('aria-label', rotulo);
    wrapper.setAttribute('aria-busy', 'true');
    const bloco = (classe) => {
        const element = document.createElement('div');
        element.className = `skeleton-block ${classe}`;
        element.setAttribute('aria-hidden', 'true');
        return element;
    };
    if (tipo === 'feed') {
        const info = document.createElement('div');
        info.className = 'skeleton-feed-info';
        info.append(bloco('skeleton-line skeleton-line-short'), bloco('skeleton-line'));
        const acoes = document.createElement('div');
        acoes.className = 'skeleton-feed-actions';
        acoes.append(bloco('skeleton-circle'), bloco('skeleton-circle'), bloco('skeleton-circle'), bloco('skeleton-circle'));
        wrapper.append(info, acoes);
    } else if (tipo === 'grade') {
        for (let i = 0; i < 9; i += 1) wrapper.appendChild(bloco('skeleton-cell'));
    } else if (tipo === 'comentarios') {
        for (let i = 0; i < 4; i += 1) {
            const linha = document.createElement('div');
            linha.className = 'skeleton-comment';
            const textos = document.createElement('div');
            textos.className = 'skeleton-comment-lines';
            textos.append(bloco('skeleton-line skeleton-line-short'), bloco('skeleton-line'), bloco('skeleton-line skeleton-line-medium'));
            linha.append(bloco('skeleton-avatar'), textos);
            wrapper.appendChild(linha);
        }
    } else { // linhas: notificações, playlists, histórico, moderação
        for (let i = 0; i < 5; i += 1) {
            const linha = document.createElement('div');
            linha.className = 'skeleton-row';
            linha.append(bloco('skeleton-avatar'), bloco('skeleton-line'));
            wrapper.appendChild(linha);
        }
    }
    return wrapper;
}

function mostrarEsqueleto(alvo, tipo, rotulo) {
    alvo.replaceChildren(criarEsqueleto(tipo, rotulo));
}

function showTextMessage(target, message) {
    const messageElement = document.createElement('p');
    messageElement.className = 'notifications-empty';
    messageElement.textContent = message;
    target.replaceChildren(messageElement);
}

function embaralharFeed(items) {
    const shuffledItems = [...items];
    for (let currentIndex = shuffledItems.length - 1; currentIndex > 0; currentIndex -= 1) {
        const randomIndex = Math.floor(Math.random() * (currentIndex + 1));
        [shuffledItems[currentIndex], shuffledItems[randomIndex]] = [shuffledItems[randomIndex], shuffledItems[currentIndex]];
    }
    return shuffledItems;
}

function loadDemoFeed(statusMessage, { randomize = false } = {}) {
    isUsingDemoFeed = true;
    nextFeedUrl = null;
    feedVideos = randomize ? embaralharFeed(getDemoVideos()) : ordenarFeedPorInteresses(getDemoVideos());
    renderVideos(feedVideos);
    refreshVideoBindings();
    setFeedStatus(statusMessage);
}

function getDemoVideos() {
    let savedLikes = {};
    let savedFavorites = {};
    let savedShares = {};
    try {
        savedLikes = JSON.parse(localStorage.getItem('vibe_demo_likes') || '{}') || {};
        savedFavorites = JSON.parse(localStorage.getItem('vibe_demo_favorites') || '{}') || {};
        savedShares = JSON.parse(localStorage.getItem('vibe_demo_shares') || '{}') || {};
    } catch { /* O feed continua disponível se o armazenamento estiver bloqueado. */ }
    return videoData.map((video, index) => ({
        ...video,
        id: `demo-${index}`,
        isDemo: true,
        isLiked: savedLikes[video.src] === true,
        likes: video.likes + (savedLikes[video.src] === true ? 1 : 0),
        isFavorite: savedFavorites[video.src] === true,
        favorites: savedFavorites[video.src] === true ? 1 : 0,
        shares: Number(savedShares[video.src]) || 0,
        view_count: Number(video.view_count) || 0,
    }));
}

async function loadInitialFeed(mode = feedMode, { randomize = false } = {}) {
    feedMode = mode;
    isLoadingFeed = true;
    setFeedStatus('Carregando vídeos.');
    if (!container.querySelector('.video-container')) {
        mostrarEsqueleto(container, 'feed', 'Carregando vídeos');
    }

    try {
        const payload = await fetchFeedPage(null, { feed: feedMode });
        const apiVideos = payload.data.map(normalizeApiVideo);
        nextFeedUrl = payload.links?.next || null;
        isUsingDemoFeed = false;

        if (apiVideos.length === 0 && useDemoFallback) {
            loadDemoFeed('Nenhum vídeo publicado ainda. Exibindo vídeos de demonstração.', { randomize });
            return;
        }

        feedVideos = randomize ? embaralharFeed(apiVideos) : ordenarFeedPorInteresses(apiVideos);
        await carregarVideoCompartilhado();
        if (useDemoFallback && apiVideos.length < FEED_PAGE_SIZE) {
            const apiSources = new Set(apiVideos.map(video => video.src));
            feedVideos.push(...getDemoVideos().filter(video => !apiSources.has(video.src)));
            feedVideos = randomize ? embaralharFeed(feedVideos) : ordenarFeedPorInteresses(feedVideos);
            nextFeedUrl = null;
            setFeedStatus(`${apiVideos.length} vídeo(s) da API e demonstrações locais carregados.`);
        }
        if (feedVideos.length === 0) {
            showEmptyFeed('Ainda não há vídeos publicados.');
            setFeedStatus('Ainda não há vídeos publicados.');
            return;
        }

        renderVideos(feedVideos);
        refreshVideoBindings();
        if (new URLSearchParams(window.location.search).has('v')) {
            requestAnimationFrame(() => container.firstElementChild?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
        } else if (randomize) {
            container.scrollTo({ top: 0, behavior: 'auto' });
        }
        if (feedMode === 'following' && !authenticatedUser) {
            setFeedStatus('Entre para ver vídeos de quem você segue.', { visible: true });
        } else {
            setFeedStatus(`${feedVideos.length} vídeos carregados.`);
        }
    } catch (error) {
        console.error(error);

        if (useDemoFallback) {
            loadDemoFeed('Não foi possível conectar à API. Exibindo vídeos de demonstração.', { randomize });
            return;
        }

        showEmptyFeed('Não foi possível carregar o feed. Tente novamente em instantes.');
    setFeedStatus('Não foi possível carregar o feed.', { visible: true });
    } finally {
        isLoadingFeed = false;
    }
}

async function carregarVideoCompartilhado() {
    if (deepLinkHandled) return;
    const videoId = new URLSearchParams(window.location.search).get('v');
    if (!videoId) {
        deepLinkHandled = true;
        return;
    }
    deepLinkHandled = true;
    if (!/^\d+$/.test(videoId)) return;
    try {
        const payload = await apiRequest(`/videos/${videoId}`, { includeAuth: Boolean(authToken) });
        const sharedVideo = normalizeApiVideo(payload.data || payload);
        feedVideos = [sharedVideo, ...feedVideos.filter(video => String(video.id) !== String(sharedVideo.id))];
    } catch (error) {
        setFeedStatus(error.message || 'Este vídeo não está disponível.', { visible: true });
    }
}

async function loadMoreFeed() {
    if (isLoadingFeed || isUsingDemoFeed || !nextFeedUrl) return;

    isLoadingFeed = true;
    setFeedStatus('Carregando mais vídeos.');
    const esqueletoMais = criarEsqueleto('feed', 'Carregando mais vídeos');
    esqueletoMais.classList.add('skeleton-feed-more');
    container.appendChild(esqueletoMais);

    try {
        const payload = await fetchFeedPage(nextFeedUrl);
        const moreVideos = payload.data.map(normalizeApiVideo);
        nextFeedUrl = payload.links?.next || null;

        if (moreVideos.length === 0) {
            setFeedStatus('Você chegou ao fim do feed.');
            return;
        }

        feedVideos.push(...moreVideos);
        renderVideos(moreVideos, true);
        refreshVideoBindings();
        setFeedStatus(`${moreVideos.length} vídeos adicionais carregados.`);
    } catch (error) {
        console.error(error);
        setFeedStatus('Não foi possível carregar mais vídeos.', { visible: true });
    } finally {
        esqueletoMais.remove();
        isLoadingFeed = false;
    }
}

function handleFeedScroll() {
    const remainingScroll = container.scrollHeight - container.scrollTop - container.clientHeight;
    if (remainingScroll < container.clientHeight * 2) {
        void loadMoreFeed();
    }
}

async function initVideos() {
    container.addEventListener('scroll', handleFeedScroll, { passive: true });
    await loadInitialFeed();
}

function setAuthError(message = '') {
    authError.textContent = message;
    authError.hidden = message === '';
}

function atualizarInterfaceAutenticacao() {
    const isAuthenticated = Boolean(authenticatedUser);
    const avatarUrl = isAuthenticated ? safeMediaUrl(authenticatedUser.avatar_url) : '';
    const showAvatar = Boolean(avatarUrl) && profileNavAvatar.dataset.failedUrl !== avatarUrl;
    profileNavAvatar.hidden = !showAvatar;
    btnProfile.querySelector('i').hidden = showAvatar;
    if (showAvatar && profileNavAvatar.src !== avatarUrl) profileNavAvatar.src = avatarUrl;
    btnProfile.querySelector('span').textContent = isAuthenticated ? 'EU' : 'Entrar';
    authAccount.hidden = !isAuthenticated || legalSetupPending;
    authForm.hidden = isAuthenticated && !legalSetupPending;
    if (notificationTabModeration) notificationTabModeration.hidden = !isAuthenticated || authenticatedUser.is_moderator !== true;

    if (isAuthenticated) {
        const username = authenticatedUser.username || authenticatedUser.name;
        authUserName.textContent = username.startsWith('@') ? username : `@${username}`;
    }
}

profileNavAvatar.addEventListener('error', () => {
    profileNavAvatar.dataset.failedUrl = profileNavAvatar.src;
    profileNavAvatar.hidden = true;
    btnProfile.querySelector('i').hidden = false;
});

let profileTargetUserId = null;
let viewingOwnProfile = true;
let profileActiveTab = 'videos';
let directMessageRecipientId = null;
let directMessageThread = [];
let directMessageRequestId = 0;
let directMessagePollTimer = null;

function abrirModalLegal(documentType) {
    const legalDocuments = {
        terms: {
            title: 'Termos de Uso e Diretrizes da Comunidade',
            sections: [
                ['1. Uso e elegibilidade', [
                    'O Vibe pode ser utilizado somente por pessoas com 14 anos completos ou mais. Ao criar uma conta, você declara que as informações fornecidas são verdadeiras e que manterá suas credenciais em segurança.',
                    'Você é responsável pelas atividades realizadas em sua conta e deve respeitar a legislação brasileira, inclusive o Marco Civil da Internet e a legislação de direitos autorais.',
                ]],
                ['2. Conteúdo e direitos autorais', [
                    'Você deve publicar apenas vídeos, áudios, imagens, textos e demais materiais que tenha criado ou para os quais possua autorização e licença suficientes. Atribuir crédito não substitui autorização quando ela for exigida.',
                    'Você mantém a titularidade do conteúdo que publica. A licença técnica necessária à operação do Vibe está descrita na Autorização de Uso de Imagem, Voz e Conteúdo e pode ser revogada pela exclusão do conteúdo ou da conta, observadas cópias de segurança e obrigações legais.',
                    'O Vibe poderá remover conteúdo mediante solicitação válida de titular de direitos ou determinação de autoridade competente, assegurando canal de contestação quando aplicável.',
                ]],
                ['3. Diretrizes da comunidade', [
                    'É proibido publicar conteúdo ilícito, ameaças, perseguição, assédio, discurso de ódio, exploração sexual, nudez não consentida, violência real, fraude, spam, violação de privacidade ou material que explore menores.',
                    'Não publique dados pessoais de terceiros sem base legal ou autorização. Denúncias podem ser analisadas por moderadores e resultar em remoção de conteúdo, restrição ou suspensão de conta.',
                ]],
                ['4. Responsabilidade e disponibilidade', [
                    'O criador é responsável pela legalidade, precisão e permissões do material que envia. O Vibe fornece ferramentas de publicação e interação, mas não endossa opiniões de usuários.',
                    'O serviço pode sofrer interrupções para manutenção, segurança ou cumprimento legal. O Vibe não garante alcance, recomendações ou disponibilidade ininterrupta.',
                ]],
                ['5. Moderação, encerramento e alterações', [
                    'Podemos restringir conteúdo ou contas diante de violação destes termos, risco a pessoas, fraude ou ordem legal, com registro das medidas e canal de contato para revisão.',
                    'Alterações materiais destes termos serão informadas no serviço. A versão e o momento do aceite ficam registrados na conta.',
                ]],
            ],
        },
        privacy: {
            title: 'Política de Privacidade (LGPD)',
            sections: [
                ['1. Dados tratados', [
                    'Tratamos dados cadastrais e de autenticação, como nome, nome de usuário, e-mail, data de nascimento e identificadores de login social; conteúdo publicado, comentários, mensagens e interações; métricas de visualização, curtidas, compartilhamentos e registros técnicos de segurança.',
                    'A localização GPS é opcional e só é usada quando você autoriza o acesso e escolhe associá-la a uma publicação. A permissão pode ser negada no dispositivo.',
                    'Endereço IP e registros de acesso podem ser tratados para segurança, prevenção de abuso e cumprimento do Marco Civil da Internet, pelo prazo legal aplicável.',
                ]],
                ['2. Finalidades e bases legais', [
                    'Usamos os dados para criar e proteger a conta, exibir o feed e perfis, permitir publicação e interação, personalizar recomendações, atender solicitações do titular, prevenir fraude e cumprir obrigações legais. O tratamento se baseia na execução do serviço, consentimento quando solicitado, legítimo interesse avaliado e cumprimento de obrigação legal.',
                ]],
                ['3. Compartilhamento e armazenamento', [
                    'Dados podem ser processados por fornecedores de hospedagem, banco de dados, envio de e-mail, autenticação Google e armazenamento/transcodificação de mídia, estritamente para operação do Vibe e sob medidas contratuais de segurança. Não vendemos dados pessoais.',
                    'Os dados são mantidos pelo tempo necessário à prestação do serviço e às finalidades informadas. Registros de acesso podem ter retenção determinada pelo Marco Civil da Internet; backups podem permanecer por ciclo técnico limitado após exclusão.',
                    'Podem ocorrer transferências internacionais por fornecedores de infraestrutura, com salvaguardas adequadas à LGPD.',
                ]],
                ['4. Direitos do titular', [
                    'Você pode solicitar confirmação e acesso, correção, anonimização, portabilidade, informação sobre compartilhamentos, revisão de decisões automatizadas, oposição e eliminação de dados tratados com consentimento, nos limites legais. Há ferramentas de exportação e exclusão nas configurações da conta.',
                    'O consentimento pode ser revogado para tratamentos baseados nele. Isso não afeta tratamentos necessários para cumprir lei, proteger direitos ou executar o serviço solicitado.',
                ]],
                ['5. Segurança e contato', [
                    'Adotamos controles técnicos e organizacionais compatíveis com o risco, sem poder garantir segurança absoluta na internet. Notifique-nos imediatamente se suspeitar de acesso indevido.',
                    'Contato do encarregado de dados (DPO): privacidade@vibe.app. Para solicitações, informe o e-mail da conta e descreva seu pedido; poderemos validar sua identidade antes de atendê-lo.',
                ]],
                ['6. Marco Civil da Internet', [
                    'Registros de acesso à aplicação são protegidos e mantidos pelo prazo legal, com acesso restrito e fornecimento a terceiros somente nas hipóteses autorizadas por lei ou por ordem judicial.',
                ]],
            ],
        },
        authorization: {
            title: 'Autorização de Uso de Imagem, Voz e Conteúdo',
            sections: [
                ['Licença de operação', [
                    'Ao enviar conteúdo, você concede ao Vibe licença não exclusiva, gratuita, mundial e limitada à operação do serviço para hospedar, armazenar, reproduzir tecnicamente, exibir, transcodificar, gerar miniaturas, distribuir dentro da plataforma e recomendar o conteúdo no feed.',
                    'A licença não transfere a titularidade nem permite exploração publicitária independente do conteúdo. O Vibe não venderá sua imagem, voz ou obra a terceiros.',
                ]],
                ['Imagem, voz e direitos de terceiros', [
                    'Você declara ter autorização das pessoas identificáveis e dos titulares de direitos necessários à publicação e a esta licença, inclusive para música, gravações, marcas e locais privados quando aplicável. Não publique imagem ou voz de terceiros em contexto que viole direitos ou a lei.',
                ]],
                ['Revogação e retirada', [
                    'A autorização pode ser revogada pela exclusão do vídeo ou da conta. O Vibe cessará novos usos operacionais em prazo razoável e removerá as cópias ativas, ressalvados caches, cópias de segurança temporárias e retenções exigidas por lei ou necessárias à defesa de direitos.',
                    'A revogação não invalida usos realizados legitimamente antes da exclusão e não elimina cópias baixadas ou compartilhadas por outros usuários antes da retirada.',
                ]],
            ],
        },
    };
    const document = legalDocuments[documentType];
    if (!document) return;
    legalTitle.textContent = document.title;
    legalContent.replaceChildren(...document.sections.flatMap(([heading, paragraphs]) => {
        const title = window.document.createElement('h3');
        title.textContent = heading;
        return [title, ...paragraphs.map(text => {
            const paragraph = window.document.createElement('p');
            paragraph.textContent = text;
            return paragraph;
        })];
    }));
    if (documentType === 'privacy') {
        const contactParagraph = [...legalContent.querySelectorAll('p')]
            .find(paragraph => paragraph.textContent.includes('privacidade@vibe.app'));
        if (contactParagraph) {
            void apiRequest('/legal/contact', { includeAuth: false }).then(payload => {
                if (payload.privacy_contact) {
                    contactParagraph.textContent = `Contato do encarregado de dados (DPO): ${payload.privacy_contact}. Para solicitações, informe o e-mail da conta e descreva seu pedido; poderemos validar sua identidade antes de atendê-lo.`;
                }
            }).catch(error => console.warn('Não foi possível carregar o contato de privacidade configurado.', error));
        }
    }
    legalModal.classList.add('active');
    legalModal.setAttribute('aria-hidden', 'false');
}

function fecharModalLegal() {
    legalModal.classList.remove('active');
    legalModal.setAttribute('aria-hidden', 'true');
}

function ageAtLeast14(birthDate) {
    if (!birthDate) return false;
    const birth = new Date(`${birthDate}T00:00:00`);
    if (Number.isNaN(birth.getTime())) return false;
    const cutoff = new Date();
    cutoff.setHours(0, 0, 0, 0);
    cutoff.setFullYear(cutoff.getFullYear() - 14);
    return birth <= cutoff;
}

function showLegalSetup(message = '') {
    legalSetupPending = true;
    authForm.classList.remove('register-mode');
    authForm.classList.add('legal-setup-mode');
    authAccount.hidden = true;
    authForm.hidden = false;
    ['auth-email', 'auth-password', 'auth-name', 'auth-username', 'auth-password-confirmation'].forEach(id => {
        const field = document.getElementById(id);
        field.required = false;
        field.disabled = true;
    });
    authBirthDate.value = '';
    authTermsAccepted.checked = false;
    authBirthDate.disabled = false;
    authTermsAccepted.disabled = false;
    authBirthDate.required = true;
    authTermsAccepted.required = true;
    authTitle.textContent = 'Complete seu cadastro';
    authSubmit.textContent = 'Continuar';
    authToggle.hidden = true;
    authForgot.hidden = true;
    authGoogleBtn.hidden = true;
    setAuthError(message);
    authModal.classList.add('active');
    authModal.setAttribute('aria-hidden', 'false');
    authBirthDate.focus();
}

async function completeLegalSetup(setupToken = null) {
    const birthDate = authBirthDate.value;
    if (!ageAtLeast14(birthDate)) {
        setAuthError('O uso do Vibe é permitido apenas para maiores de 14 anos.');
        return false;
    }
    if (!authTermsAccepted.checked) {
        setAuthError('É necessário aceitar os documentos legais para continuar.');
        return false;
    }
    const credentials = { birth_date: birthDate, terms_accepted: true };
    if (setupToken) credentials.setup_token = setupToken;
    const payload = await apiRequest('/auth/complete-legal', {
        method: 'POST',
        body: credentials,
        includeAuth: !setupToken,
    });
    authToken = payload.token;
    authenticatedUser = { ...payload.user, is_moderator: payload.is_moderator === true || payload.user?.is_moderator === true };
    sessionStorage.setItem('vibe_auth_token', authToken);
    legalSetupPending = false;
    googleSetupToken = null;
    welcomeGate.hidden = true;
    definirModoAutenticacao('login');
    atualizarInterfaceAutenticacao();
    void atualizarBadgeNotificacoes();
    iniciarAtualizacaoNotificacoes();
    fecharAutenticacao(true);
    await loadInitialFeed();
    abrirEscolhaInteresses();
    return true;
}

function mostrarBannerCookies() {
    try {
        const status = localStorage.getItem('vibe_cookie_consent');
        if (status === 'accepted' || status === 'shown') return;
        localStorage.setItem('vibe_cookie_consent', 'shown');
        cookieConsent.hidden = false;
    } catch {
        try {
            if (sessionStorage.getItem('vibe_cookie_consent_shown') === '1') return;
            sessionStorage.setItem('vibe_cookie_consent_shown', '1');
        } catch { /* fallback sem armazenamento */ }
        cookieConsent.hidden = false;
    }
}

document.getElementById('cookie-consent-accept').addEventListener('click', () => {
    try {
        localStorage.setItem('vibe_cookie_consent', 'accepted');
    } catch {
        setFeedStatus('Não foi possível salvar a preferência de armazenamento neste navegador.', { visible: true });
    }
    cookieConsent.hidden = true;
});

function renderizarMensagensDiretas(messages) {
    directMessagesList.replaceChildren();
    if (!messages.length) {
        const empty = window.document.createElement('p');
        empty.className = 'notifications-empty';
        empty.textContent = 'Ainda não há mensagens nesta conversa.';
        directMessagesList.appendChild(empty);
        return;
    }

    messages.forEach(message => {
        const item = window.document.createElement('article');
        const isOwnMessage = String(message.sender_id ?? message.sender?.id ?? '') === String(authenticatedUser?.id ?? '');
        item.className = `direct-message${isOwnMessage ? ' is-own-message' : ''}${message.pending ? ' is-pending' : ''}${message.failed ? ' is-failed' : ''}`;
        const author = window.document.createElement('strong');
        author.textContent = isOwnMessage ? 'Você' : `@${message.sender?.username || directMessageRecipientUsername()}`;
        const body = window.document.createElement('p');
        body.textContent = String(message.body || message.content || message.text || '');
        item.append(author, body);
        if (message.pending || message.failed) {
            const status = window.document.createElement('span');
            status.className = message.failed ? 'direct-message-status is-failed' : 'direct-message-status';
            status.textContent = message.failed ? 'Não enviado' : 'Enviando…';
            item.appendChild(status);
            if (message.failed) {
                const retry = window.document.createElement('button');
                retry.type = 'button';
                retry.className = 'direct-message-retry';
                retry.textContent = 'Tentar de novo';
                retry.addEventListener('click', () => void reenviarMensagemDireta(message));
                item.appendChild(retry);
            }
        }
        if (!isOwnMessage && message.id) {
            const reportButton = window.document.createElement('button');
            reportButton.type = 'button';
            reportButton.className = 'direct-message-report';
            reportButton.textContent = 'Denunciar';
            reportButton.addEventListener('click', () => abrirDenuncia('message', message.id));
            item.appendChild(reportButton);
        }
        if (message.created_at) {
            const timestamp = new Date(message.created_at);
            if (!Number.isNaN(timestamp.getTime())) {
                const time = window.document.createElement('time');
                time.dateTime = timestamp.toISOString();
                time.textContent = timestamp.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
                item.appendChild(time);
            }
        }
        directMessagesList.appendChild(item);
    });
    directMessagesList.scrollTop = directMessagesList.scrollHeight;
}

function directMessageRecipientUsername() {
    return String(profileUsername.textContent || '@usuário').replace(/^@/, '');
}

function mesclarMensagensDiretas(serverMessages, ...extras) {
    const messageKey = message => message.id
        ? `id:${message.id}`
        : `${message.sender_id || ''}|${message.body || message.content || ''}|${message.created_at || ''}`;
    const known = new Set(serverMessages.map(messageKey));
    const merged = [...serverMessages];
    extras.flat().forEach(message => {
        const key = messageKey(message);
        if (!known.has(key)) {
            known.add(key);
            merged.push(message);
        }
    });
    return merged.sort((a, b) => String(a.created_at || '').localeCompare(String(b.created_at || ''))
        || (Number(a.id) || 0) - (Number(b.id) || 0));
}

async function abrirMensagensDiretas() {
    if (!authenticatedUser) {
        solicitarAutenticacao('Entre para enviar mensagens.');
        return;
    }
    if (!profileTargetUserId || viewingOwnProfile) return;

    const requestId = ++directMessageRequestId;
    if (directMessagePollTimer) clearInterval(directMessagePollTimer);
    directMessageRecipientId = String(profileTargetUserId);
    directMessageThread = [];
    directMessagesTitle.textContent = `Mensagens com @${directMessageRecipientUsername()}`;
    directMessagesStatus.textContent = 'Carregando conversa...';
    directMessagesList.replaceChildren();
    directMessagesModal.classList.add('active');
    directMessagesModal.setAttribute('aria-hidden', 'false');
    try {
        const payload = await apiRequest(`/messages?user_id=${encodeURIComponent(directMessageRecipientId)}`);
        if (requestId !== directMessageRequestId) return;
        const responseData = payload?.data;
        const serverMessages = Array.isArray(responseData)
            ? responseData
            : Array.isArray(responseData?.data)
                ? responseData.data
                : Array.isArray(responseData?.messages) ? responseData.messages : [];
        directMessageThread = mesclarMensagensDiretas(
            serverMessages,
            getLocalDirectMessageThread(directMessageRecipientId),
        );
        void atualizarBadgeNotificacoes();
        directMessagesStatus.textContent = '';
        renderizarMensagensDiretas(directMessageThread);
        directMessagePollTimer = window.setInterval(async () => {
            if (requestId !== directMessageRequestId || !directMessagesModal.classList.contains('active')) return;
            try {
                const latest = await apiRequest(`/messages?user_id=${encodeURIComponent(directMessageRecipientId)}`);
                if (requestId !== directMessageRequestId) return;
                // Mescla em vez de substituir: mensagem recém-enviada ou só
                // local não some se a resposta do polling vier atrasada.
                directMessageThread = mesclarMensagensDiretas(
                    Array.isArray(latest.data) ? latest.data : [],
                    directMessageThread,
                    getLocalDirectMessageThread(directMessageRecipientId),
                );
                renderizarMensagensDiretas(directMessageThread);
                void atualizarBadgeNotificacoes();
            } catch (error) {
                directMessagesStatus.textContent = error.message || 'Conexão perdida; tentando atualizar mensagens.';
            }
        }, 5000);
    } catch (error) {
        if (requestId !== directMessageRequestId) return;
        if (error.status === 401) {
            directMessagesStatus.textContent = 'Sua sessão expirou. Entre novamente para ver as mensagens.';
            limparSessao();
            return;
        }
        if (isOptionalIntegrationError(error)) {
            directMessagesStatus.textContent = 'Mensagens locais: a API ainda não está disponível neste ambiente.';
            directMessageThread = getLocalDirectMessageThread(directMessageRecipientId);
            renderizarMensagensDiretas(directMessageThread);
            return;
        }
        directMessagesStatus.textContent = 'Não foi possível carregar esta conversa.';
    }
}

function fecharMensagensDiretas() {
    directMessageRequestId += 1;
    if (directMessagePollTimer) clearInterval(directMessagePollTimer);
    directMessagePollTimer = null;
    directMessagesModal.classList.remove('active');
    directMessagesModal.setAttribute('aria-hidden', 'true');
}

async function enviarMensagemDireta() {
    const body = directMessageInput.value.trim();
    if (!body || !directMessageRecipientId || !authenticatedUser) return;
    const recipientId = directMessageRecipientId;
    const message = {
        id: velocidade.idTemporario('dm'),
        sender_id: authenticatedUser.id,
        recipient_id: recipientId,
        body,
        created_at: new Date().toISOString(),
        pending: true,
    };
    directMessageInput.value = '';
    directMessagesStatus.textContent = '';
    directMessageThread = [...directMessageThread, message];
    renderizarMensagensDiretas(directMessageThread);
    await entregarMensagemDireta(message, recipientId);
}

async function reenviarMensagemDireta(message) {
    if (message.pending) return;
    message.pending = true;
    message.failed = false;
    renderizarMensagensDiretas(directMessageThread);
    await entregarMensagemDireta(message, String(message.recipient_id));
}

async function entregarMensagemDireta(message, recipientId) {
    const requestId = directMessageRequestId;
    const aindaNaConversa = () => requestId === directMessageRequestId
        && String(directMessageRecipientId) === String(recipientId);
    try {
        const apiRecipientId = /^\d+$/.test(recipientId) ? Number(recipientId) : recipientId;
        const payload = await apiRequest('/messages', {
            method: 'POST',
            body: { recipient_id: apiRecipientId, body: message.body },
        });
        const savedMessage = { ...message, ...(payload?.data?.message || payload?.data || payload?.message || {}) };
        delete savedMessage.pending;
        delete savedMessage.failed;
        saveLocalDirectMessage(recipientId, savedMessage);
        if (!aindaNaConversa()) return;
        directMessageThread = velocidade.reconciliarOtimista(directMessageThread, message.id, savedMessage);
        directMessagesStatus.textContent = '';
        renderizarMensagensDiretas(directMessageThread);
    } catch (error) {
        if (error.status === 401) {
            message.pending = false;
            message.failed = true;
            if (aindaNaConversa()) renderizarMensagensDiretas(directMessageThread);
            directMessagesStatus.textContent = 'Sua sessão expirou. Entre novamente para enviar mensagens.';
            limparSessao();
            return;
        }
        if (!isOptionalIntegrationError(error)) {
            message.pending = false;
            message.failed = true;
            if (aindaNaConversa()) {
                renderizarMensagensDiretas(directMessageThread);
                directMessagesStatus.textContent = error.message || 'Não foi possível enviar esta mensagem.';
            }
            return;
        }
        // Ambiente sem API de mensagens: mantém o comportamento atual de
        // salvar só neste dispositivo, agora sem estado "enviando".
        const localMessage = { ...message };
        delete localMessage.pending;
        delete localMessage.failed;
        if (!saveLocalDirectMessage(recipientId, localMessage)) {
            message.pending = false;
            message.failed = true;
            if (aindaNaConversa()) {
                renderizarMensagensDiretas(directMessageThread);
                directMessagesStatus.textContent = 'Não foi possível salvar a mensagem neste dispositivo.';
            }
            return;
        }
        if (!aindaNaConversa()) return;
        directMessageThread = velocidade.reconciliarOtimista(directMessageThread, message.id, localMessage);
        directMessagesStatus.textContent = 'Mensagem salva apenas neste dispositivo.';
        renderizarMensagensDiretas(directMessageThread);
    }
}

function renderizarPerfil(data) {
    const user = data.user;
    profileModal.classList.toggle('viewing-other-profile', !viewingOwnProfile);
    profileBack.hidden = viewingOwnProfile;
    profileAvatarUpload.hidden = !viewingOwnProfile;
    profileCoverUpload.hidden = !viewingOwnProfile;
    profileTabs.forEach(tab => {
        tab.hidden = !viewingOwnProfile && tab.dataset.profileTab !== 'videos';
    });
    profileAvatar.src = safeMediaUrl(user.avatar_url) || 'img/vibe-mark.png';
    editProfileAvatar.src = profileAvatar.src;
    profileCover.src = safeMediaUrl(user.cover_url) || '';
    profileCover.parentElement.classList.toggle('has-image', Boolean(user.cover_url));
    profileName.textContent = user.name || 'Vibe';
    profileUsername.textContent = `@${String(user.username || 'vibe').replace(/^@/, '')}`;
    profileBio.textContent = user.bio || 'Adicione uma descrição ao seu perfil.';
    profileVideoCount.textContent = formatCount(user.videos_count);
    profileViewCount.textContent = formatCount(user.views_count);
    profileFollowerCount.textContent = formatCount(user.followers_count);
    profileFollowerCount.dataset.count = String(Number(user.followers_count) || 0);
    profileFollowingCount.textContent = formatCount(user.following_count);
    const stats = user.stats || {};
    profileStatLikes.textContent = formatCount(stats.likes || 0);
    profileStatComments.textContent = formatCount(stats.comments || 0);
    profileStatShares.textContent = formatCount(stats.shares || 0);
    profileStatAverageViews.textContent = formatCount(stats.average_views || 0);
    profileEdit.hidden = !viewingOwnProfile;
    profileLogout.hidden = !viewingOwnProfile;
    profileHiddenUsers.hidden = !viewingOwnProfile;
    profileSettings.hidden = !viewingOwnProfile;
    profileSettingsMenu.hidden = true;
    profileSettings.setAttribute('aria-expanded', 'false');
    profileAnalytics.classList.remove('expanded');
    profileAnalyticsToggle.setAttribute('aria-expanded', 'false');
    profileAnalytics.hidden = !viewingOwnProfile;
    profileFollow.hidden = viewingOwnProfile;
    profileFollow.textContent = user.is_following ? 'Seguindo' : user.follow_requested ? 'Solicitado' : 'Seguir';
    profileMessageButton.hidden = viewingOwnProfile;
    profileShare.hidden = false;
    profileTitle.textContent = viewingOwnProfile ? 'Meu perfil' : 'Perfil';
    profileTargetUserId = user.id;
    profileTargetIsPrivate = Boolean(user.is_private);
    document.getElementById('profile-edit-name').value = user.name || '';
    document.getElementById('profile-edit-username').value = user.username || '';
    document.getElementById('profile-edit-bio').value = user.bio || '';
    document.getElementById('profile-edit-avatar').value = user.avatar_url || '';
    document.getElementById('profile-edit-cover').value = user.cover_url || '';
    document.getElementById('profile-edit-private').checked = Boolean(user.is_private);
    document.getElementById('profile-edit-show-liked').checked = Boolean(user.show_liked_videos);
    document.getElementById('profile-edit-following').checked = user.allow_following !== false;
    document.getElementById('profile-edit-comments').checked = user.allow_comments !== false;
    document.getElementById('profile-comment-policy').value = user.comment_policy || (user.allow_comments ? 'everyone' : 'none');
    document.getElementById('profile-allow-downloads').checked = user.allow_downloads !== false;
    document.getElementById('profile-hidden-words').value = (user.hidden_words || []).join(', ');
    document.getElementById('account-settings').hidden = true;
    document.getElementById('profile-legal-settings').hidden = !viewingOwnProfile;
    document.getElementById('profileTabDrafts').hidden = !viewingOwnProfile;
    document.getElementById('profile-report').hidden = viewingOwnProfile;
    document.getElementById('profile-block').hidden = viewingOwnProfile;
    const isGoogleAccount = Boolean(user.has_google || user.google_id);
    document.getElementById('profile-username').dataset.googleAccount = isGoogleAccount ? 'true' : 'false';
    const deleteCodeWrap = document.getElementById('delete-code-confirmation-wrap');
    const requestDeletionCodeButton = document.getElementById('request-deletion-code');
    if (deleteCodeWrap) deleteCodeWrap.hidden = !isGoogleAccount;
    if (requestDeletionCodeButton) requestDeletionCodeButton.hidden = !isGoogleAccount;
    const googleSemSenha = isGoogleAccount && user.has_password === false;
    document.getElementById('credentials-google-hint').hidden = !googleSemSenha;
    document.getElementById('account-current-password-wrap').hidden = googleSemSenha;
    document.getElementById('account-credentials-code-wrap').hidden = !googleSemSenha;
    document.getElementById('request-credentials-code').hidden = !googleSemSenha;

    localDraftObjectUrls.forEach(url => URL.revokeObjectURL(url));
    localDraftObjectUrls = [];
    profileVideos.replaceChildren();
    if (!data.videos?.length) {
        const empty = document.createElement('p');
        empty.className = 'profile-empty';
        empty.textContent = profileActiveTab === 'favorites' ? 'Você ainda não salvou vídeos.'
            : profileActiveTab === 'drafts' ? 'Você ainda não tem rascunhos neste dispositivo.'
                : 'Você ainda não publicou vídeos.';
        profileVideos.appendChild(empty);
        return;
    }

    const playableVideos = data.videos.filter(item => !item.localDraft);
    data.videos.forEach(videoData => {
        const card = document.createElement('div');
        card.className = 'profile-video-card';
        if (videoData.pinned_at) card.classList.add('pinned');
        const video = document.createElement('video');
        if (videoData.localDraft && videoData.file) {
            video.src = URL.createObjectURL(videoData.file);
            localDraftObjectUrls.push(video.src);
            videoData.video_url = video.src;
        } else {
            video.src = safeMediaUrl(videoData.video_url);
        }
        video.poster = safeMediaUrl(videoData.thumbnail_url);
        video.muted = true;
        video.playsInline = true;
        video.preload = 'metadata';
        video.setAttribute('aria-label', videoData.description || 'Vídeo publicado');
        video.addEventListener('click', () => {
            if (videoData.localDraft) {
                abrirVisualizadorVideoPerfil(videoData);
                return;
            }
            const selectedIndex = playableVideos.indexOf(videoData);
            abrirDetalheDoVideo(playableVideos, Math.max(0, selectedIndex), { preserveOrder: true });
        });
        card.appendChild(video);
        if (viewingOwnProfile) {
            const actions = document.createElement('div');
            actions.className = 'profile-video-actions';
            if (videoData.localDraft) {
                const resume = document.createElement('button');
                resume.type = 'button';
                resume.textContent = 'Retomar';
                resume.addEventListener('click', () => {
                    const metadata = videoData.metadata || {};
                    localStorage.setItem(PUBLISH_DRAFT_KEY, JSON.stringify({
                        description: metadata.description || '',
                        location: metadata.location || '',
                        visibility: metadata.visibility || 'public',
                        allowComments: metadata.allow_comments !== false,
                        allowReuse: metadata.allow_reuse !== false,
                        aiGenerated: metadata.is_ai_generated === true,
                        ageRestricted: metadata.age_restricted === true,
                        highQuality: metadata.high_quality !== false,
                    }));
                    prepararPublicacao(videoData.file);
                });
                const removeDraft = document.createElement('button');
                removeDraft.type = 'button';
                removeDraft.textContent = 'Excluir';
                removeDraft.addEventListener('click', async () => {
                    await deleteLocalVideoDraft(videoData.id);
                    await abrirPerfil('drafts');
                });
                actions.append(resume, removeDraft);
                card.appendChild(actions);
                profileVideos.appendChild(card);
                return;
            }
            const edit = document.createElement('button');
            edit.type = 'button';
            edit.textContent = 'Editar';
            edit.addEventListener('click', () => void editarVideoPerfil(videoData));
            const remove = document.createElement('button');
            remove.type = 'button';
            remove.textContent = 'Excluir';
            remove.addEventListener('click', () => void excluirVideoPerfil(videoData));
            const pin = document.createElement('button');
            pin.type = 'button';
            pin.textContent = videoData.pinned_at ? 'Desafixar' : 'Fixar';
            pin.addEventListener('click', () => void alternarVideoFixado(videoData));
            actions.append(edit, remove, pin);
            card.appendChild(actions);

            const menuButton = document.createElement('button');
            menuButton.type = 'button';
            menuButton.className = 'profile-video-menu-button';
            menuButton.setAttribute('aria-label', 'Opções do vídeo');
            menuButton.setAttribute('aria-expanded', 'false');
            menuButton.textContent = '⋮';

            const mobileMenu = document.createElement('div');
            mobileMenu.className = 'profile-video-mobile-menu';
            mobileMenu.hidden = true;
            const mobilePin = pin.cloneNode(true);
            mobilePin.textContent = videoData.pinned_at ? 'Desafixar do topo' : 'Fixar no topo';
            mobilePin.addEventListener('click', () => void alternarVideoFixado(videoData));
            const mobileEdit = edit.cloneNode(true);
            mobileEdit.textContent = 'Editar';
            mobileEdit.addEventListener('click', () => void editarVideoPerfil(videoData));
            const mobileRemove = remove.cloneNode(true);
            mobileRemove.textContent = 'Excluir';
            mobileRemove.addEventListener('click', () => void excluirVideoPerfil(videoData));
            mobileMenu.append(mobilePin, mobileEdit, mobileRemove);

            menuButton.addEventListener('click', event => {
                event.stopPropagation();
                document.querySelectorAll('.profile-video-mobile-menu').forEach(menu => {
                    if (menu !== mobileMenu) menu.hidden = true;
                });
                document.querySelectorAll('.profile-video-menu-button').forEach(button => {
                    if (button !== menuButton) button.setAttribute('aria-expanded', 'false');
                });
                mobileMenu.hidden = !mobileMenu.hidden;
                menuButton.setAttribute('aria-expanded', String(!mobileMenu.hidden));
            });
            card.append(menuButton, mobileMenu);
        }
        const meta = document.createElement('span');
        meta.className = 'profile-video-meta';
        const privacyLabel = videoData.visibility && videoData.visibility !== 'public' ? ' · privado' : '';
        const durationLabel = videoData.duration_seconds ? ` · ${formatTime(videoData.duration_seconds)}` : '';
        meta.textContent = `${formatCount(videoData.view_count)} visualizações · ${formatCount(videoData.likes_count)} curtidas · ${formatCount(videoData.comments_count)} comentários${durationLabel}${privacyLabel}`;

        const mobileOverlay = document.createElement('div');
        mobileOverlay.className = 'profile-video-mobile-overlay';
        const mobileViews = document.createElement('span');
        mobileViews.className = 'profile-video-mobile-views';
        mobileViews.textContent = `▶ ${formatCount(videoData.view_count)}`;
        const mobileDuration = document.createElement('span');
        mobileDuration.className = 'profile-video-mobile-duration';
        mobileDuration.textContent = formatTime(videoData.duration_seconds || 0);
        mobileOverlay.append(mobileViews, mobileDuration);

        card.append(meta, mobileOverlay);
        profileVideos.appendChild(card);
    });
}

function abrirVisualizadorImagemPerfil(type) {
    const source = type === 'cover'
        ? profileCover.getAttribute('src') || ''
        : profileAvatar.getAttribute('src') || '';
    if (!source) return;
    profileImageViewerMedia.src = source;
    profileImageViewerMedia.classList.toggle('is-cover', type === 'cover');
    profileImageViewerMedia.classList.toggle('is-avatar', type === 'avatar');
    profileImageViewerMedia.alt = type === 'cover' ? 'Capa ampliada do perfil' : 'Foto de perfil ampliada';
    profileImageViewerTitle.textContent = type === 'cover' ? 'Capa do perfil' : 'Foto de perfil';
    profileImageViewerChange.dataset.imageType = type;
    profileImageViewerChange.hidden = !viewingOwnProfile;
    profileImageViewer.classList.add('active');
    profileImageViewer.setAttribute('aria-hidden', 'false');
}

function fecharVisualizadorImagemPerfil() {
    profileImageViewer.classList.remove('active');
    profileImageViewer.setAttribute('aria-hidden', 'true');
    profileImageViewerMedia.removeAttribute('src');
}

function abrirVisualizadorVideoPerfil(videoData) {
    const source = videoData.localDraft
        ? videoData.video_url
        : safeMediaUrl(videoData.video_url || videoData.src);
    if (!source) return;
    profileVideoViewerMedia.src = source;
    profileVideoViewer.classList.add('active');
    profileVideoViewer.setAttribute('aria-hidden', 'false');
    profileVideoViewerMedia.play().catch(() => {});
}

function fecharVisualizadorVideoPerfil() {
    profileVideoViewerMedia.pause();
    profileVideoViewerMedia.removeAttribute('src');
    profileVideoViewerMedia.load();
    profileVideoViewer.classList.remove('active');
    profileVideoViewer.setAttribute('aria-hidden', 'true');
}

async function abrirPerfil(tab = 'videos', userId = null) {
    if (!authenticatedUser && !userId) {
        abrirAutenticacao();
        return;
    }
    viewingOwnProfile = !userId || String(userId) === String(authenticatedUser?.id);
    profileActiveTab = tab;

    profileModal.classList.add('active');
    profileModal.setAttribute('aria-hidden', 'false');
    document.getElementById('top').classList.add('profile-page-active');
    profileError.hidden = true;
    profileTabs.forEach(button => {
        const isActive = button.dataset.profileTab === tab;
        button.classList.toggle('active', isActive);
        button.setAttribute('aria-selected', String(isActive));
    });
    profileVideosTitle.textContent = tab === 'liked' ? 'Vídeos curtidos'
        : tab === 'favorites' ? 'Vídeos favoritos'
            : tab === 'drafts' ? 'Rascunhos' : 'Meus vídeos';
    mostrarEsqueleto(profileVideos, 'grade', 'Carregando vídeos do perfil');
    try {
        const endpoint = viewingOwnProfile ? '/auth/profile' : `/users/${encodeURIComponent(userId)}`;
        const payload = await apiRequest(`${endpoint}?tab=${encodeURIComponent(tab)}`, { includeAuth: Boolean(authToken) });
        if (viewingOwnProfile && tab === 'drafts') {
            const drafts = await getLocalVideoDrafts();
            payload.videos = [
                ...(payload.videos || []),
                ...drafts.map(draft => ({
                    id: draft.id,
                    localDraft: true,
                    file: draft.file,
                    metadata: draft.metadata,
                    description: draft.metadata?.description || draft.file_name,
                    created_at: draft.created_at,
                    status: 'draft',
                })),
            ];
        }
        if (viewingOwnProfile && tab === 'favorites') {
            payload.videos = mergeLocalSavedVideos(payload.videos || []);
        }
        renderizarPerfil(payload);
    } catch (error) {
        if (viewingOwnProfile && tab === 'favorites' && isOptionalIntegrationError(error)) {
            try {
                const payload = await apiRequest('/auth/profile?tab=videos');
                payload.videos = mergeLocalSavedVideos([]);
                renderizarPerfil(payload);
                return;
            } catch {
                // O perfil ainda pode ser exibido pelos dados salvos localmente quando a API de favoritos está fora do ar.
            }
        }
        if (error.status === 401) {
            limparSessao();
            fecharPerfil();
            solicitarAutenticacao('Sua sessão expirou. Entre novamente.');
        } else {
            profileError.textContent = error.message || 'Não foi possível carregar o perfil.';
            profileError.hidden = false;
            if (profileVideos.querySelector('.skeleton-wrap')) {
                const empty = document.createElement('p');
                empty.className = 'profile-empty';
                empty.textContent = 'Não foi possível carregar os vídeos.';
                profileVideos.replaceChildren(empty);
            }
        }
    }
}

async function editarVideoPerfil(videoData) {
    const description = window.prompt('Atualize a descrição do vídeo:', videoData.description || '');
    if (description === null) return;
    const location = window.prompt('Atualize a localização (opcional):', videoData.location || '');
    if (location === null) return;
    const visibility = window.prompt('Visibilidade: public, followers ou private', videoData.visibility || 'public');
    if (visibility === null) return;
    if (!['public', 'followers', 'private'].includes(visibility.trim())) {
        profileError.textContent = 'Escolha public, followers ou private para a visibilidade.';
        profileError.hidden = false;
        return;
    }
    const allowComments = window.confirm('Permitir comentários neste vídeo?');
    try {
        await apiRequest(`/videos/${videoData.id}`, {
            method: 'PATCH',
            body: { description, location, visibility: visibility.trim(), allow_comments: allowComments },
        });
        await abrirPerfil(profileActiveTab);
    } catch (error) {
        profileError.textContent = error.message || 'Não foi possível editar o vídeo.';
        profileError.hidden = false;
    }
}

async function excluirVideoPerfil(videoData) {
    if (!window.confirm('Excluir este vídeo? Esta ação não pode ser desfeita.')) return;
    try {
        await apiRequest(`/videos/${videoData.id}`, { method: 'DELETE' });
        await abrirPerfil(profileActiveTab);
        await loadInitialFeed();
    } catch (error) {
        profileError.textContent = error.message || 'Não foi possível excluir o vídeo.';
        profileError.hidden = false;
    }
}

async function alternarVideoFixado(videoData) {
    try {
        await apiRequest(`/videos/${videoData.id}/pin`, { method: 'PATCH' });
        await abrirPerfil(profileActiveTab);
    } catch (error) {
        profileError.textContent = error.message || 'Não foi possível fixar o vídeo.';
        profileError.hidden = false;
    }
}

async function alternarSeguirPerfil() {
    if (!profileTargetUserId) return;
    if (!authenticatedUser) {
        solicitarAutenticacao('Entre para seguir este perfil.');
        return;
    }
    const rotuloAnterior = profileFollow.textContent;
    const seguindo = ['Seguindo', 'Solicitado'].includes(rotuloAnterior);
    const otimista = velocidade.estadoSeguirOtimista(rotuloAnterior, profileTargetIsPrivate);
    const seguidoresAnteriores = profileFollowerCount.textContent;
    profileFollow.textContent = otimista.rotulo;
    const seguidoresBrutos = Number(profileFollowerCount.dataset.count) || 0;
    if (otimista.deltaSeguidores !== 0) {
        profileFollowerCount.textContent = formatCount(Math.max(0, seguidoresBrutos + otimista.deltaSeguidores));
    }
    profileFollow.disabled = true;
    try {
        const payload = await apiRequest(`/users/${profileTargetUserId}/follow`, { method: seguindo ? 'DELETE' : 'PUT' });
        profileFollow.textContent = payload.data.following ? 'Seguindo' : payload.data.requested ? 'Solicitado' : 'Seguir';
        profileFollowerCount.textContent = formatCount(payload.data.followers_count);
        profileFollowerCount.dataset.count = String(Number(payload.data.followers_count) || 0);
    } catch (error) {
        profileFollow.textContent = rotuloAnterior;
        profileFollowerCount.textContent = seguidoresAnteriores;
        profileError.textContent = error.message || 'Não foi possível atualizar o perfil.';
        profileError.hidden = false;
    } finally {
        profileFollow.disabled = false;
    }
}

async function alternarSeguirNoFeed(button) {
    if (!button?.dataset.userId) return;
    if (!authenticatedUser) {
        solicitarAutenticacao('Entre para seguir este usuário.');
        return;
    }
    const rotuloAnterior = button.textContent;
    const seguindo = ['Seguindo', 'Solicitado'].includes(rotuloAnterior);
    const otimista = velocidade.estadoSeguirOtimista(rotuloAnterior, button.dataset.privateAccount === 'true');
    button.textContent = otimista.rotulo;
    button.setAttribute('aria-label', `${otimista.seguindo ? 'Deixar de seguir' : 'Seguir'} usuário`);
    button.disabled = true;
    try {
        const payload = await apiRequest(`/users/${button.dataset.userId}/follow`, { method: seguindo ? 'DELETE' : 'PUT' });
        const novoEstado = Boolean(payload.data?.following);
        button.textContent = novoEstado ? 'Seguindo' : payload.data?.requested ? 'Solicitado' : 'Seguir';
        button.setAttribute('aria-label', `${novoEstado ? 'Deixar de seguir' : 'Seguir'} usuário`);
        const video = button.closest('.video-container')?.querySelector('video');
        const item = feedVideos.find(videoData => String(videoData.id) === String(video?.dataset.videoId));
        if (item) item.isFollowing = novoEstado;
    } catch (error) {
        button.textContent = rotuloAnterior;
        button.setAttribute('aria-label', `${seguindo ? 'Deixar de seguir' : 'Seguir'} usuário`);
        if (error.status === 401) {
            limparSessao();
            solicitarAutenticacao('Sua sessão expirou. Entre novamente para seguir.');
        } else {
            setFeedStatus(error.message || 'Não foi possível atualizar o seguimento.', { visible: true });
        }
    } finally {
        button.disabled = false;
    }
}

function compartilharPerfil() {
    const username = profileUsername.textContent || '@vibe';
    const url = new URL(`?profile=${encodeURIComponent(username.replace('@', ''))}`, window.location.href).toString();
    if (navigator.share) navigator.share({ title: `Perfil ${username}`, url });
    else navigator.clipboard?.writeText(url).then(() => setFeedStatus('Link do perfil copiado.'));
}

async function abrirPessoas(type) {
    if (!profileTargetUserId) return;
    const isHiddenUsers = type === 'hidden';
    peopleTitle.textContent = isHiddenUsers ? 'Usuários ocultados' : type === 'followers' ? 'Seguidores' : 'Seguindo';
    peopleList.replaceChildren();
    peopleModal.classList.add('active');
    peopleModal.setAttribute('aria-hidden', 'false');
    try {
        const endpoint = isHiddenUsers ? '/hidden-users' : `/users/${profileTargetUserId}/${type}`;
        const payload = await apiRequest(endpoint, { includeAuth: Boolean(authToken) });
        if (!payload.data.length) {
            peopleList.innerHTML = '<p class="notifications-empty">Nenhuma pessoa encontrada.</p>';
            return;
        }
        payload.data.forEach(person => {
            const item = document.createElement('button');
            item.className = 'person-item';
            item.type = 'button';
            const name = document.createElement('strong');
            name.textContent = person.name || 'Vibe';
            const username = document.createElement('span');
            username.textContent = `@${person.username || 'vibe'}`;
            item.append(name, username);
            if (isHiddenUsers) {
                const restore = document.createElement('span');
                restore.textContent = 'Desocultar';
                item.appendChild(restore);
                item.addEventListener('click', async () => {
                    item.disabled = true;
                    try {
                        await apiRequest(`/users/${person.id}/hide`, { method: 'DELETE' });
                        item.remove();
                        if (!peopleList.children.length) peopleList.innerHTML = '<p class="notifications-empty">Nenhum usuário ocultado.</p>';
                    } catch (error) { item.disabled = false; setFeedStatus(error.message || 'Não foi possível desocultar o usuário.', { visible: true }); }
                });
            } else {
                item.addEventListener('click', () => { fecharPessoas(); void abrirPerfil('videos', person.id); });
            }
            peopleList.appendChild(item);
        });
    } catch (error) {
        showTextMessage(peopleList, error.message || 'Não foi possível carregar a lista.');
    }
}

function fecharPessoas() {
    peopleModal.classList.remove('active');
    peopleModal.setAttribute('aria-hidden', 'true');
}

async function abrirPlaylists(video = null) {
    if (!authenticatedUser) return solicitarAutenticacao('Entre para gerenciar suas playlists.');
    playlistVideoTarget = video;
    playlistsModal.classList.add('active');
    playlistsModal.setAttribute('aria-hidden', 'false');
    await carregarPlaylists();
}

async function carregarPlaylists() {
    document.getElementById('playlists-title').textContent = 'Minhas playlists';
    mostrarEsqueleto(playlistsList, 'linhas', 'Carregando playlists');
    try {
        const payload = await apiRequest('/playlists');
        if (!payload.data.length) {
            playlistsList.innerHTML = '<p class="notifications-empty">Crie sua primeira playlist.</p>';
            return;
        }
        playlistsList.replaceChildren();
        payload.data.forEach(playlist => {
        const item = document.createElement('div');
        item.className = `playlist-item${playlistVideoTarget ? '' : ' is-browseable'}`;
        const name = document.createElement('strong');
        name.textContent = playlist.name;
        const count = document.createElement('span');
        count.textContent = `${playlist.videos_count} vídeos`;
        item.append(name, count);
        if (!playlistVideoTarget) {
            item.addEventListener('click', () => void abrirDetalhePlaylist(playlist.id, playlist.name));
        }
        if (playlistVideoTarget) {
            const add = document.createElement('button');
            add.type = 'button';
            add.className = 'playlist-add-video';
            add.textContent = 'Adicionar';
            add.addEventListener('click', async () => {
                add.disabled = true;
                try {
                    await apiRequest(`/playlists/${playlist.id}/videos/${playlistVideoTarget.dataset.videoId}`, { method: 'PUT' });
                    add.textContent = 'Adicionado';
                    playlist.videos_count = Number(playlist.videos_count || 0) + 1;
                    count.textContent = `${playlist.videos_count} vídeos`;
                } catch (error) {
                    add.disabled = false;
                    setFeedStatus(isOptionalIntegrationError(error)
                        ? 'Playlists indisponíveis neste ambiente.'
                        : error.message || 'Não foi possível adicionar o vídeo à playlist.', { visible: true });
                }
            });
            item.appendChild(add);
        }
        playlistsList.appendChild(item);
        });
    } catch (error) {
        showTextMessage(playlistsList, isOptionalIntegrationError(error)
            ? 'Playlists indisponíveis neste ambiente. Tente novamente mais tarde.'
            : error.message || 'Não foi possível carregar as playlists.');
        if (!isOptionalIntegrationError(error)) {
            setFeedStatus(error.message || 'Não foi possível carregar as playlists.', { visible: true });
        }
    }
}

async function abrirDetalhePlaylist(playlistId, playlistName) {
    mostrarEsqueleto(playlistsList, 'grade', 'Carregando vídeos da playlist');
    document.getElementById('playlists-title').textContent = playlistName;
    try {
        const payload = await apiRequest(`/playlists/${playlistId}`);
        const items = (payload.videos || []).map(normalizeApiVideo);
        playlistsList.replaceChildren();
        const back = document.createElement('button');
        back.type = 'button';
        back.className = 'playlist-back';
        back.textContent = '‹ Voltar às playlists';
        back.addEventListener('click', () => void carregarPlaylists());
        playlistsList.appendChild(back);
        if (!items.length) {
            const empty = document.createElement('p');
            empty.className = 'notifications-empty';
            empty.textContent = 'Esta playlist ainda não tem vídeos.';
            playlistsList.appendChild(empty);
            return;
        }
        const grid = document.createElement('div');
        grid.className = 'playlist-video-grid';
        items.forEach((video, index) => {
            const item = document.createElement('article');
            item.className = 'search-video-card playlist-video-card';
            const preview = document.createElement('video');
            preview.src = safeMediaUrl(video.src || video.video_url);
            preview.poster = safeMediaUrl(video.thumbnail_url);
            preview.muted = true;
            preview.playsInline = true;
            preview.preload = 'metadata';
            const info = document.createElement('div');
            info.className = 'search-video-info';
            const description = document.createElement('strong');
            description.textContent = `${index + 1}. ${video.description || 'Vídeo sem descrição'}`;
            const meta = document.createElement('span');
            meta.textContent = `◉ ${formatCount(video.view_count)} visualizações`;
            info.append(description, meta);
            item.append(preview, info);
            item.addEventListener('click', () => {
                abrirDetalheDoVideo(items, index, { preserveOrder: true });
            });
            grid.appendChild(item);
        });
        playlistsList.appendChild(grid);
    } catch (error) {
        showTextMessage(playlistsList, isOptionalIntegrationError(error)
            ? 'Esta playlist não está disponível neste ambiente.'
            : error.message || 'Não foi possível abrir a playlist.');
    }
}

function fecharPlaylists() {
    playlistsModal.classList.remove('active');
    playlistsModal.setAttribute('aria-hidden', 'true');
    playlistVideoTarget = null;
}

async function criarPlaylist() {
    const form = new FormData(playlistForm);
    const name = String(form.get('name') || '').trim();
    if (!name) return;
    try {
        await apiRequest('/playlists', { method: 'POST', body: { name } });
        playlistForm.reset();
        await carregarPlaylists();
    } catch (error) {
        if (isOptionalIntegrationError(error)) {
            showTextMessage(playlistsList, 'Criação de playlists indisponível neste ambiente.');
        } else {
            setFeedStatus(error.message || 'Não foi possível criar a playlist.', { visible: true });
        }
    }
}

function fecharPerfil() {
    profileModal.classList.remove('active');
    profileModal.setAttribute('aria-hidden', 'true');
    document.getElementById('top').classList.remove('profile-page-active');
    profileForm.hidden = true;
    document.getElementById('account-settings').hidden = true;
}

async function abrirNotificacoes(onlyMentions = false) {
    if (!authenticatedUser) {
        solicitarAutenticacao('Entre para ver suas notificações.');
        return;
    }
    videos?.forEach(video => video.pause());
    document.getElementById('top').classList.add('notifications-page-active');
    notificationsModal.classList.add('active');
    notificationsModal.setAttribute('aria-hidden', 'false');
    inboxNotificationsTab.classList.add('active');
    inboxMessagesTab.classList.remove('active');
    notificationsList.hidden = false;
    inboxMessagesList.hidden = true;
    [notificationTabAll, notificationTabMentions, notificationTabHistory].forEach(tab => {
        if (tab) tab.hidden = false;
    });
    if (notificationTabModeration) {
        notificationTabModeration.hidden = !authenticatedUser || authenticatedUser.is_moderator !== true;
    }
    mostrarEsqueleto(notificationsList, 'linhas', 'Carregando notificações');
    try {
        const payload = await apiRequest('/notifications');
        notificationsList.replaceChildren();
        if (!payload.data?.length) {
            notificationsList.innerHTML = '<p class="notifications-empty">Nenhuma notificação ainda.</p>';
        } else {
            const visibleNotifications = payload.data.filter(notification => !onlyMentions || notification.type === 'mention');
            visibleNotifications.forEach(notification => {
                const item = document.createElement('article');
                item.className = `notification-item${notification.read_at ? '' : ' unread'}`;
                const actor = notification.actor?.username ? `@${notification.actor.username}` : 'Alguém';
                const messages = { like: 'curtiu seu vídeo.', comment: 'comentou no seu vídeo.', reply: 'respondeu ao seu comentário.', follow: 'começou a seguir você.' };
                item.textContent = `${actor} ${notification.type === 'mention' ? 'mencionou você em um comentário.' : messages[notification.type] || 'interagiu com você.'}`;
                if (notification.video?.id) item.dataset.videoId = notification.video.id;
                item.dataset.notificationId = notification.id;
                item.setAttribute('role', 'button');
                item.tabIndex = 0;
                notificationsList.appendChild(item);
            });
            if (onlyMentions) {
                await Promise.all(visibleNotifications.map(notification =>
                    apiRequest(`/notifications/${notification.id}/read`, { method: 'POST' }),
                ));
            } else {
                await apiRequest('/notifications/read-all', { method: 'POST' });
            }
        }
        // Recalcula em vez de zerar: o badge soma notificações e DMs,
        // e abrir as notificações não pode apagar o contador de mensagens.
        void atualizarBadgeNotificacoes();
    } catch (error) {
        void atualizarBadgeNotificacoes();
        showTextMessage(notificationsList, isOptionalIntegrationError(error)
            ? 'Notificações indisponíveis neste ambiente. Tente novamente mais tarde.'
            : error.message || 'Não foi possível carregar as notificações.');
    }
}

notificationsList.addEventListener('click', event => {
    const item = event.target.closest('.notification-item');
    if (!item) return;
    if (item.dataset.notificationId) void apiRequest(`/notifications/${item.dataset.notificationId}/read`, { method: 'POST' }).catch(() => {});
    if (item.dataset.videoId) {
        fecharNotificacoes();
        const target = document.querySelector(`video[data-video-id="${CSS.escape(item.dataset.videoId)}"]`);
        target?.closest('.video-container')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
});

async function carregarHistoricoVisualizacoes() {
    mostrarEsqueleto(notificationsList, 'linhas', 'Carregando histórico');
    try {
        const payload = await apiRequest('/history/videos');
        notificationsList.replaceChildren();
        const items = payload.data || [];
        if (!items.length) { notificationsList.innerHTML = '<p class="notifications-empty">Seu histórico aparecerá aqui.</p>'; return; }
        items.forEach(video => {
            const item = document.createElement('article');
            item.className = 'notification-item history-item';
            const author = document.createElement('strong');
            author.textContent = video.author?.name || 'Usuário';
            const description = document.createElement('span');
            description.textContent = video.description || 'Vídeo assistido';
            item.append(author, description);
            notificationsList.appendChild(item);
        });
    } catch (error) { showTextMessage(notificationsList, error.message || 'Não foi possível carregar o histórico.'); }
}

async function carregarModeracao() {
    mostrarEsqueleto(notificationsList, 'linhas', 'Carregando denúncias');
    try {
        const payload = await apiRequest('/moderation/reports');
        notificationsList.replaceChildren();
        const reports = Array.isArray(payload.data) ? payload.data : payload.data?.data || [];
        if (!reports.length) { notificationsList.innerHTML = '<p class="notifications-empty">Nenhuma denúncia pendente.</p>'; return; }
        reports.forEach(report => {
            const item = document.createElement('article');
            item.className = 'notification-item moderation-item';
            const video = report.video || {};
            const reportedComment = report.comment;
            const reportedMessage = report.message;
            const description = document.createElement('strong');
            description.textContent = report.target_type === 'user'
                ? `Conta denunciada: @${report.reported_user?.username || 'indisponível'}`
                : reportedMessage
                ? `Mensagem denunciada: ${reportedMessage.body}`
                : reportedComment
                ? `Comentário denunciado: ${reportedComment.body}`
                : video.description || 'Vídeo sem descrição';
            const details = document.createElement('span');
            details.textContent = `${reportedComment ? `Vídeo: ${video.description || 'sem descrição'} · ` : ''}Motivo: ${report.reason}${report.details ? ` · ${report.details}` : ''} · Status: ${report.status}`;
            item.append(description, details);
            const addAction = (label, action) => {
                const button = document.createElement('button');
                button.type = 'button';
                button.textContent = label;
                button.addEventListener('click', async () => {
                    button.disabled = true;
                    if (action !== 'ignore' && !window.confirm(`${label}? Esta ação afeta uma conta ou conteúdo.`)) {
                        button.disabled = false;
                        return;
                    }
                    try {
                        await apiRequest(`/moderation/reports/${report.id}`, { method: 'PATCH', body: { action } });
                        await carregarModeracao();
                    } catch (error) {
                        setFeedStatus(error.message || 'Não foi possível atualizar a denúncia.', { visible: true });
                        button.disabled = false;
                    }
                });
                item.appendChild(button);
            };
            addAction('Ignorar denúncia', 'ignore');
            if (report.target_type !== 'user') addAction('Remover conteúdo', 'remove');
            addAction('Suspender conta', 'suspend');
            notificationsList.appendChild(item);
        });
    } catch (error) { showTextMessage(notificationsList, error.message || 'Não foi possível carregar a moderação.'); }
}

async function carregarConversas() {
    inboxMessagesList.replaceChildren();
    try {
        const payload = await apiRequest('/messages/conversations');
        const conversations = payload.data || [];
        if (!conversations.length) {
            showTextMessage(inboxMessagesList, 'Suas conversas aparecerão aqui.');
            return;
        }
        conversations.forEach(conversation => {
            const user = conversation.user;
            if (!user) return;
            const button = document.createElement('button');
            button.type = 'button';
            button.className = 'notification-item conversation-item';
            button.textContent = `@${user.username} · ${conversation.last_message}${conversation.unread_count ? ` (${conversation.unread_count} não lidas)` : ''}`;
            button.addEventListener('click', () => {
                profileTargetUserId = user.id;
                viewingOwnProfile = false;
                profileUsername.textContent = `@${user.username}`;
                void abrirMensagensDiretas();
            });
            inboxMessagesList.appendChild(button);
        });
    } catch (error) {
        showTextMessage(inboxMessagesList, error.message || 'Não foi possível carregar as conversas.');
    }
}

inboxNotificationsTab.addEventListener('click', () => void abrirNotificacoes());
inboxMessagesTab.addEventListener('click', () => {
    if (!authenticatedUser) {
        solicitarAutenticacao('Entre para ver suas mensagens.');
        return;
    }
    inboxNotificationsTab.classList.remove('active');
    inboxMessagesTab.classList.add('active');
    notificationsList.hidden = true;
    inboxMessagesList.hidden = false;
    [notificationTabAll, notificationTabMentions, notificationTabHistory, notificationTabModeration].forEach(tab => {
        if (tab) tab.hidden = true;
    });
    void carregarConversas();
});

function selecionarAbaNotificacoes(tab) {
    [notificationTabAll, notificationTabMentions, notificationTabHistory, notificationTabModeration].forEach(button => button?.classList.toggle('active', button === tab));
    if (tab === notificationTabHistory) void carregarHistoricoVisualizacoes();
    else if (tab === notificationTabModeration) void carregarModeracao();
    else void abrirNotificacoes(tab === notificationTabMentions);
}

notificationTabAll?.addEventListener('click', () => selecionarAbaNotificacoes(notificationTabAll));
notificationTabMentions?.addEventListener('click', () => selecionarAbaNotificacoes(notificationTabMentions));
notificationTabHistory?.addEventListener('click', () => selecionarAbaNotificacoes(notificationTabHistory));
notificationTabModeration?.addEventListener('click', () => selecionarAbaNotificacoes(notificationTabModeration));

function updateNotificationBadges(count) {
    const safeCount = Number.isFinite(Number(count)) ? Math.max(0, Math.floor(Number(count))) : 0;
    notificationBadges.forEach(badge => {
        badge.textContent = safeCount > 99 ? '99+' : String(safeCount);
        badge.hidden = safeCount < 1;
    });
}

async function atualizarBadgeNotificacoes(forcedCount = null) {
    if (!authenticatedUser) {
        updateNotificationBadges(0);
        return;
    }
    try {
        const count = forcedCount === null
            ? (await apiRequest('/notifications/unread-count')).data?.count || 0
            : forcedCount;
        updateNotificationBadges(count);
    } catch {
        updateNotificationBadges(0);
    }
}

function iniciarAtualizacaoNotificacoes() {
    if (notificationPollTimer || !authenticatedUser) return;
    notificationPollTimer = window.setInterval(() => {
        void atualizarBadgeNotificacoes();
        if (notificationsModal.classList.contains('active')
            && inboxNotificationsTab.classList.contains('active')
            && notificationTabAll?.classList.contains('active')) void abrirNotificacoes();
    }, 20000);
}

function pararAtualizacaoNotificacoes() {
    if (notificationPollTimer) window.clearInterval(notificationPollTimer);
    notificationPollTimer = null;
}

function fecharNotificacoes() {
    notificationsModal.classList.remove('active');
    notificationsModal.setAttribute('aria-hidden', 'true');
    document.getElementById('top').classList.remove('notifications-page-active');
}

async function salvarPerfil() {
    const form = new FormData(profileForm);
    profileError.hidden = true;
    try {
        const payload = await apiRequest('/auth/profile', {
            method: 'PATCH',
            body: {
                name: String(form.get('name') || '').trim(),
                username: String(form.get('username') || '').trim(),
                bio: String(form.get('bio') || '').trim() || null,
                avatar_url: String(form.get('avatar_url') || '').trim() || null,
                cover_url: String(form.get('cover_url') || '').trim() || null,
                is_private: form.get('is_private') === 'on',
                show_liked_videos: form.get('show_liked_videos') === 'on',
                allow_following: form.get('allow_following') === 'on',
                allow_comments: form.get('allow_comments') === 'on',
                allow_downloads: document.getElementById('profile-allow-downloads').checked,
                comment_policy: document.getElementById('profile-comment-policy').value,
                hidden_words: document.getElementById('profile-hidden-words').value
                    .split(',')
                    .map(word => word.trim())
                    .filter(Boolean)
                    .slice(0, 100),
            },
        });
        authenticatedUser = { ...authenticatedUser, ...payload.user };
        atualizarInterfaceAutenticacao();
        profileForm.hidden = true;
        await abrirPerfil();
    } catch (error) {
        profileError.textContent = error.message || 'Não foi possível salvar o perfil.';
        profileError.hidden = false;
    }
}

async function exportarDadosConta() {
    try {
        const response = await fetch(apiUrl('/auth/account/export'), {
            headers: { Accept: 'application/json', Authorization: `Bearer ${authToken}` },
        });
        if (!response.ok) {
            const payload = await response.json().catch(() => null);
            throw new Error(payload?.message || 'Não foi possível exportar seus dados.');
        }
        const blob = await response.blob();
        const link = document.createElement('a');
        link.href = URL.createObjectURL(blob);
        link.download = 'meus-dados-vibe.json';
        link.click();
        URL.revokeObjectURL(link.href);
    } catch (error) {
        profileError.textContent = error.message || 'Não foi possível exportar seus dados.';
        profileError.hidden = false;
    }
}

async function atualizarCredenciaisConta() {
    const body = {
        current_password: document.getElementById('account-current-password').value,
    };
    const email = document.getElementById('account-new-email').value.trim();
    const confirmationCode = document.getElementById('account-credentials-code').value.trim();
    if (confirmationCode) body.confirmation_code = confirmationCode;
    const password = document.getElementById('account-new-password').value;
    const confirmation = document.getElementById('account-new-password-confirmation').value;
    if (email) body.email = email;
    if (password) {
        body.password = password;
        body.password_confirmation = confirmation;
    }
    try {
        const payload = await apiRequest('/auth/account/credentials', { method: 'PATCH', body });
        if (payload.token) {
            authToken = payload.token;
            sessionStorage.setItem('vibe_auth_token', authToken);
        }
        document.getElementById('credentials-form').reset();
        if (typeof payload.has_password === 'boolean' && authenticatedUser) {
            authenticatedUser.has_password = payload.has_password;
        }
        profileError.textContent = payload.message || 'Dados de acesso atualizados.';
        profileError.hidden = false;
    } catch (error) {
        profileError.textContent = error.message || 'Não foi possível atualizar os dados de acesso.';
        profileError.hidden = false;
    }
}

async function solicitarCodigoCredenciais() {
    try {
        const payload = await apiRequest('/auth/account/credentials-code', { method: 'POST' });
        profileError.textContent = payload.message || 'Enviamos um código de confirmação para o e-mail da sua conta.';
        profileError.hidden = false;
        document.getElementById('account-credentials-code').focus();
    } catch (error) {
        profileError.textContent = error.message || 'Não foi possível enviar o código de confirmação.';
        profileError.hidden = false;
    }
}

async function solicitarCodigoExclusaoConta() {
    try {
        const payload = await apiRequest('/auth/account/deletion-code', { method: 'POST' });
        profileError.textContent = payload.message || 'Enviamos um código de confirmação para o e-mail da sua conta.';
        profileError.hidden = false;
        document.getElementById('delete-code-confirmation').focus();
    } catch (error) {
        profileError.textContent = error.message || 'Não foi possível enviar o código de confirmação.';
        profileError.hidden = false;
    }
}

async function excluirConta() {
    const password = document.getElementById('delete-account-confirmation').value;
    const deletionCode = document.getElementById('delete-code-confirmation').value.trim();
    if (!password && !deletionCode) {
        profileError.textContent = 'Informe sua senha ou o código de confirmação enviado ao seu e-mail para continuar.';
        profileError.hidden = false;
        return;
    }
    if (!window.confirm('Excluir permanentemente sua conta, vídeos e dados? Esta ação não pode ser desfeita.')) return;
    try {
        await apiRequest('/auth/account', {
            method: 'DELETE',
            body: { password: password || null, deletion_code: deletionCode || null },
        });
        try {
            await removerDadosLocaisDaConta(authenticatedUser?.id);
        } catch (error) {
            console.warn('Os dados locais da conta não puderam ser removidos automaticamente.', error);
        }
        await sairDaConta();
    } catch (error) {
        profileError.textContent = error.message || 'Não foi possível excluir a conta.';
        profileError.hidden = false;
    }
}

async function removerDadosLocaisDaConta(userId) {
    if (userId === null || userId === undefined) return;
    const userKey = String(userId);
    const saved = readSavedVideoStore();
    delete saved.users[userKey];
    localStorage.setItem(SAVED_VIDEOS_STORAGE_KEY, JSON.stringify(saved));
    localStorage.removeItem(`vibe_interest_signals_${userKey}`);
    localStorage.removeItem(PUBLISH_DRAFT_KEY);

    const messages = readLocalDirectMessages();
    delete messages.users[userKey];
    localStorage.setItem(DIRECT_MESSAGES_STORAGE_KEY, JSON.stringify(messages));

    const database = await openVideoDraftDatabase();
    await new Promise((resolve, reject) => {
        const transaction = database.transaction('drafts', 'readwrite');
        const store = transaction.objectStore('drafts');
        const request = store.getAll();
        request.onsuccess = () => {
            request.result.filter(draft => draft.owner_id === userKey).forEach(draft => store.delete(draft.id));
        };
        request.onerror = () => reject(request.error || new Error('Falha ao ler rascunhos locais.'));
        transaction.oncomplete = resolve;
        transaction.onerror = () => reject(transaction.error || new Error('Falha ao limpar rascunhos locais.'));
    });
    database.close();
}

async function abrirUsuariosBloqueados() {
    peopleTitle.textContent = 'Usuários bloqueados';
    peopleList.replaceChildren();
    try {
        const payload = await apiRequest('/auth/account/blocked-users');
        if (!payload.data?.length) {
            showTextMessage(peopleList, 'Você não bloqueou nenhum usuário.');
        } else {
            payload.data.forEach(user => {
                const row = document.createElement('article');
                row.className = 'notification-item';
                const label = document.createElement('span');
                label.textContent = `${user.name} (@${user.username})`;
                const unblock = document.createElement('button');
                unblock.type = 'button';
                unblock.textContent = 'Desbloquear';
                unblock.addEventListener('click', async () => {
                    await apiRequest(`/users/${user.id}/block`, { method: 'DELETE' });
                    row.remove();
                    if (!peopleList.children.length) showTextMessage(peopleList, 'Você não bloqueou nenhum usuário.');
                });
                row.append(label, unblock);
                peopleList.appendChild(row);
            });
        }
        peopleModal.classList.add('active');
        peopleModal.setAttribute('aria-hidden', 'false');
    } catch (error) {
        profileError.textContent = error.message || 'Não foi possível carregar os usuários bloqueados.';
        profileError.hidden = false;
    }
}

async function abrirSolicitacoesSeguir() {
    peopleTitle.textContent = 'Solicitações para seguir';
    peopleList.replaceChildren();
    try {
        const payload = await apiRequest('/auth/account/follow-requests');
        if (!payload.data?.length) {
            showTextMessage(peopleList, 'Não há solicitações pendentes.');
        } else {
            payload.data.forEach(request => {
                const row = document.createElement('article');
                row.className = 'notification-item';
                const name = document.createElement('span');
                name.textContent = `${request.name} (@${request.username})`;
                const accept = document.createElement('button');
                accept.type = 'button';
                accept.textContent = 'Aceitar';
                const reject = document.createElement('button');
                reject.type = 'button';
                reject.textContent = 'Recusar';
                const decide = async accepted => {
                    accept.disabled = reject.disabled = true;
                    try {
                        await apiRequest(`/auth/account/follow-requests/${request.id}`, {
                            method: 'POST',
                            body: { accept: accepted },
                        });
                        row.remove();
                        if (!peopleList.children.length) showTextMessage(peopleList, 'Não há solicitações pendentes.');
                    } catch (error) {
                        accept.disabled = reject.disabled = false;
                        profileError.textContent = error.message || 'Não foi possível atualizar a solicitação.';
                        profileError.hidden = false;
                    }
                };
                accept.addEventListener('click', () => void decide(true));
                reject.addEventListener('click', () => void decide(false));
                row.append(name, accept, reject);
                peopleList.appendChild(row);
            });
        }
        peopleModal.classList.add('active');
        peopleModal.setAttribute('aria-hidden', 'false');
    } catch (error) {
        profileError.textContent = error.message || 'Não foi possível carregar as solicitações.';
        profileError.hidden = false;
    }
}

async function bloquearPerfilAtual() {
    if (!profileTargetUserId || viewingOwnProfile) return;
    if (!window.confirm('Bloquear esta pessoa? Isso também removerá o vínculo de seguidor entre vocês.')) return;
    try {
        await apiRequest(`/users/${profileTargetUserId}/block`, { method: 'POST' });
        fecharPerfil();
        await loadInitialFeed();
    } catch (error) {
        profileError.textContent = error.message || 'Não foi possível bloquear este usuário.';
        profileError.hidden = false;
    }
}

function abrirDenuncia(type, id) {
    if (!authenticatedUser) {
        solicitarAutenticacao('Entre para enviar uma denúncia.');
        return;
    }
    reportTarget = { type, id: String(id) };
    reportError.hidden = true;
    reportForm.reset();
    reportModal.classList.add('active');
    reportModal.setAttribute('aria-hidden', 'false');
}

function fecharDenuncia() {
    reportTarget = null;
    reportModal.classList.remove('active');
    reportModal.setAttribute('aria-hidden', 'true');
}

document.querySelector('.close-report').addEventListener('click', fecharDenuncia);
reportModal.addEventListener('click', event => {
    if (event.target === reportModal) fecharDenuncia();
});
reportForm.addEventListener('submit', async event => {
    event.preventDefault();
    if (!reportTarget) return;
    const { type, id } = reportTarget;
    const path = type === 'video' ? `/videos/${id}/report`
        : type === 'comment' ? `/comments/${id}/report`
            : type === 'message' ? `/messages/${id}/report`
                : `/users/${id}/report`;
    const submit = reportForm.querySelector('button[type="submit"]');
    submit.disabled = true;
    try {
        await apiRequest(path, {
            method: 'POST',
            body: {
                reason: document.getElementById('report-reason').value,
                details: document.getElementById('report-details').value.trim() || null,
                block_author: document.getElementById('report-block-author')?.checked || false,
            },
        });
        fecharDenuncia();
        setFeedStatus('Denúncia enviada para análise.', { visible: true });
    } catch (error) {
        reportError.textContent = error.message || 'Não foi possível enviar a denúncia.';
        reportError.hidden = false;
    } finally {
        submit.disabled = false;
    }
});

async function enviarImagemPerfil(file) {
    if (!file || !viewingOwnProfile) return;
    if (!authToken || !authenticatedUser) {
        solicitarAutenticacao('Entre novamente para alterar as imagens do perfil.');
        return;
    }
    const imageType = profileImageInput.dataset.imageType || 'avatar';
    const formData = new FormData();
    formData.append('image', file);
    formData.append('type', imageType);
    profileError.hidden = true;
    profileAvatarUpload.disabled = true;
    profileCoverUpload.disabled = true;
    profileError.textContent = `Enviando ${imageType === 'cover' ? 'a capa' : 'a foto de perfil'}…`;
    profileError.hidden = false;
    try {
        const response = await fetch(apiUrl('/auth/profile/image'), {
            method: 'POST',
            headers: { Accept: 'application/json', Authorization: `Bearer ${authToken}` },
            body: formData,
        });
        const payload = await response.json().catch(() => null);
        if (!response.ok) throw new Error(getApiErrorMessage(
            payload,
            `Não foi possível enviar ${imageType === 'cover' ? 'a capa' : 'a foto de perfil'}.`,
        ));
        if (payload?.user) {
            authenticatedUser = { ...authenticatedUser, ...payload.user };
            atualizarInterfaceAutenticacao();
            profileAvatar.src = safeMediaUrl(payload.user.avatar_url) || 'img/vibe-mark.png';
            editProfileAvatar.src = profileAvatar.src;
            profileCover.src = safeMediaUrl(payload.user.cover_url) || '';
            profileCover.parentElement.classList.toggle('has-image', Boolean(payload.user.cover_url));
            document.getElementById('profile-edit-avatar').value = payload.user.avatar_url || '';
            document.getElementById('profile-edit-cover').value = payload.user.cover_url || '';
        }
        profileError.hidden = true;
        setFeedStatus(imageType === 'cover' ? 'Capa do perfil atualizada.' : 'Foto de perfil atualizada.');
        await abrirPerfil(profileActiveTab);
    } catch (error) {
        profileError.textContent = error.message || 'Não foi possível enviar a imagem.';
        profileError.hidden = false;
    } finally {
        profileAvatarUpload.disabled = false;
        profileCoverUpload.disabled = false;
        profileImageInput.value = '';
        profileImageInput.dataset.imageType = 'avatar';
    }
}

function abrirEditorImagem(file) {
    cropFile = file;
    cropImageType = profileImageInput.dataset.imageType || 'avatar';
    const isAvatar = cropImageType === 'avatar';
    cropModal.classList.toggle('avatar-crop', isAvatar);
    cropTitle.textContent = isAvatar ? 'Ajustar foto de perfil' : 'Ajustar capa';
    cropHelp.textContent = isAvatar
        ? 'Arraste a imagem e ajuste o zoom para escolher o enquadramento circular.'
        : 'Arraste a imagem e ajuste o zoom para escolher a área da capa.';
    cropImage.alt = isAvatar ? 'Prévia da foto de perfil' : 'Prévia da capa';
    confirmCrop.textContent = isAvatar ? 'Usar esta foto' : 'Usar esta capa';
    confirmCrop.disabled = true;
    if (cropObjectUrl) URL.revokeObjectURL(cropObjectUrl);
    cropObjectUrl = URL.createObjectURL(file);
    cropImage.src = cropObjectUrl;
    cropX.value = '50';
    cropY.value = '50';
    cropZoom.value = '100';
    atualizarPreviaImagem();
    cropModal.classList.add('active');
    cropModal.setAttribute('aria-hidden', 'false');
}

function getCropLayout() {
    const rect = cropPreview.getBoundingClientRect();
    if (!cropImage.naturalWidth || !cropImage.naturalHeight || !rect.width || !rect.height) return null;
    const baseScale = Math.max(rect.width / cropImage.naturalWidth, rect.height / cropImage.naturalHeight);
    const zoom = Number(cropZoom.value) / 100;
    const width = cropImage.naturalWidth * baseScale * zoom;
    const height = cropImage.naturalHeight * baseScale * zoom;
    return {
        rect,
        width,
        height,
        overflowX: Math.max(0, width - rect.width),
        overflowY: Math.max(0, height - rect.height),
    };
}

function atualizarPreviaImagem() {
    const layout = getCropLayout();
    if (!layout) return;
    confirmCrop.disabled = false;
    cropImage.style.width = `${layout.width}px`;
    cropImage.style.height = `${layout.height}px`;
    cropImage.style.left = `${(layout.rect.width - layout.width) * (Number(cropX.value) / 100)}px`;
    cropImage.style.top = `${(layout.rect.height - layout.height) * (Number(cropY.value) / 100)}px`;
}

function iniciarArrasteImagem(event) {
    event.preventDefault();
    cropDragging = true;
    cropDragStart = { x: event.clientX, y: event.clientY, cropX: Number(cropX.value), cropY: Number(cropY.value) };
    cropImage.setPointerCapture(event.pointerId);
}

function moverArrasteImagem(event) {
    if (!cropDragging || !cropDragStart) return;
    const layout = getCropLayout();
    if (!layout) return;
    if (layout.overflowX > 0) {
        cropX.value = String(Math.max(0, Math.min(100,
            cropDragStart.cropX - ((event.clientX - cropDragStart.x) / layout.overflowX) * 100)));
    }
    if (layout.overflowY > 0) {
        cropY.value = String(Math.max(0, Math.min(100,
            cropDragStart.cropY - ((event.clientY - cropDragStart.y) / layout.overflowY) * 100)));
    }
    atualizarPreviaImagem();
}

function finalizarArrasteImagem() {
    cropDragging = false;
    cropDragStart = null;
}

function fecharEditorImagem() {
    cropModal.classList.remove('active');
    cropModal.setAttribute('aria-hidden', 'true');
    if (cropObjectUrl) URL.revokeObjectURL(cropObjectUrl);
    cropObjectUrl = null;
    cropImage.removeAttribute('src');
    cropFile = null;
    profileImageInput.value = '';
}

async function confirmarCorteImagem() {
    if (!cropFile || !cropImage.naturalWidth) return;
    const ratio = cropImageType === 'avatar' ? 1 : 3;
    const imageWidth = cropImage.naturalWidth;
    const imageHeight = cropImage.naturalHeight;
    const zoom = Number(cropZoom.value) / 100;
    const cropWidth = Math.min(imageWidth, imageHeight * ratio) / zoom;
    const cropHeight = cropWidth / ratio;
    const x = (imageWidth - cropWidth) * (Number(cropX.value) / 100);
    const y = (imageHeight - cropHeight) * (Number(cropY.value) / 100);
    const canvas = document.createElement('canvas');
    canvas.width = 1200;
    canvas.height = 400;
    if (cropImageType === 'avatar') canvas.width = canvas.height = 800;
    const context = canvas.getContext('2d');
    if (!context) {
        profileError.textContent = 'Não foi possível preparar a imagem. Tente novamente.';
        profileError.hidden = false;
        return;
    }
    context.drawImage(cropImage, x, y, cropWidth, cropHeight, 0, 0, canvas.width, canvas.height);
    confirmCrop.disabled = true;
    canvas.toBlob(blob => {
        if (!blob) {
            confirmCrop.disabled = false;
            profileError.textContent = 'Não foi possível preparar a imagem. Tente novamente.';
            profileError.hidden = false;
            return;
        }
        const prefix = cropImageType === 'avatar' ? 'avatar' : 'cover';
        const croppedFile = new File([blob], `${prefix}-${Date.now()}.jpg`, { type: 'image/jpeg' });
        fecharEditorImagem();
        void enviarImagemPerfil(croppedFile);
    }, 'image/jpeg', 0.9);
}

function abrirEscolhaInteresses() {
    if (!authenticatedUser || authenticatedUser.onboarding_completed) return;
    const selected = new Set(authenticatedUser.interests || []);
    interestOptionButtons().forEach(button => button.classList.toggle('selected', selected.has(button.dataset.interest)));
    interestsError.hidden = true;
    interestsModal.classList.add('active');
    interestsModal.setAttribute('aria-hidden', 'false');
}

function fecharEscolhaInteresses() {
    interestsModal.classList.remove('active');
    interestsModal.setAttribute('aria-hidden', 'true');
}

async function salvarInteresses() {
    const interests = [...new Set(interestOptionButtons().filter(button => button.classList.contains('selected')).map(button => button.dataset.interest))];
    if (interests.length < 5) {
        interestsError.textContent = `Escolha pelo menos 5 assuntos para continuar. Você selecionou ${interests.length}.`;
        interestsError.hidden = false;
        return;
    }
    saveInterestsButton.disabled = true;
    interestsError.hidden = true;
    try {
        const payload = await apiRequest('/auth/profile', {
            method: 'PATCH',
            body: { interests, onboarding_completed: true },
        });
        authenticatedUser = { ...authenticatedUser, ...payload.user };
        fecharEscolhaInteresses();
        await loadInitialFeed();
    } catch (error) {
        interestsError.textContent = error.message || 'Não foi possível salvar suas preferências.';
        interestsError.hidden = false;
    } finally {
        saveInterestsButton.disabled = false;
    }
}

async function pularInteresses() {
    skipInterestsButton.disabled = true;
    interestsError.hidden = true;
    try {
        const payload = await apiRequest('/auth/profile', {
            method: 'PATCH',
            body: { interests: [], onboarding_completed: true },
        });
        authenticatedUser = { ...authenticatedUser, ...payload.user };
        fecharEscolhaInteresses();
        await loadInitialFeed();
    } catch (error) {
        interestsError.textContent = error.message || 'Não foi possível pular esta etapa.';
        interestsError.hidden = false;
    } finally {
        skipInterestsButton.disabled = false;
    }
}

function ordenarFeedPorInteresses(items) {
    const interests = (authenticatedUser?.interests || []).map(value => String(value).toLocaleLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''));
    let signals = {};
    try {
        signals = JSON.parse(localStorage.getItem(`vibe_interest_signals_${authenticatedUser?.id || 'guest'}`) || '{}') || {};
    } catch { /* segue com o feed em ordem padrão */ }
    if (!interests.length && !Object.keys(signals).length) return [...items].sort(() => Math.random() - 0.5);
    return [...items].sort((a, b) => {
        const score = item => {
            const text = `${item.description || ''} ${item.user || ''}`.toLocaleLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
            const explicit = interests.reduce((total, interest) => total + (text.includes(interest) ? 3 : 0), 0);
            const learned = Object.entries(signals).reduce((total, [term, weight]) => total + (text.includes(term) ? Number(weight) : 0), 0);
            const popularity = Math.min(8, Number(item.likes || 0) * 0.5 + Number(item.view_count || 0) * 0.05);
            return explicit + learned + popularity;
        };
        return score(b) - score(a);
    });
}

function registrarSinalTermos(terms, weight = 1) {
    const key = `vibe_interest_signals_${authenticatedUser?.id || 'guest'}`;
    const words = String(terms).toLocaleLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').split(/[^a-z0-9]+/).filter(word => word.length >= 4);
    try {
        const signals = JSON.parse(localStorage.getItem(key) || '{}') || {};
        [...new Set(words)].forEach(word => { signals[word] = Math.max(-100, Math.min(100, (Number(signals[word]) || 0) + weight)); });
        localStorage.setItem(key, JSON.stringify(signals));
    } catch { /* preferência continua apenas nesta sessão */ }
}

function registrarSinalVideo(video, weight = 1) {
    const item = feedVideos.find(candidate => String(candidate.id) === String(video?.dataset.videoId));
    if (item) registrarSinalTermos(`${item.description || ''} ${item.user || ''}`, weight);
}

function definirModoAutenticacao(mode) {
    authMode = mode;
    const isRegistering = authMode === 'register';
    authForm.classList.remove('legal-setup-mode');
    authForm.classList.toggle('register-mode', isRegistering);
    authTitle.textContent = isRegistering ? 'Criar conta' : 'Entrar no Vibe';
    authSubmit.textContent = isRegistering ? 'Criar conta' : 'Entrar';
    authToggle.textContent = isRegistering ? 'Já tenho uma conta' : 'Criar uma conta';
    authForgot.hidden = isRegistering;
    authResendVerification.hidden = isRegistering;
    authRights.hidden = isRegistering;
    authContinueReset.hidden = isRegistering || !pendingResetToken;
    document.getElementById('auth-name').required = isRegistering;
    document.getElementById('auth-username').required = isRegistering;
    document.getElementById('auth-password-confirmation').required = isRegistering;
    authBirthDate.required = isRegistering;
    authTermsAccepted.required = isRegistering;
    document.getElementById('auth-password').autocomplete = isRegistering ? 'new-password' : 'current-password';
    ['auth-email', 'auth-password', 'auth-name', 'auth-username', 'auth-password-confirmation'].forEach(id => {
        document.getElementById(id).disabled = false;
    });
    authGoogleBtn.hidden = false;
    authToggle.hidden = false;
    setAuthError();
}

async function solicitarRedefinicaoSenha() {
    const emailInput = document.getElementById('auth-email');
    const email = emailInput.value.trim();
    if (!email) {
        setAuthError('Digite o e-mail da sua conta para receber o link de redefinição.');
        emailInput.focus();
        return;
    }
    authForgot.disabled = true;
    try {
        const payload = await apiRequest('/auth/forgot-password', {
            method: 'POST',
            body: { email },
            includeAuth: false,
        });
        setAuthError(payload.message || 'Confira seu e-mail para redefinir a senha.');
    } catch (error) {
        setAuthError(error.message);
    } finally {
        authForgot.disabled = false;
    }
}

function abrirFluxoConta(titulo, secaoId) {
    document.getElementById('account-flow-title').textContent = titulo;
    ['reset-password-form', 'email-verification-state', 'account-rights-form'].forEach(id => {
        document.getElementById(id).hidden = id !== secaoId;
    });
    accountFlowModal.classList.add('active');
    accountFlowModal.setAttribute('aria-hidden', 'false');
}

function fecharFluxoConta() {
    accountFlowModal.classList.remove('active');
    accountFlowModal.setAttribute('aria-hidden', 'true');
}

function abrirRedefinicaoSenha() {
    if (!pendingResetToken) return;
    document.getElementById('reset-password-email').textContent = pendingResetEmail || '';
    const erro = document.getElementById('reset-password-error');
    erro.hidden = true;
    abrirFluxoConta('Nova senha', 'reset-password-form');
    document.getElementById('reset-new-password').focus();
}

async function concluirRedefinicaoSenha() {
    const password = document.getElementById('reset-new-password').value;
    const confirmation = document.getElementById('reset-new-password-confirmation').value;
    const erro = document.getElementById('reset-password-error');
    const mostrarErro = mensagem => {
        erro.textContent = mensagem;
        erro.hidden = false;
    };
    if (password.length < 8) {
        mostrarErro('A nova senha deve ter pelo menos 8 caracteres.');
        return;
    }
    if (password !== confirmation) {
        mostrarErro('A confirmação da nova senha não confere.');
        return;
    }
    try {
        const payload = await apiRequest('/auth/reset-password', {
            method: 'POST',
            body: {
                token: pendingResetToken,
                email: pendingResetEmail,
                password,
                password_confirmation: confirmation,
            },
            includeAuth: false,
        });
        pendingResetToken = null;
        pendingResetEmail = null;
        authContinueReset.hidden = true;
        document.getElementById('reset-password-form').reset();
        fecharFluxoConta();
        setFeedStatus(payload.message || 'Senha redefinida com sucesso. Entre com a nova senha.', { visible: true });
        abrirAutenticacao();
    } catch (error) {
        mostrarErro(error.message || 'Não foi possível redefinir a senha. Peça um novo link se este expirou.');
    }
}

function abrirEstadoVerificacaoEmail(estado) {
    const mensagem = document.getElementById('email-verification-message');
    const form = document.getElementById('resend-verification-form');
    const erro = document.getElementById('email-verification-error');
    erro.hidden = true;
    if (estado === 'confirmed') {
        mensagem.textContent = 'E-mail confirmado com sucesso. Agora é só entrar na sua conta.';
        form.hidden = true;
    } else {
        mensagem.textContent = estado === 'invalid'
            ? 'Este link de confirmação é inválido ou expirou. Informe o e-mail e a senha da conta para receber um novo link.'
            : 'Informe o e-mail e a senha da conta para receber um novo link de confirmação.';
        form.hidden = false;
        const emailAuth = document.getElementById('auth-email').value.trim();
        if (emailAuth) document.getElementById('resend-verification-email').value = emailAuth;
    }
    abrirFluxoConta('Confirmação de e-mail', 'email-verification-state');
    if (!form.hidden) document.getElementById('resend-verification-email').focus();
}

async function reenviarVerificacaoEmail() {
    const erro = document.getElementById('email-verification-error');
    try {
        const payload = await apiRequest('/auth/email/resend-verification', {
            method: 'POST',
            body: {
                email: document.getElementById('resend-verification-email').value.trim(),
                password: document.getElementById('resend-verification-password').value,
            },
            includeAuth: false,
        });
        document.getElementById('resend-verification-password').value = '';
        erro.textContent = payload.message || 'Se houver uma conta aguardando confirmação, enviaremos um novo link.';
        erro.hidden = false;
    } catch (error) {
        erro.textContent = error.message || 'Não foi possível reenviar a confirmação.';
        erro.hidden = false;
    }
}

function abrirDireitosSemLogin() {
    const erro = document.getElementById('rights-error');
    erro.hidden = true;
    const emailAuth = document.getElementById('auth-email').value.trim();
    if (emailAuth) document.getElementById('rights-email').value = emailAuth;
    abrirFluxoConta('Meus dados sem entrar', 'account-rights-form');
    document.getElementById('rights-email').focus();
}

function mostrarErroDireitos(mensagem) {
    const erro = document.getElementById('rights-error');
    erro.textContent = mensagem;
    erro.hidden = false;
}

async function solicitarCodigoDireitos() {
    const email = document.getElementById('rights-email').value.trim();
    if (!email) {
        mostrarErroDireitos('Informe o e-mail da conta para receber o código.');
        return;
    }
    try {
        const payload = await apiRequest('/auth/account/rights-code', {
            method: 'POST',
            body: { email, action: document.getElementById('rights-action').value },
            includeAuth: false,
        });
        mostrarErroDireitos(payload.message || 'Se houver uma conta para este e-mail, enviaremos um código.');
        document.getElementById('rights-code').focus();
    } catch (error) {
        mostrarErroDireitos(error.message || 'Não foi possível enviar o código.');
    }
}

async function concluirDireitosSemLogin() {
    const email = document.getElementById('rights-email').value.trim();
    const code = document.getElementById('rights-code').value.trim();
    const action = document.getElementById('rights-action').value;
    if (!email || code.length !== 6) {
        mostrarErroDireitos('Informe o e-mail da conta e o código de 6 dígitos enviado a ele.');
        return;
    }
    try {
        if (action === 'export') {
            const response = await fetch(apiUrl('/auth/account/rights/export'), {
                method: 'POST',
                headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
                body: JSON.stringify({ email, code }),
            });
            if (!response.ok) {
                const payload = await response.json().catch(() => null);
                throw new Error(payload?.message || 'Código inválido ou expirado.');
            }
            const blob = await response.blob();
            const link = document.createElement('a');
            link.href = URL.createObjectURL(blob);
            link.download = 'meus-dados-vibe.json';
            link.click();
            URL.revokeObjectURL(link.href);
            fecharFluxoConta();
            setFeedStatus('Dados exportados. Confira o arquivo baixado.', { visible: true });
            return;
        }
        if (!window.confirm('Excluir permanentemente sua conta, vídeos e dados? Esta ação não pode ser desfeita.')) return;
        await apiRequest('/auth/account/rights', {
            method: 'DELETE',
            body: { email, code },
            includeAuth: false,
        });
        fecharFluxoConta();
        setFeedStatus('Conta excluída permanentemente.', { visible: true });
    } catch (error) {
        mostrarErroDireitos(error.message || 'Não foi possível concluir. Confira o código e tente de novo.');
    }
}

function abrirAutenticacao() {
    atualizarInterfaceAutenticacao();
    if (!authenticatedUser && !legalSetupPending) definirModoAutenticacao(authMode);
    authModal.classList.add('active');
    authModal.setAttribute('aria-hidden', 'false');
    if (legalSetupPending) {
        authBirthDate.focus();
    } else if (!authenticatedUser) {
        document.getElementById('auth-email').focus();
    }
}

function fecharAutenticacao(cancelLegalSetup = false) {
    if (legalSetupPending) {
        if (!cancelLegalSetup) return;
        legalSetupPending = false;
        googleSetupToken = null;
        if (authToken) {
            limparSessao();
        } else {
            welcomeGate.hidden = false;
        }
        definirModoAutenticacao('login');
    }
    authModal.classList.remove('active');
    authModal.setAttribute('aria-hidden', 'true');
    setAuthError();
}

function alternarModoAutenticacao() {
    definirModoAutenticacao(authMode === 'login' ? 'register' : 'login');
}

async function enviarAutenticacao() {
    if (legalSetupPending) {
        authSubmit.disabled = true;
        try {
            await completeLegalSetup(googleSetupToken);
        } catch (error) {
            setAuthError(error.message);
        } finally {
            authSubmit.disabled = false;
        }
        return;
    }

    const credentials = window.VibeAuthForm.readCredentials(authForm, authMode);

    authSubmit.disabled = true;
    setAuthError();

    try {
        if (authMode === 'register' && !ageAtLeast14(credentials.birth_date)) {
            throw new Error('O uso do Vibe é permitido apenas para maiores de 14 anos.');
        }
        if (authMode === 'register' && !credentials.terms_accepted) {
            throw new Error('É necessário aceitar os documentos legais para criar a conta.');
        }
        const payload = await apiRequest(`/auth/${authMode === 'register' ? 'register' : 'login'}`, {
            method: 'POST',
            body: credentials,
            includeAuth: false,
        });

        authToken = payload.token;
        authenticatedUser = { ...payload.user, is_moderator: payload.is_moderator === true || payload.user?.is_moderator === true };
        sessionStorage.setItem('vibe_auth_token', authToken);
        if (payload.legal_setup_required) {
            showLegalSetup();
            return;
        }
        if (authMode === 'register' && payload.email_verification_required) {
            setFeedStatus('Conta criada! Enviamos um link para confirmar seu e-mail.', { visible: true });
        }
        welcomeGate.hidden = true;
        atualizarInterfaceAutenticacao();
        void atualizarBadgeNotificacoes();
        iniciarAtualizacaoNotificacoes();
        fecharAutenticacao();
        await loadInitialFeed();
        abrirEscolhaInteresses();
    } catch (error) {
        setAuthError(error.message);
    } finally {
        authSubmit.disabled = false;
    }
}

function iniciarGoogleAuth() {
    window.location.href = apiUrl('/auth/google/redirect');
}

function limparSessao() {
    authToken = null;
    authenticatedUser = null;
    sessionStorage.removeItem('vibe_auth_token');
    welcomeGate.hidden = false;
    atualizarInterfaceAutenticacao();
    void atualizarBadgeNotificacoes();
    pararAtualizacaoNotificacoes();
}

async function restaurarSessao() {
    const urlParams = new URLSearchParams(window.location.search);
    if (urlParams.has('reset_token') && urlParams.has('reset_email')) {
        const resetToken = urlParams.get('reset_token');
        const resetEmail = urlParams.get('reset_email');
        urlParams.delete('reset_token');
        urlParams.delete('reset_email');
        const newSearch = urlParams.toString();
        const cleanUrl = window.location.pathname + (newSearch ? `?${newSearch}` : '') + window.location.hash;
        window.history.replaceState({}, document.title, cleanUrl);
        pendingResetToken = resetToken;
        pendingResetEmail = resetEmail;
        abrirRedefinicaoSenha();
    }
    if (urlParams.has('email_verification')) {
        const estado = urlParams.get('email_verification');
        urlParams.delete('email_verification');
        const newSearch = urlParams.toString();
        const cleanUrl = window.location.pathname + (newSearch ? `?${newSearch}` : '') + window.location.hash;
        window.history.replaceState({}, document.title, cleanUrl);
        abrirEstadoVerificacaoEmail(estado === 'confirmed' ? 'confirmed' : 'invalid');
    }
    if (urlParams.has('google_setup_token')) {
        googleSetupToken = urlParams.get('google_setup_token');
        urlParams.delete('google_setup_token');
        const newSearch = urlParams.toString();
        const cleanUrl = window.location.pathname + (newSearch ? `?${newSearch}` : '') + window.location.hash;
        window.history.replaceState({}, document.title, cleanUrl);
        atualizarInterfaceAutenticacao();
        welcomeGate.hidden = true;
        showLegalSetup();
        return;
    }
    if (urlParams.has('google_token')) {
        authToken = urlParams.get('google_token');
        sessionStorage.setItem('vibe_auth_token', authToken);
        urlParams.delete('google_token');
        const newSearch = urlParams.toString();
        const cleanUrl = window.location.pathname + (newSearch ? `?${newSearch}` : '') + window.location.hash;
        window.history.replaceState({}, document.title, cleanUrl);
    }
    if (urlParams.has('auth_error')) {
        const errorMsg = urlParams.get('auth_error');
        urlParams.delete('auth_error');
        const newSearch = urlParams.toString();
        const cleanUrl = window.location.pathname + (newSearch ? `?${newSearch}` : '') + window.location.hash;
        window.history.replaceState({}, document.title, cleanUrl);
        setFeedStatus(errorMsg, { visible: true });
    }

    if (!authToken) {
        atualizarInterfaceAutenticacao();
        welcomeGate.hidden = false;
        return;
    }

    try {
        authenticatedUser = await apiRequest('/auth/me');
        welcomeGate.hidden = true;
        if (!authenticatedUser.birth_date || !authenticatedUser.terms_accepted_at) {
            showLegalSetup();
        } else {
            iniciarAtualizacaoNotificacoes();
        }
    } catch {
        limparSessao();
        welcomeGate.hidden = false;
    }

    atualizarInterfaceAutenticacao();
}

async function sairDaConta() {
    try {
        await apiRequest('/auth/logout', { method: 'POST' });
    } catch (error) {
        console.warn(error);
    } finally {
        limparSessao();
        fecharAutenticacao();
        fecharPerfil();
        await loadInitialFeed();
    }
}

function solicitarAutenticacao(message) {
    abrirAutenticacao();
    setAuthError(message);
}

function normalizeApiComment(comment) {
    const username = comment.author?.username || comment.author?.name || 'vibe';

    return {
        id: comment.id,
        authorId: comment.author?.id || null,
        user: username.startsWith('@') ? username : `@${username}`,
        avatar: comment.author?.avatar_url || '',
        text: comment.body || '',
        parentId: comment.parent_id || null,
        repliesCount: Number(comment.replies_count) || 0,
        likesCount: Number(comment.likes_count) || 0,
        isPinned: comment.is_pinned === true,
        createdAt: comment.created_at || null,
    };
}

function formatCommentTime(value) {
    if (!value) return '';
    const timestamp = Date.parse(value);
    if (!Number.isFinite(timestamp)) return '';

    const elapsedMinutes = Math.max(0, Math.floor((Date.now() - timestamp) / 60000));
    if (elapsedMinutes < 1) return 'agora';
    if (elapsedMinutes < 60) return `há ${elapsedMinutes} min`;
    const elapsedHours = Math.floor(elapsedMinutes / 60);
    if (elapsedHours < 24) return `há ${elapsedHours}h`;
    const elapsedDays = Math.floor(elapsedHours / 24);
    return `há ${elapsedDays}d`;
}

function updateCommentsCounter(videoElement, count) {
    const counter = videoElement?.parentElement.querySelector('.sidebar-icon.comment span');
    if (!counter) return;

    const normalizedCount = Math.max(0, Number(count) || 0);
    counter.dataset.count = String(normalizedCount);
    counter.textContent = formatCount(normalizedCount);

    const video = feedVideos.find(item => String(item.id) === String(activeVideoId));
    if (video) video.comments = normalizedCount;
}

function updateCommentsTitle() {
    const count = commentsData.length;
    commentsTitle.textContent = `Comentários (${count})`;
    const detailCommentsTab = videoDetailOverlay.querySelector('[data-detail-tab="comments"]');
    if (detailCommentsTab) detailCommentsTab.textContent = `Comentários (${formatCount(count)})`;
}

async function carregarComentarios(videoId, requestId) {
    const payload = await apiRequest(`/videos/${videoId}/comments?per_page=20`);
    if (requestId !== commentsRequestId) return;
    commentsData = payload.data.map(normalizeApiComment);
    renderComments();
    updateCommentsTitle();
}

// --- 6. Comentários ---
async function abrirComentarios(video) {
    if (!video?.dataset.videoId) {
        setFeedStatus('Comentários indisponíveis para este vídeo.', { visible: true });
        return;
    }
    const requestId = ++commentsRequestId;
    activeVideoElement = video;
    activeVideoId = video.dataset.videoId || null;
    commentReplyTarget = null;
    commentInput.placeholder = 'Adicionar comentário...';
    fecharSeletorEmoji();
    commentsModal.classList.add('active');
    document.getElementById('top').classList.add('comments-open');
    setTimeout(() => {
        commentsContent.style.transform = 'translateY(0)';
    }, 10);

    const isDemo = video.dataset.isDemo === 'true';
    const canComment = (isDemo ? Boolean(authenticatedUser) : video.dataset.allowComments === 'true') && Boolean(activeVideoId);
    commentInput.disabled = !canComment || !activeVideoId;
    sendComment.disabled = !canComment || !activeVideoId;
    commentEmojiButton.disabled = !canComment || !activeVideoId;
    commentsData = [];
    renderComments();
    commentsNotice.hidden = true;

    if (isDemo) {
        commentsData = carregarComentariosDemo(video.dataset.videoId || video.currentSrc || video.src);
        updateCommentsTitle();
        if (!authenticatedUser) {
            commentsNotice.textContent = 'Entre para publicar um comentário.';
            commentsNotice.hidden = false;
        }
        renderComments();
        return;
    }

    if (!activeVideoId) {
        commentsTitle.textContent = 'Comentários indisponíveis';
        return;
    }

    commentsTitle.textContent = 'Comentários';
    mostrarEsqueleto(commentsList, 'comentarios', 'Carregando comentários');
    try {
        await carregarComentarios(activeVideoId, requestId);
    } catch (error) {
        if (requestId !== commentsRequestId) return;
        commentsData = [];
        renderComments();
        commentsTitle.textContent = 'Não foi possível carregar comentários';
        commentsNotice.textContent = 'Não foi possível carregar os comentários. Feche e abra novamente para tentar de novo.';
        commentsNotice.hidden = false;
        console.error(error);
    }
}

function fecharComentarios() {
    commentsRequestId++;
    commentReplyTarget = null;
    commentInput.placeholder = 'Adicionar comentário...';
    fecharSeletorEmoji();
    commentsContent.style.transform = 'translateY(100%)';
    document.getElementById('top').classList.remove('comments-open');
    setTimeout(() => commentsModal.classList.remove('active'), 300);
}

function comentarioPertenceAoUsuario(comment) {
    if (!authenticatedUser) return false;
    if (comment.authorId && authenticatedUser.id) {
        return String(comment.authorId) === String(authenticatedUser.id);
    }
    if (activeVideoElement?.dataset.isDemo !== 'true') return false;
    const username = authenticatedUser.username || authenticatedUser.name || '';
    const normalized = username.startsWith('@') ? username : `@${username}`;
    return Boolean(normalized && comment.user === normalized);
}

function usuarioEhDonoDoVideo() {
    return Boolean(
        authenticatedUser?.id
        && activeVideoElement?.dataset.authorId
        && String(authenticatedUser.id) === String(activeVideoElement.dataset.authorId),
    );
}

async function editarComentario(comment) {
    const value = window.prompt('Edite seu comentário:', comment.text);
    if (value === null) return;
    const body = value.trim();
    if (!body) {
        setFeedStatus('O comentário não pode ficar vazio.', { visible: true });
        return;
    }
    if (body.length > 1000) {
        setFeedStatus('O comentário pode ter no máximo 1000 caracteres.', { visible: true });
        return;
    }

    if (activeVideoElement?.dataset.isDemo === 'true') {
        const target = commentsData.find(item => String(item.id) === String(comment.id));
        if (target) target.text = body;
        salvarComentariosDemo(activeVideoElement.dataset.videoId || activeVideoElement.currentSrc || activeVideoElement.src, commentsData);
        renderComments();
        return;
    }

    try {
        const payload = await apiRequest(`/comments/${comment.id}`, { method: 'PATCH', body: { body } });
        const index = commentsData.findIndex(item => String(item.id) === String(comment.id));
        if (index !== -1) commentsData[index] = normalizeApiComment(payload.data);
        renderComments();
    } catch (error) {
        setFeedStatus(error.message || 'Não foi possível editar o comentário.', { visible: true });
    }
}

async function excluirComentario(comment) {
    if (!window.confirm('Excluir este comentário?')) return;

    if (activeVideoElement?.dataset.isDemo === 'true') {
        const removedIds = new Set();
        const collectDescendants = id => {
            commentsData.forEach(item => {
                if (String(item.id) === String(id) || String(item.parentId) === String(id)) {
                    if (!removedIds.has(String(item.id))) {
                        removedIds.add(String(item.id));
                        collectDescendants(item.id);
                    }
                }
            });
        };
        collectDescendants(comment.id);
        commentsData = commentsData.filter(item => !removedIds.has(String(item.id)));
        salvarComentariosDemo(activeVideoElement.dataset.videoId || activeVideoElement.currentSrc || activeVideoElement.src, commentsData);
        renderComments();
        updateCommentsTitle();
        if (activeVideoElement) {
            const count = Number(activeVideoElement.parentElement.querySelector('.sidebar-icon.comment span')?.dataset.count) || 0;
            updateCommentsCounter(activeVideoElement, count - removedIds.size);
        }
        return;
    }

    try {
        await apiRequest(`/comments/${comment.id}`, { method: 'DELETE' });
        const removedIds = new Set();
        const addDemoDescendants = id => {
            commentsData.forEach(item => {
                if (String(item.id) === String(id) || String(item.parentId) === String(id)) {
                    if (!removedIds.has(String(item.id))) {
                        removedIds.add(String(item.id));
                        addDemoDescendants(item.id);
                    }
                }
            });
        };
        if (activeVideoElement?.dataset.isDemo !== 'true') {
            removedIds.add(String(comment.id));
        } else {
            addDemoDescendants(comment.id);
        }
        commentsData = commentsData.filter(item => !removedIds.has(String(item.id)));
        renderComments();
        updateCommentsTitle();
        if (activeVideoElement) {
            const count = Number(activeVideoElement.parentElement.querySelector('.sidebar-icon.comment span')?.dataset.count) || 0;
            const removedCount = activeVideoElement.dataset.isDemo === 'true'
                ? removedIds.size
                : 1 + (comment.parentId ? 0 : Number(comment.repliesCount) || 0);
            updateCommentsCounter(activeVideoElement, count - removedCount);
        }
    } catch (error) {
        setFeedStatus(error.message || 'Não foi possível excluir o comentário.', { visible: true });
    }
}

function fecharOpcoesVideo() {
    videoOptionsModal.classList.remove('active');
    videoOptionsModal.setAttribute('aria-hidden', 'true');
    optionsVideo = null;
}

async function copiarTexto(text) {
    if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        return;
    }
    const input = document.createElement('textarea');
    input.value = text;
    input.setAttribute('readonly', '');
    input.style.position = 'fixed';
    input.style.opacity = '0';
    document.body.appendChild(input);
    input.select();
    const copied = document.execCommand('copy');
    input.remove();
    if (!copied) throw new Error('A cópia não está disponível neste navegador.');
}

async function executarOpcaoVideo(option) {
    const video = optionsVideo;
    if (!video) return;
    if (option === 'playlist') {
        if (!authenticatedUser) {
            solicitarAutenticacao('Entre para adicionar vídeos a uma playlist.');
        } else if (!video.dataset.videoId || video.dataset.isDemo === 'true') {
            setFeedStatus('Este vídeo demo não pode ser adicionado a uma playlist.', { visible: true });
        } else {
            fecharOpcoesVideo();
            await abrirPlaylists(video);
            return;
        }
    } else if (option === 'download') {
        const videoInfo = feedVideos.find(item => String(item.id) === String(video.dataset.videoId));
        if (videoInfo?.allowDownloads === false) {
            setFeedStatus('O criador desativou o download deste vídeo.', { visible: true });
            fecharOpcoesVideo();
            return;
        }
        const source = video.currentSrc || video.src;
        if (!source) return;
        const downloadUrl = source.includes('res.cloudinary.com')
            ? source.replace('/video/upload/', '/video/upload/fl_attachment:vibe-video/')
            : source;
        const link = document.createElement('a');
        link.href = downloadUrl;
        link.download = `vibe-video-${video.closest('.video-container')?.dataset.videoId || Date.now()}.mp4`;
        link.rel = 'noopener';
        document.body.appendChild(link);
        link.click();
        link.remove();
        setFeedStatus('Download iniciado.');
    } else if (option === 'copy') {
        const shareUrl = video.dataset.isDemo === 'true'
            ? video.src
            : new URL(`/share/videos/${video.dataset.videoId}`, API_BASE_URL).toString();
        try {
            await copiarTexto(shareUrl);
            setFeedStatus('Link do vídeo copiado.');
        } catch {
            setFeedStatus('Não foi possível copiar o link neste navegador.', { visible: true });
        }
    } else if (option === 'hide' || option === 'user') {
        const card = video.closest('.video-container');
        const authorId = video.closest('.video-container')?.querySelector('.video-follow')?.dataset.userId;
        if (typeof registrarSinalVideo === 'function') registrarSinalVideo(video, option === 'user' ? -8 : -5);
        try {
            if (authenticatedUser && video.dataset.isDemo !== 'true') {
                await apiRequest(option === 'user' ? `/users/${authorId}/hide` : `/videos/${video.dataset.videoId}/hide`, { method: 'POST' });
            }
            if (option === 'user' && authorId) {
                [...container.querySelectorAll('.video-container')].forEach(item => {
                    if (item.querySelector(`.video-follow[data-user-id="${CSS.escape(authorId)}"]`)) item.remove();
                });
                feedVideos = feedVideos.filter(item => String(item.authorId) !== String(authorId));
            } else {
                card?.remove();
                const videoId = video.dataset.videoId;
                if (videoId) feedVideos = feedVideos.filter(item => String(item.id) !== String(videoId));
            }
            refreshVideoBindings();
            setFeedStatus('Vídeo ocultado.');
        } catch (error) {
            setFeedStatus(error.message || 'Não foi possível ocultar o vídeo.', { visible: true });
        }
    } else if (option === 'report') {
        if (video.dataset.isDemo === 'true') {
            setFeedStatus('Não é possível denunciar vídeos de demonstração.', { visible: true });
        } else {
            abrirDenuncia('video', video.dataset.videoId);
        }
    }
    fecharOpcoesVideo();
}

async function adicionarComentario() {
    const texto = commentInput.value.trim();
    if (texto === '' || sendComment.disabled) return;

    if (!authenticatedUser) {
        solicitarAutenticacao('Entre para publicar um comentário.');
        return;
    }

    if (!activeVideoId) return;

    if (activeVideoElement?.dataset.isDemo === 'true') {
        const username = authenticatedUser.username || authenticatedUser.name || 'vibe';
        const comment = {
            id: `demo-comment-${Date.now()}`,
            authorId: authenticatedUser.id || null,
            user: username.startsWith('@') ? username : `@${username}`,
            avatar: authenticatedUser.avatar_url || '',
            text: texto,
            parentId: commentReplyTarget,
            likesCount: 0,
            createdAt: new Date().toISOString(),
        };
        commentsData.unshift(comment);
        salvarComentariosDemo(activeVideoElement.dataset.videoId || activeVideoElement.currentSrc || activeVideoElement.src, commentsData);
        renderComments();
        updateCommentsTitle();
        const currentCount = Number(activeVideoElement.parentElement.querySelector('.sidebar-icon.comment span')?.dataset.count) || 0;
        updateCommentsCounter(activeVideoElement, currentCount + 1);
        commentInput.value = '';
        commentReplyTarget = null;
        commentInput.placeholder = 'Adicionar comentário...';
        commentsList.scrollTop = 0;
        return;
    }

    // Otimista: o comentário aparece na hora com "Enviando…"; a resposta
    // do servidor substitui o temporário pelo id real, sem duplicar.
    const username = authenticatedUser.username || authenticatedUser.name || 'vibe';
    const comment = {
        id: velocidade.idTemporario('comentario'),
        authorId: authenticatedUser.id || null,
        user: username.startsWith('@') ? username : `@${username}`,
        avatar: authenticatedUser.avatar_url || '',
        text: texto,
        parentId: commentReplyTarget,
        repliesCount: 0,
        likesCount: 0,
        isPinned: false,
        createdAt: new Date().toISOString(),
        pending: true,
        videoId: activeVideoId,
    };
    commentsData.unshift(comment);
    renderComments();
    updateCommentsTitle();
    ajustarContadorComentarios(1);
    commentInput.value = '';
    commentReplyTarget = null;
    commentInput.placeholder = 'Adicionar comentário...';
    commentsList.scrollTop = 0;
    await entregarComentario(comment);
}

function ajustarContadorComentarios(delta) {
    const counter = activeVideoElement?.parentElement.querySelector('.sidebar-icon.comment span');
    if (!counter) return;
    updateCommentsCounter(activeVideoElement, (Number(counter.dataset.count) || 0) + delta);
}

async function reenviarComentario(comment) {
    if (comment.pending) return;
    comment.pending = true;
    comment.failed = false;
    renderComments();
    await entregarComentario(comment);
}

function descartarComentario(comment) {
    commentsData = commentsData.filter(item => String(item.id) !== String(comment.id));
    renderComments();
    updateCommentsTitle();
    ajustarContadorComentarios(-1);
}

async function entregarComentario(comment) {
    const videoId = comment.videoId || activeVideoId;
    const aindaNesteVideo = () => String(activeVideoId) === String(videoId)
        && commentsData.some(item => String(item.id) === String(comment.id));
    try {
        const payload = await apiRequest(`/videos/${videoId}/comments`, {
            method: 'POST',
            body: { body: comment.text, parent_id: comment.parentId },
        });
        if (!aindaNesteVideo()) return;
        const confirmado = normalizeApiComment(payload.data);
        const jaExistia = commentsData.some(item => String(item.id) === String(confirmado.id));
        commentsData = velocidade.reconciliarOtimista(commentsData, comment.id, confirmado);
        if (jaExistia) ajustarContadorComentarios(-1);
        renderComments();
        updateCommentsTitle();
    } catch (error) {
        comment.pending = false;
        comment.failed = true;
        if (aindaNesteVideo()) {
            renderComments();
            updateCommentsTitle();
        }
        if (error.status === 401) {
            limparSessao();
            solicitarAutenticacao('Sua sessão expirou. Entre novamente para comentar.');
        } else {
            console.error(error);
            setFeedStatus('Não foi possível publicar o comentário. Ele ficou marcado na lista para tentar de novo.', { visible: true });
        }
    }
}

// --- 7. Likes ---
async function toggleLike(button, onlyLike = false) {
    if (!button || button.disabled) return;
    const video = button?.closest('.video-container')?.querySelector('video');
    const videoId = video?.dataset.videoId;
    if (!video || !videoId) return;

    const icon = button.querySelector('i');
    const isLiked = icon.classList.contains('liked');
    if (onlyLike && isLiked) return;
    const counter = button.querySelector('span');
    const previousCount = Number(counter.dataset.count) || 0;
    const feedVideo = feedVideos.find(item => String(item.id) === String(videoId));
    const applyStatus = (liked, count) => {
        icon.classList.toggle('liked', liked);
        button.setAttribute('aria-pressed', String(liked));
        button.setAttribute('aria-label', liked ? 'Descurtir vídeo' : 'Curtir vídeo');
        counter.dataset.count = String(count);
        counter.textContent = formatCount(count);
        if (feedVideo) {
            feedVideo.likes = count;
            feedVideo.isLiked = liked;
        }
    };

    if (isUsingDemoFeed || video.dataset.isDemo === 'true') {
        applyStatus(!isLiked, Math.max(0, previousCount + (isLiked ? -1 : 1)));
        if (!isLiked) if (typeof registrarSinalVideo === 'function') registrarSinalVideo(video, 3);
        try {
            const savedLikes = Object.fromEntries(feedVideos.filter(item => item.isLiked).map(item => [item.src, true]));
            localStorage.setItem('vibe_demo_likes', JSON.stringify(savedLikes));
        } catch {
            setFeedStatus('Curtida atualizada, mas o navegador não permitiu salvá-la neste dispositivo.', { visible: true });
        }
        return;
    }

    if (!authenticatedUser) {
        solicitarAutenticacao('Entre para curtir vídeos.');
        return;
    }

    button.disabled = true;
    applyStatus(!isLiked, Math.max(0, previousCount + (isLiked ? -1 : 1)));

    try {
        const payload = await apiRequest(`/videos/${videoId}/like`, {
            method: isLiked ? 'DELETE' : 'PUT',
        });
        const likeStatus = payload.data;
        applyStatus(likeStatus.liked, likeStatus.likes_count);
        if (likeStatus.liked) if (typeof registrarSinalVideo === 'function') registrarSinalVideo(video, 3);
    } catch (error) {
        applyStatus(isLiked, previousCount);
        if (error.status === 401) {
            limparSessao();
            solicitarAutenticacao('Sua sessão expirou. Entre novamente para curtir.');
        }
        else {
            console.error(error);
            setFeedStatus('Não foi possível salvar a curtida. Tente novamente.', { visible: true });
        }
    } finally {
        button.disabled = false;
    }
}

function carregarComentariosDemo(videoKey) {
    try {
        const saved = JSON.parse(localStorage.getItem('vibe_demo_comments') || '{}') || {};
        return Array.isArray(saved[videoKey]) ? saved[videoKey] : [];
    } catch {
        return [];
    }
}

function salvarComentariosDemo(videoKey, comments) {
    try {
        const saved = JSON.parse(localStorage.getItem('vibe_demo_comments') || '{}') || {};
        saved[videoKey] = comments;
        localStorage.setItem('vibe_demo_comments', JSON.stringify(saved));
    } catch {
        setFeedStatus('Comentário adicionado, mas não foi possível salvá-lo neste dispositivo.', { visible: true });
    }
}

async function toggleFavorite(button) {
    if (!button || button.disabled) return;
    const video = button.closest('.video-container')?.querySelector('video');
    const videoId = video?.dataset.videoId;
    if (!video || !videoId) return;

    const icon = button.querySelector('i');
    const isFavorite = icon.classList.contains('liked');
    const counter = button.querySelector('span');
    const previousCount = Number(counter.dataset.count) || 0;
    const feedVideo = feedVideos.find(item => String(item.id) === String(videoId));
    const applyStatus = (favorited, count) => {
        icon.classList.toggle('liked', favorited);
        button.setAttribute('aria-pressed', String(favorited));
        button.setAttribute('aria-label', favorited ? 'Remover dos favoritos' : 'Salvar vídeo');
        counter.dataset.count = String(count);
        counter.textContent = formatCount(count);
        if (feedVideo) {
            feedVideo.favorites = count;
            feedVideo.isFavorite = favorited;
        }
    };

    if (video.dataset.isDemo === 'true') {
        applyStatus(!isFavorite, isFavorite ? 0 : 1);
        if (!isFavorite) if (typeof registrarSinalVideo === 'function') registrarSinalVideo(video, 2);
        try {
            const saved = Object.fromEntries(feedVideos.filter(item => item.isFavorite).map(item => [item.src, true]));
            localStorage.setItem('vibe_demo_favorites', JSON.stringify(saved));
        } catch {
            setFeedStatus('Favorito atualizado, mas não foi possível salvar neste dispositivo.', { visible: true });
        }
        return;
    }

    if (!authenticatedUser) {
        solicitarAutenticacao('Entre para salvar vídeos nos favoritos.');
        return;
    }

    button.disabled = true;
    const intendedSavedState = !isFavorite;
    applyStatus(intendedSavedState, Math.max(0, previousCount + (isFavorite ? -1 : 1)));
    try {
        let payload;
        try {
            payload = await apiRequest(`/videos/${videoId}/save`, {
                method: 'POST',
                body: { saved: intendedSavedState },
            });
        } catch (error) {
            if (![404, 405, 501].includes(Number(error.status))) throw error;
            const legacyPayload = await apiRequest(`/videos/${videoId}/favorite`, {
                method: isFavorite ? 'DELETE' : 'PUT',
            });
            payload = {
                ...legacyPayload,
                data: {
                    ...legacyPayload?.data,
                    saved: legacyPayload?.data?.favorited,
                    saved_count: legacyPayload?.data?.favorites_count,
                },
            };
        }
        const saved = Boolean(payload?.data?.saved ?? payload?.data?.is_saved ?? payload?.data?.favorited ?? intendedSavedState);
        const savedCount = Number(payload?.data?.saved_count ?? payload?.data?.favorites_count ?? payload?.data?.favorites ?? previousCount + (isFavorite ? -1 : 1));
        applyStatus(saved, Math.max(0, savedCount));
        if (!storeSavedVideoState(feedVideo || { id: videoId, src: video.src, description: '' }, saved)) {
            setFeedStatus('Vídeo atualizado, mas não foi possível guardar a sincronização neste dispositivo.', { visible: true });
        }
        if (saved && typeof registrarSinalVideo === 'function') registrarSinalVideo(video, 2);
        if (profileModal.classList.contains('active') && viewingOwnProfile && profileActiveTab === 'favorites') {
            void abrirPerfil('favorites');
        }
    } catch (error) {
        if (error.status === 401) {
            applyStatus(isFavorite, previousCount);
            limparSessao();
            solicitarAutenticacao('Sua sessão expirou. Entre novamente para salvar vídeos.');
        } else if (isOptionalIntegrationError(error)) {
            if (storeSavedVideoState(feedVideo || { id: videoId, src: video.src, description: '' }, intendedSavedState)) {
                if (intendedSavedState && typeof registrarSinalVideo === 'function') registrarSinalVideo(video, 2);
                setFeedStatus(intendedSavedState
                    ? 'Vídeo salvo neste dispositivo; a API de favoritos está indisponível.'
                    : 'Vídeo removido dos salvos neste dispositivo.', { visible: true });
                if (profileModal.classList.contains('active') && viewingOwnProfile && profileActiveTab === 'favorites') {
                    void abrirPerfil('favorites');
                }
            } else {
                applyStatus(isFavorite, previousCount);
                setFeedStatus('Não foi possível salvar este vídeo neste dispositivo.', { visible: true });
            }
        } else {
            applyStatus(isFavorite, previousCount);
            setFeedStatus('Não foi possível atualizar os favoritos.', { visible: true });
        }
    } finally {
        button.disabled = false;
    }
}

async function cortarVideoSeNecessario(file) {
    const start = Math.max(0, Number(publishTrimStart.value) || 0);
    const end = Number(publishTrimEnd.value) || 0;
    const duration = publishDetailPreview.duration || 0;
    if (!duration || selecaoCorrespondeAoVideoInteiro(start, end, duration) || end <= start) return file;
    if (!HTMLVideoElement.prototype.captureStream || typeof MediaRecorder === 'undefined') return file;

    const sourceUrl = URL.createObjectURL(file);
    const video = document.createElement('video');
    video.src = sourceUrl;
    video.muted = true;
    video.playsInline = true;
    try {
        await new Promise((resolve, reject) => {
            const timer = setTimeout(() => reject(new Error('timeout')), 6000);
            video.addEventListener('loadedmetadata', () => { clearTimeout(timer); resolve(); }, { once: true });
            video.addEventListener('error', () => { clearTimeout(timer); reject(); }, { once: true });
        });
        const safeStart = Math.min(start, Math.max(0, video.duration - .1));
        const safeEnd = Math.min(end > safeStart ? end : video.duration, video.duration);
        video.currentTime = safeStart;
        await new Promise(resolve => video.addEventListener('seeked', resolve, { once: true }));
        const stream = video.captureStream();
        const mimeType = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm']
            .find(type => MediaRecorder.isTypeSupported?.(type));
        const recorder = new MediaRecorder(stream, {
            ...(mimeType ? { mimeType } : {}),
            videoBitsPerSecond: 2_500_000,
        });
        const chunks = [];
        recorder.addEventListener('dataavailable', event => { if (event.data && event.data.size > 0) chunks.push(event.data); });
        const result = new Promise(resolve => recorder.addEventListener('stop', () => {
            stream.getTracks().forEach(track => track.stop());
            const type = recorder.mimeType || 'video/webm';
            resolve(chunks.length ? new File([new Blob(chunks, { type })], `vibe-corte-${Date.now()}.webm`, { type }) : file);
        }, { once: true }));
        recorder.start(200);
        await video.play();
        await new Promise(resolve => {
            const check = setInterval(() => {
                if (video.currentTime >= safeEnd || video.paused || video.ended) {
                    clearInterval(check);
                    resolve();
                }
            }, 100);
        });
        recorder.stop();
        return await result;
    } catch {
        return file;
    } finally {
        URL.revokeObjectURL(sourceUrl);
    }
}

function enviarArquivoComProgresso(formData) {
    return new Promise((resolve, reject) => {
        const request = new XMLHttpRequest();
        request.open('POST', apiUrl('/videos/upload'));
        request.timeout = 10 * 60 * 1000;
        request.setRequestHeader('Accept', 'application/json');
        if (authToken) request.setRequestHeader('Authorization', `Bearer ${authToken}`);
        const medidorEta = velocidade.criarMedidorEta();
        request.upload.addEventListener('progress', event => {
            if (!event.lengthComputable) return;
            const uploaded = event.loaded >= event.total;
            const { percent, etaTexto } = medidorEta.registrar(event.loaded, event.total);
            atualizarProgressoPublicacao(
                percent,
                true,
                uploaded
                    ? 'Processando vídeo no servidor…'
                    : `Enviando vídeo…${etaTexto ? ` ${etaTexto}` : ''}`,
                { processando: uploaded },
            );
        });
        request.addEventListener('error', () => reject(new Error('Não foi possível enviar o vídeo.')));
        request.addEventListener('abort', () => reject(new Error('Envio cancelado.')));
        request.addEventListener('timeout', () => reject(new Error('O envio demorou mais que o esperado. Verifique a conexão e tente novamente.')));
        request.addEventListener('load', () => {
            let payload = null;
            try { payload = JSON.parse(request.responseText || 'null'); } catch { /* resposta inválida tratada abaixo */ }
            if (request.status < 200 || request.status >= 300) {
                const error = new Error(getApiErrorMessage(payload, 'Não foi possível enviar o vídeo.'));
                error.status = request.status;
                reject(error);
                return;
            }
            resolve(payload);
        });
        request.send(formData);
    });
}

function selecaoCorrespondeAoVideoInteiro(start, end, duration) {
    const roundingTolerance = 0.1;
    return start <= roundingTolerance && (!end || end >= duration - roundingTolerance);
}

// --- 8. Compartilhar ---
async function publicarVideo(file, metadata = {}) {
    if (!file) return;
    videoFileInput.value = '';
    if (!file.type.startsWith('video/')) {
        setFeedStatus('Escolha um arquivo de vídeo válido.', { visible: true });
        return;
    }

    const formData = new FormData();
    formData.append('video', file);
    if (publishCoverBlob) formData.append('thumbnail', publishCoverBlob, `vibe-capa-${Date.now()}.jpg`);
    if (metadata.scheduled_at) formData.append('scheduled_at', metadata.scheduled_at);
    setFeedStatus('Enviando vídeo…');
    btnUpload.disabled = true;
    publishSubmit.disabled = true;
    publishBack.disabled = true;
    atualizarProgressoPublicacao(0, true, 'Enviando vídeo…');
    let uploadedAssets = null;
    let videoPublished = false;

    try {
        const uploadPayload = await enviarArquivoComProgresso(formData);
        uploadedAssets = {
            cloudinary_public_id: uploadPayload.data.cloudinary_public_id,
            thumbnail_public_id: uploadPayload.data.thumbnail_public_id || null,
        };
        atualizarProgressoPublicacao(100, true, 'Finalizando publicação…', { processando: true });

        await apiRequest('/videos', {
            method: 'POST',
            body: {
                description: metadata.description?.trim() || null,
                location: metadata.location?.trim() || null,
                video_url: uploadPayload.data.video_url,
                thumbnail_url: uploadPayload.data.thumbnail_url || null,
                cloudinary_public_id: uploadPayload.data.cloudinary_public_id,
                duration_seconds: uploadPayload.data.duration_seconds ? Math.max(1, Math.round(Number(uploadPayload.data.duration_seconds))) : null,
                visibility: metadata.visibility || 'public',
                allow_comments: metadata.allow_comments !== false,
                scheduled_at: metadata.scheduled_at || null,
                allow_reuse: metadata.allow_reuse !== false,
                is_ai_generated: metadata.is_ai_generated === true,
                age_restricted: metadata.age_restricted === true,
                high_quality: metadata.high_quality !== false,
            },
        });
        videoPublished = true;
        await loadInitialFeed();
        localStorage.removeItem(PUBLISH_DRAFT_KEY);
        fecharPublicacao();
        if (metadata.scheduled_at) {
            const scheduledDate = new Date(`${metadata.scheduled_at.replace(' ', 'T')}`);
            const displayDate = Number.isNaN(scheduledDate.getTime())
                ? metadata.scheduled_at
                : scheduledDate.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
            setFeedStatus(`Vídeo agendado para ${displayDate}.`, { visible: true });
        } else {
            setFeedStatus('Vídeo publicado com sucesso.');
        }
    } catch (error) {
        atualizarProgressoPublicacao(0, false);
        if (uploadedAssets && !videoPublished) {
            try {
                await apiRequest('/videos/upload', {
                    method: 'DELETE',
                    body: uploadedAssets,
                });
            } catch (cleanupError) {
                console.warn(cleanupError);
            }
        }
        if (error.status === 401) {
            limparSessao();
            solicitarAutenticacao('Sua sessão expirou. Entre novamente para publicar.');
        } else {
            console.error(error);
            publishStatus.textContent = error.message || 'Não foi possível publicar o vídeo.';
            setFeedStatus(error.message || 'Não foi possível publicar o vídeo.', { visible: true });
        }
    } finally {
        atualizarProgressoPublicacao(0, false);
        btnUpload.disabled = false;
        publishSubmit.disabled = false;
        publishBack.disabled = false;
    }
}

async function compartilharVideo(video) {
    const shareUrl = video.dataset.isDemo === 'true'
        ? video.src
        : new URL(`/share/videos/${video.dataset.videoId}`, API_BASE_URL).toString();
    try {
        if (navigator.share) {
            await navigator.share({ title: 'Vídeo no Vibe', url: shareUrl });
        } else {
            await copiarTexto(shareUrl);
            setFeedStatus('Link do vídeo copiado.');
        }
    } catch (error) {
        if (error?.name === 'AbortError') return;
        setFeedStatus('Não foi possível compartilhar este vídeo.', { visible: true });
        return;
    }

    const button = video.parentElement?.querySelector('.sidebar-icon.share');
    const counter = button?.querySelector('span');
    if (!button || !counter) return;
    const count = (Number(counter.dataset.count) || 0) + 1;
    counter.dataset.count = String(count);
    counter.textContent = formatCount(count);
    const feedVideo = feedVideos.find(item => String(item.id) === String(video.dataset.videoId));
    if (feedVideo) feedVideo.shares = count;
    if (video.dataset.isDemo !== 'true' && video.dataset.videoId) {
        try {
            const payload = await apiRequest(`/videos/${video.dataset.videoId}/share`, { method: 'POST' });
            const persistedCount = Number(payload.data?.shares_count);
            if (Number.isFinite(persistedCount)) {
                counter.dataset.count = String(persistedCount);
                counter.textContent = formatCount(persistedCount);
                if (feedVideo) feedVideo.shares = persistedCount;
            }
        } catch (error) {
            console.error(error);
        }
    }
    if (typeof registrarSinalVideo === 'function') registrarSinalVideo(video, 3);
    if (video.dataset.isDemo === 'true') {
        try {
            const saved = Object.fromEntries(feedVideos.filter(item => item.isDemo && item.shares > 0).map(item => [item.src, item.shares]));
            localStorage.setItem('vibe_demo_shares', JSON.stringify(saved));
        } catch {
            setFeedStatus('Compartilhamento concluído, mas não foi possível salvá-lo neste dispositivo.', { visible: true });
        }
    }
}


// --- 10. Interações externas ---
window.setupCommentDrag({
    content: commentsContent,
    list: commentsList,
    onClose: fecharComentarios,
});

async function iniciarAplicacao() {
    mostrarBannerCookies();
    await restaurarSessao();
    await initVideos();
    abrirEscolhaInteresses();
}

void iniciarAplicacao();

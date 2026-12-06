(function () {
    'use strict';

    const CONFIG = window.STUDY_MATERIAL_CONFIG || {};
    const DRIVE_API = 'https://www.googleapis.com/drive/v3/files';
    const FOLDER_MIME = 'application/vnd.google-apps.folder';
    const IMAGE_MIMES = new Set(['image/avif', 'image/bmp', 'image/gif', 'image/jpeg', 'image/png', 'image/svg+xml', 'image/tiff', 'image/webp']);
    const PDF_MIME = 'application/pdf';
    const WORKSPACE_MIMES = {
        'application/vnd.google-apps.document': 'Document',
        'application/vnd.google-apps.presentation': 'Presentation',
        'application/vnd.google-apps.spreadsheet': 'Spreadsheet'
    };
    const FAVORITES_KEY = 'study-material-favorites';
    const RECENTS_KEY = 'study-material-recents';
    const FAVORITE_EMOJI = [
        { words: ['math', 'algebra', 'geometry', 'calculus'], emoji: '🧮' },
        { words: ['science', 'physics', 'chemistry'], emoji: '⚛️' },
        { words: ['biology', 'bio', 'anatomy'], emoji: '🧬' },
        { words: ['history', 'historical'], emoji: '🏛️' },
        { words: ['computer', 'coding', 'programming', 'software'], emoji: '💻' },
        { words: ['english', 'literature', 'writing'], emoji: '✍️' },
        { words: ['language', 'spanish', 'french'], emoji: '🌍' },
        { words: ['art', 'design', 'drawing'], emoji: '🎨' },
        { words: ['music'], emoji: '🎵' },
        { words: ['exam', 'test', 'quiz'], emoji: '🎯' }
    ];

    const elements = {
        backLink: document.getElementById('studyBackLink'),
        breadcrumbs: document.getElementById('breadcrumbs'),
        count: document.getElementById('studyCount'),
        favoritesToggle: document.getElementById('favoritesToggle'),
        previewBody: document.getElementById('previewBody'),
        previewClose: document.getElementById('previewClose'),
        previewDialog: document.getElementById('previewDialog'),
        previewDownload: document.getElementById('previewDownload'),
        previewOpen: document.getElementById('previewOpen'),
        previewTitle: document.getElementById('previewTitle'),
        recents: document.getElementById('studyRecents'),
        refreshButton: document.getElementById('refreshButton'),
        results: document.getElementById('studyResults'),
        search: document.getElementById('studySearch'),
        status: document.getElementById('studyStatus')
    };

    let files = [];
    let currentPath = getCurrentPath();
    let folderChain = getFolderChain();
    let favorites = readStorage(FAVORITES_KEY).filter(item => item && typeof item.id === 'string');
    let recentFiles = readStorage(RECENTS_KEY).filter(item => item && typeof item.id === 'string');
    let showFavorites = false;
    let loadRequest = 0;
    const coverCache = new Map();
    const pendingCovers = new Set();

    function readStorage(key) {
        try {
            const value = JSON.parse(localStorage.getItem(key) || 'null');
            return Array.isArray(value) ? value : [];
        } catch {
            return [];
        }
    }

    function saveStorage(key, value) {
        try {
            localStorage.setItem(key, JSON.stringify(value));
        } catch {
            showStatus('Your browser could not save this preference. Check your storage settings.', 'error');
        }
    }

    function getCurrentPath() {
        return (new URLSearchParams(window.location.search).get('path') || '')
            .split('/')
            .filter(Boolean)
            .join('/');
    }

    function getFolderChain() {
        return (new URLSearchParams(window.location.search).get('chain') || '')
            .split(',')
            .filter(id => /^[A-Za-z0-9_-]+$/.test(id));
    }

    function getCurrentFolderId() {
        return folderChain[folderChain.length - 1] || CONFIG.rootFolderId || '';
    }

    function getFilePath(file) {
        return currentPath ? `${currentPath}/${file.name}` : file.name;
    }

    function getPreviewUrl(file) {
        return `https://drive.google.com/file/d/${encodeURIComponent(file.id)}/preview`;
    }

    function getOpenUrl(file) {
        return file.webViewLink || `https://drive.google.com/file/d/${encodeURIComponent(file.id)}/view`;
    }

    function getDownloadUrl(file) {
        const documentExports = {
            'application/vnd.google-apps.document': `https://docs.google.com/document/d/${encodeURIComponent(file.id)}/export?format=pdf`,
            'application/vnd.google-apps.presentation': `https://docs.google.com/presentation/d/${encodeURIComponent(file.id)}/export/pdf`,
            'application/vnd.google-apps.spreadsheet': `https://docs.google.com/spreadsheets/d/${encodeURIComponent(file.id)}/export?format=pdf`
        };
        return documentExports[file.mimeType]
            || `https://drive.google.com/uc?export=download&id=${encodeURIComponent(file.id)}`;
    }

    function getThumbnailUrl(file) {
        return file.thumbnailLink
            || `https://drive.google.com/thumbnail?id=${encodeURIComponent(file.id)}&sz=w800`;
    }

    function getFileType(file) {
        if (WORKSPACE_MIMES[file.mimeType]) return WORKSPACE_MIMES[file.mimeType];
        if (file.mimeType === PDF_MIME) return 'PDF';
        if (IMAGE_MIMES.has(file.mimeType)) return 'Image';
        if (file.mimeType.startsWith('video/')) return 'Video';
        if (file.mimeType.startsWith('audio/')) return 'Audio';
        return file.mimeType.split('/').pop().split('.').pop().toUpperCase() || 'File';
    }

    function isWorkspaceFile(file) {
        return Object.hasOwn(WORKSPACE_MIMES, file.mimeType);
    }

    function isBannerFile(file) {
        return /^banner\./i.test(file.name);
    }

    function showStatus(message, kind) {
        elements.status.replaceChildren();
        elements.status.hidden = false;
        if (kind === 'loading') {
            const spinner = document.createElement('span');
            spinner.className = 'study-spinner';
            spinner.setAttribute('aria-hidden', 'true');
            elements.status.append(spinner);
        }
        const text = document.createElement('span');
        text.textContent = message;
        elements.status.append(text);
    }

    function hideStatus() {
        elements.status.hidden = true;
        elements.status.replaceChildren();
    }

    async function listFolder(folderId) {
        const allFiles = [];
        let pageToken = '';
        do {
            const params = new URLSearchParams({
                key: CONFIG.apiKey,
                q: `'${folderId}' in parents and trashed = false`,
                pageSize: '1000',
                orderBy: 'name',
                supportsAllDrives: 'true',
                includeItemsFromAllDrives: 'true',
                fields: 'nextPageToken,files(id,name,mimeType,size,modifiedTime,webViewLink,thumbnailLink,parents,shortcutDetails)'
            });
            if (pageToken) params.set('pageToken', pageToken);

            const response = await fetch(`${DRIVE_API}?${params}`);
            const result = await response.json();
            if (!response.ok) {
                const detail = result.error?.message || `Google Drive API returned ${response.status}.`;
                const error = new Error(detail);
                error.status = response.status;
                throw error;
            }
            if (!Array.isArray(result.files)) throw new Error('Google Drive returned an invalid folder listing.');
            allFiles.push(...result.files.filter(file => file.mimeType !== 'application/vnd.google-apps.shortcut'));
            if (allFiles.length > 10000) throw new Error('This folder contains more than 10,000 items; narrow the library into smaller folders.');
            pageToken = result.nextPageToken || '';
        } while (pageToken);

        return allFiles;
    }

    function getDirectoryContents() {
        const folders = files.filter(file => file.mimeType === FOLDER_MIME)
            .map(file => ({ ...file, path: currentPath ? `${currentPath}/${file.name}` : file.name }));
        const childFiles = files.filter(file => file.mimeType !== FOLDER_MIME)
            .map(file => ({ ...file, path: currentPath ? `${currentPath}/${file.name}` : file.name }));
        return { folders, files: childFiles };
    }

    function folderEmoji(name) {
        const normalized = name.toLowerCase();
        const match = FAVORITE_EMOJI.find(category => category.words.some(word => normalized.includes(word)));
        return match ? match.emoji : '📁';
    }

    function createButton(label, className, handler, attributes) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = className;
        button.textContent = label;
        Object.entries(attributes || {}).forEach(([key, value]) => button.setAttribute(key, value));
        button.addEventListener('click', handler);
        return button;
    }

    function createLinkButton(label, href, className, attributes) {
        const link = document.createElement('a');
        link.className = className;
        link.href = href;
        link.textContent = label;
        Object.entries(attributes || {}).forEach(([key, value]) => link.setAttribute(key, value));
        return link;
    }

    function createCardShell(title, type, emoji) {
        const card = document.createElement('article');
        card.className = 'study-card';
        const cover = document.createElement('div');
        cover.className = 'study-card-cover';
        const fallback = document.createElement('span');
        fallback.className = 'study-card-emoji';
        fallback.textContent = emoji;
        cover.append(fallback);

        const typeLabel = document.createElement('span');
        typeLabel.className = 'study-card-type';
        typeLabel.textContent = type;
        cover.append(typeLabel);

        const content = document.createElement('div');
        content.className = 'study-card-content';
        const titleRow = document.createElement('div');
        titleRow.className = 'study-card-title-row';
        const heading = document.createElement('h2');
        heading.className = 'study-card-title';
        heading.textContent = title;
        titleRow.append(heading);
        content.append(titleRow);
        card.append(cover, content);
        return { card, cover, content, fallback };
    }

    function setCardCover(cover, fallback, url, title) {
        const image = document.createElement('img');
        image.src = url;
        image.alt = `${title} cover`;
        image.loading = 'lazy';
        image.onerror = () => {
            image.remove();
            fallback.hidden = false;
        };
        cover.insertBefore(image, cover.lastElementChild);
        fallback.hidden = true;
    }

    function findImageCover(children, folderName) {
        const images = children.filter(file => IMAGE_MIMES.has(file.mimeType));
        return images.find(file => /^banner\./i.test(file.name))
            || images.find(file => /^(cover|thumbnail|thumb|poster)\./i.test(file.name))
            || images.find(file => file.name.toLowerCase().includes(folderName.toLowerCase()))
            || null;
    }

    async function readBannerEmoji(file) {
        const url = new URL(`${DRIVE_API}/${encodeURIComponent(file.id)}`);
        url.searchParams.set('alt', 'media');
        url.searchParams.set('key', CONFIG.apiKey);

        const response = await fetch(url);
        if (!response.ok) return '';

        const text = (await response.text()).trim();
        if (!text) return '';

        if (typeof Intl.Segmenter === 'function') {
            const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
            for (const { segment } of segmenter.segment(text)) {
                if (/[\p{Extended_Pictographic}\p{Regional_Indicator}\u20E3]/u.test(segment)) {
                    return segment;
                }
            }
            return '';
        }

        return text.match(/(?:\p{Regional_Indicator}{2}|\d\uFE0F?\u20E3|\p{Extended_Pictographic}(?:\uFE0F|\p{Emoji_Modifier})?(?:\u200D\p{Extended_Pictographic}(?:\uFE0F|\p{Emoji_Modifier})?)*)/u)?.[0] || '';
    }

    function applyFolderCover(folder, cover, fallback, banner) {
        if (!banner || !cover.isConnected) return;
        if (banner.type === 'emoji') {
            fallback.textContent = banner.value;
            fallback.classList.add('study-card-emoji-banner');
            fallback.hidden = false;
        } else {
            setCardCover(cover, fallback, getThumbnailUrl(banner.file), folder.name);
        }
    }

    async function loadFolderCover(folder, cover, fallback) {
        if (coverCache.has(folder.id)) {
            const cached = coverCache.get(folder.id);
            applyFolderCover(folder, cover, fallback, cached);
            return;
        }
        if (pendingCovers.has(folder.id) || !CONFIG.apiKey) return;
        pendingCovers.add(folder.id);
        try {
            const children = await listFolder(folder.id);
            const emojiBanner = children.find(file => file.name.toLowerCase() === 'banner.txt');
            if (emojiBanner) {
                const emoji = await readBannerEmoji(emojiBanner);
                if (emoji) {
                    const banner = { type: 'emoji', value: emoji };
                    coverCache.set(folder.id, banner);
                    applyFolderCover(folder, cover, fallback, banner);
                    return;
                }
            }

            const imageBanner = findImageCover(children, folder.name);
            const banner = imageBanner ? { type: 'image', file: imageBanner } : null;
            coverCache.set(folder.id, banner);
            applyFolderCover(folder, cover, fallback, banner);
        } catch {
            coverCache.set(folder.id, null);
        } finally {
            pendingCovers.delete(folder.id);
        }
    }

    function observeFolderCover(folder, cover, fallback) {
        if ('IntersectionObserver' in window) {
            const observer = new IntersectionObserver(entries => {
                if (!entries.some(entry => entry.isIntersecting)) return;
                observer.disconnect();
                loadFolderCover(folder, cover, fallback);
            }, { rootMargin: '200px' });
            observer.observe(cover);
        } else {
            loadFolderCover(folder, cover, fallback);
        }
    }

    function addFolderCard(folder) {
        const { card, cover, content, fallback } = createCardShell(folder.name, 'Folder', folderEmoji(folder.name));
        const description = document.createElement('p');
        description.className = 'study-card-description';
        description.textContent = 'Open folder to browse its contents';
        const actions = document.createElement('div');
        actions.className = 'study-card-actions';
        actions.append(createButton('Open folder →', 'study-button study-button-primary', () => navigateToFolder(folder)));
        content.append(description, actions);
        elements.results.append(card);
        observeFolderCover(folder, cover, fallback);
    }

    function formatFileSize(bytes) {
        if (!Number(bytes)) return 'Google Drive file';
        if (bytes < 1024) return `${bytes} bytes`;
        const units = ['KB', 'MB', 'GB'];
        let size = bytes / 1024;
        let unit = 0;
        while (size >= 1024 && unit < units.length - 1) {
            size /= 1024;
            unit += 1;
        }
        return `${size.toFixed(size < 10 ? 1 : 0)} ${units[unit]}`;
    }

    function getFavoriteButton(file) {
        const isFavorite = favorites.some(favorite => favorite.id === file.id);
        return createButton(isFavorite ? '★' : '☆', 'study-button study-button-secondary study-favorite', () => {
            favorites = isFavorite
                ? favorites.filter(favorite => favorite.id !== file.id)
                : [{ ...file }, ...favorites];
            saveStorage(FAVORITES_KEY, favorites);
            render();
        }, { 'aria-label': isFavorite ? 'Remove from favorites' : 'Add to favorites', 'aria-pressed': String(isFavorite) });
    }

    function addFileCard(file) {
        const { card, cover, content, fallback } = createCardShell(file.name, getFileType(file), '📄');
        if (file.mimeType === PDF_MIME) {
            const frame = document.createElement('iframe');
            frame.src = `${getPreviewUrl(file)}#page=1`;
            frame.title = `First page of ${file.name}`;
            frame.loading = 'lazy';
            frame.tabIndex = -1;
            cover.insertBefore(frame, cover.lastElementChild);
            fallback.hidden = true;
        } else if (IMAGE_MIMES.has(file.mimeType)) {
            setCardCover(cover, fallback, getThumbnailUrl(file), file.name);
        } else if (file.thumbnailLink) {
            setCardCover(cover, fallback, file.thumbnailLink, file.name);
        }

        const description = document.createElement('p');
        description.className = 'study-card-description';
        description.textContent = formatFileSize(file.size);
        const actions = document.createElement('div');
        actions.className = 'study-card-actions';
        const previewButton = createButton(isWorkspaceFile(file) ? 'Open' : 'Preview', 'study-button study-button-primary', () => openPreview(file));
        const downloadButton = createLinkButton('↓', getDownloadUrl(file), 'study-button study-button-secondary', {
            'aria-label': `Download ${file.name}`,
            title: `Download ${file.name}`,
            target: '_blank',
            rel: 'noopener noreferrer'
        });
        actions.append(previewButton, downloadButton, getFavoriteButton(file));
        content.append(description, actions);
        elements.results.append(card);
    }

    function renderBreadcrumbs() {
        elements.breadcrumbs.replaceChildren();
        const segments = currentPath.split('/').filter(Boolean);
        const root = document.createElement('a');
        root.href = '/studymaterial/';
        root.textContent = 'All material';
        if (!segments.length) root.setAttribute('aria-current', 'page');
        root.addEventListener('click', event => {
            event.preventDefault();
            navigateToIndex(0);
        });
        elements.breadcrumbs.append(root);
        renderBackLink(segments);

        segments.forEach((segment, index) => {
            const separator = document.createElement('span');
            separator.setAttribute('aria-hidden', 'true');
            separator.textContent = '›';
            elements.breadcrumbs.append(separator);
            const link = document.createElement('a');
            link.href = '#';
            link.textContent = segment;
            if (index === segments.length - 1) link.setAttribute('aria-current', 'page');
            link.addEventListener('click', event => {
                event.preventDefault();
                navigateToIndex(index + 1);
            });
            elements.breadcrumbs.append(link);
        });
    }

    function renderBackLink(segments) {
        if (!segments.length) {
            elements.backLink.href = '/';
            elements.backLink.textContent = '← Home';
            elements.backLink.setAttribute('aria-label', 'Back to home');
            elements.backLink.onclick = null;
            return;
        }

        const parentPath = segments.slice(0, -1).join('/');
        const parentName = segments.length > 1 ? segments[segments.length - 2] : 'Study material';
        elements.backLink.href = parentPath
            ? `/studymaterial/?path=${encodeURIComponent(parentPath)}&chain=${encodeURIComponent(folderChain.slice(0, -1).join(','))}`
            : '/studymaterial/';
        elements.backLink.textContent = `← ${parentName}`;
        elements.backLink.setAttribute('aria-label', `Back to ${parentName}`);
        elements.backLink.onclick = event => {
            event.preventDefault();
            navigateToIndex(segments.length - 1);
        };
    }

    function navigateToIndex(depth) {
        const segments = currentPath.split('/').filter(Boolean).slice(0, depth);
        const nextChain = folderChain.slice(0, depth);
        navigate(segments.join('/'), nextChain);
    }

    function navigateToFolder(folder) {
        const nextPath = currentPath ? `${currentPath}/${folder.name}` : folder.name;
        navigate(nextPath, [...folderChain, folder.id]);
    }

    function navigate(path, chain) {
        currentPath = path;
        folderChain = chain;
        elements.search.value = '';
        const url = new URL(window.location.href);
        if (path) url.searchParams.set('path', path);
        else url.searchParams.delete('path');
        if (chain.length) url.searchParams.set('chain', chain.join(','));
        else url.searchParams.delete('chain');
        window.history.pushState({ path, chain }, '', url);
        renderBreadcrumbs();
        loadFolder();
    }

    function render() {
        renderBreadcrumbs();
        const contents = getDirectoryContents();
        const query = elements.search.value.trim().toLowerCase();
        let folders = showFavorites ? [] : contents.folders;
        let visibleFiles = (showFavorites
            ? favorites.map(file => ({ ...file }))
            : contents.files).filter(file => !isBannerFile(file));

        if (query) {
            folders = folders.filter(folder => folder.name.toLowerCase().includes(query));
            visibleFiles = visibleFiles.filter(file => file.name.toLowerCase().includes(query));
        }
        folders.sort((a, b) => a.name.localeCompare(b.name));
        visibleFiles.sort((a, b) => a.name.localeCompare(b.name));
        elements.results.replaceChildren();
        folders.forEach(addFolderCard);
        visibleFiles.forEach(addFileCard);

        const total = folders.length + visibleFiles.length;
        elements.count.textContent = `${total} ${total === 1 ? 'item' : 'items'}${query ? ' found' : ''}`;
        elements.favoritesToggle.setAttribute('aria-pressed', String(showFavorites));
        elements.favoritesToggle.textContent = showFavorites ? '★ Favorites' : '☆ Favorites';
        if (total === 0) {
            const empty = document.createElement('div');
            empty.className = 'study-empty';
            const heading = document.createElement('strong');
            const detail = document.createElement('span');
            if (showFavorites) {
                heading.textContent = 'No favorites yet';
                detail.textContent = 'Tap the star on a resource to save it for later.';
            } else if (query) {
                heading.textContent = 'No matches in this folder';
                detail.textContent = 'Try another search or open a different folder.';
            } else {
                heading.textContent = 'This Drive folder is empty';
                detail.textContent = 'Upload files in Google Drive. Add subfolders by creating folders inside this one.';
            }
            empty.append(heading, detail);
            elements.results.append(empty);
        }
        renderRecents();
    }

    function renderRecents() {
        elements.recents.replaceChildren();
        if (!recentFiles.length) {
            elements.recents.hidden = true;
            return;
        }
        elements.recents.hidden = false;
        const heading = document.createElement('h2');
        heading.textContent = 'Recently opened';
        const list = document.createElement('div');
        list.className = 'study-recents-list';
        recentFiles.slice(0, 5).forEach(file => {
            const link = document.createElement('a');
            link.className = 'study-recent-link';
            link.href = getOpenUrl(file);
            link.target = '_blank';
            link.rel = 'noopener noreferrer';
            link.textContent = file.name;
            link.title = file.path || file.name;
            list.append(link);
        });
        elements.recents.append(heading, list);
    }

    function recordRecent(file) {
        const entry = { ...file, path: getFilePath(file) };
        recentFiles = [entry, ...recentFiles.filter(item => item.id !== file.id)].slice(0, 5);
        saveStorage(RECENTS_KEY, recentFiles);
        renderRecents();
    }

    function openPreview(file) {
        recordRecent(file);
        if (isWorkspaceFile(file)) {
            window.open(getOpenUrl(file), '_blank', 'noopener,noreferrer');
            return;
        }

        const previewUrl = getPreviewUrl(file);
        elements.previewTitle.textContent = file.name;
        elements.previewOpen.href = getOpenUrl(file);
        elements.previewDownload.href = getDownloadUrl(file);
        elements.previewBody.replaceChildren();

        const frame = document.createElement('iframe');
        frame.src = previewUrl;
        frame.title = `Preview of ${file.name}`;
        elements.previewBody.append(frame);
        if (!elements.previewDialog.open) elements.previewDialog.showModal();
    }

    function showSetupMessage() {
        if (!CONFIG.apiKey || !CONFIG.rootFolderId) {
            showStatus('Add your Google Drive API key and shared folder ID in studymaterial/config.js to connect the library.', 'error');
            return true;
        }
        if (!/^[A-Za-z0-9_-]+$/.test(CONFIG.rootFolderId)) {
            showStatus('The configured Google Drive folder ID is invalid. Check studymaterial/config.js.', 'error');
            return true;
        }
        return false;
    }

    async function loadFolder() {
        const requestId = ++loadRequest;
        if (showSetupMessage()) return;

        showStatus('Loading this Google Drive folder…', 'loading');
        elements.refreshButton.disabled = true;
        try {
            const folderFiles = await listFolder(getCurrentFolderId());
            if (requestId !== loadRequest) return;
            files = folderFiles.filter(file => !isBannerFile(file));
            hideStatus();
            render();
        } catch (error) {
            if (requestId !== loadRequest) return;
            if (error.status === 403 || error.status === 400 || /API key|API_KEY_INVALID|referer|quota|accessNotConfigured/i.test(error.message)) {
                showStatus(`Google Drive could not load this folder: ${error.message} Check that the Drive API is enabled, your API key is restricted to this site, and the root folder is shared with “Anyone with the link”.`, 'error');
            } else {
                showStatus(`Could not load this Google Drive folder: ${error.message}`, 'error');
            }
        } finally {
            if (requestId === loadRequest) elements.refreshButton.disabled = false;
        }
    }

    elements.search.addEventListener('input', render);
    elements.favoritesToggle.addEventListener('click', () => {
        showFavorites = !showFavorites;
        render();
    });
    elements.refreshButton.addEventListener('click', loadFolder);
    elements.previewClose.addEventListener('click', () => elements.previewDialog.close());
    elements.previewDialog.addEventListener('click', event => {
        if (event.target === elements.previewDialog) elements.previewDialog.close();
    });
    window.addEventListener('popstate', () => {
        currentPath = getCurrentPath();
        folderChain = getFolderChain();
        renderBreadcrumbs();
        loadFolder();
    });
    document.addEventListener('visibilitychange', () => {
        if (!document.hidden) loadFolder();
    });
    window.addEventListener('keydown', event => {
        if (event.key === '/' && !event.ctrlKey && !event.metaKey && !event.altKey && document.activeElement !== elements.search) {
            event.preventDefault();
            elements.search.focus();
        }
        if (event.key === 'Escape' && elements.previewDialog.open) elements.previewDialog.close();
    });

    renderBreadcrumbs();
    loadFolder();
    window.setInterval(() => {
        if (!document.hidden) loadFolder();
    }, 45000);
})();

(function () {
    'use strict';

    const ROOT = 'studymaterial';
    const MANIFEST_URL = '/studymaterial/library.json';
    const RAW_ROOT = '/studymaterial/';
    const FAVORITES_KEY = 'study-material-favorites';
    const RECENTS_KEY = 'study-material-recents';
    const PREVIEWABLE_TEXT = new Set(['md', 'txt', 'csv', 'json', 'js', 'ts', 'css', 'html', 'xml', 'yaml', 'yml', 'py', 'java', 'c', 'cpp', 'h', 'sh']);
    const IMAGE_EXTENSIONS = new Set(['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'avif']);
    const PDF_EXTENSIONS = new Set(['pdf']);
    const AUDIO_EXTENSIONS = new Set(['mp3', 'wav', 'ogg', 'm4a', 'aac']);
    const VIDEO_EXTENSIONS = new Set(['mp4', 'webm', 'mov', 'm4v']);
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
        breadcrumbs: document.getElementById('breadcrumbs'),
        count: document.getElementById('studyCount'),
        favoritesToggle: document.getElementById('favoritesToggle'),
        previewBody: document.getElementById('previewBody'),
        previewClose: document.getElementById('previewClose'),
        previewDialog: document.getElementById('previewDialog'),
        previewDownload: document.getElementById('previewDownload'),
        previewDownloadFeedback: document.getElementById('previewDownloadFeedback'),
        previewOpen: document.getElementById('previewOpen'),
        previewTitle: document.getElementById('previewTitle'),
        recents: document.getElementById('studyRecents'),
        refreshButton: document.getElementById('refreshButton'),
        results: document.getElementById('studyResults'),
        search: document.getElementById('studySearch'),
        status: document.getElementById('studyStatus'),
        surpriseButton: document.getElementById('surpriseButton')
    };

    let files = [];
    let directories = [];
    let favorites = readStorage(FAVORITES_KEY, []);
    let recentFiles = readStorage(RECENTS_KEY, []);
    let showFavorites = false;
    let currentPath = getCurrentPath();
    let downloadUrl = '';

    function readStorage(key, fallback) {
        try {
            const value = JSON.parse(localStorage.getItem(key) || 'null');
            return Array.isArray(value) ? value : fallback;
        } catch {
            return fallback;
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
        const path = new URLSearchParams(window.location.search).get('path') || '';
        return path.split('/').filter(Boolean).join('/');
    }

    function getExtension(path) {
        const name = path.split('/').pop() || '';
        const dot = name.lastIndexOf('.');
        return dot > 0 ? name.slice(dot + 1).toLowerCase() : '';
    }

    function getName(path) {
        return path.split('/').filter(Boolean).pop() || path;
    }

    function getRawUrl(path) {
        return RAW_ROOT + path.split('/').map(encodeURIComponent).join('/');
    }

    function getFileType(path) {
        const extension = getExtension(path);
        if (PDF_EXTENSIONS.has(extension)) return 'PDF';
        if (IMAGE_EXTENSIONS.has(extension)) return 'Image';
        if (VIDEO_EXTENSIONS.has(extension)) return 'Video';
        if (AUDIO_EXTENSIONS.has(extension)) return 'Audio';
        if (PREVIEWABLE_TEXT.has(extension)) return 'Text';
        return extension ? extension.toUpperCase() : 'File';
    }

    function isPreviewable(path) {
        const extension = getExtension(path);
        return PDF_EXTENSIONS.has(extension)
            || IMAGE_EXTENSIONS.has(extension)
            || VIDEO_EXTENSIONS.has(extension)
            || AUDIO_EXTENSIONS.has(extension)
            || PREVIEWABLE_TEXT.has(extension);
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

    function getDirectoryContents(path) {
        const prefix = path ? `${path}/` : '';
        const childFolders = new Set();
        const childFiles = [];

        files.forEach(file => {
            if (!file.path.startsWith(prefix)) return;
            const remainder = file.path.slice(prefix.length);
            if (!remainder) return;

            const separator = remainder.indexOf('/');
            if (separator === -1) {
                childFiles.push(file);
            } else {
                childFolders.add(remainder.slice(0, separator));
            }
        });

        return {
            folders: [...childFolders].map(name => {
                const folderPath = prefix + name;
                return {
                    name,
                    path: folderPath,
                    cover: getFolderCover(folderPath),
                    count: countDescendants(folderPath)
                };
            }),
            files: childFiles
        };
    }

    function countDescendants(path) {
        const prefix = `${path}/`;
        return files.filter(file => file.path.startsWith(prefix)).length;
    }

    function getFolderCover(path) {
        const prefix = `${path}/`;
        const folderName = getName(path).toLowerCase();
        const imageFiles = files
            .filter(file => file.path.startsWith(prefix) && !file.path.slice(prefix.length).includes('/') && IMAGE_EXTENSIONS.has(getExtension(file.path)))
            .sort((a, b) => a.path.localeCompare(b.path));
        const banner = imageFiles.find(file => /^banner\.(png|jpe?g|svg|webp|avif)$/i.test(getName(file.path)));
        if (banner) return banner.path;

        const namedCover = imageFiles.find(file => {
            const name = getName(file.path).toLowerCase();
            return name.includes(folderName) || /^(cover|thumbnail|thumb|poster)\./i.test(name);
        });
        return namedCover ? namedCover.path : '';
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

    function createCardShell(title, type, coverPath, emoji, coverType) {
        const card = document.createElement('article');
        card.className = 'study-card';

        const cover = document.createElement('div');
        cover.className = 'study-card-cover';
        if (coverType === 'pdf') {
            const frame = document.createElement('iframe');
            frame.src = `${getRawUrl(coverPath)}#page=1&toolbar=0&navpanes=0`;
            frame.title = `First page of ${title}`;
            frame.loading = 'lazy';
            frame.tabIndex = -1;
            cover.append(frame);
        } else if (coverPath) {
            const image = document.createElement('img');
            image.src = getRawUrl(coverPath);
            image.alt = `${title} cover`;
            image.loading = 'lazy';
            image.onerror = () => {
                image.remove();
                const fallback = document.createElement('span');
                fallback.className = 'study-card-emoji';
                fallback.textContent = emoji;
                cover.prepend(fallback);
            };
            cover.append(image);
        } else {
            const fallback = document.createElement('span');
            fallback.className = 'study-card-emoji';
            fallback.textContent = emoji;
            cover.append(fallback);
        }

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
        return { card, content };
    }

    function getFavoriteButton(path) {
        const isFavorite = favorites.includes(path);
        return createButton(isFavorite ? '★' : '☆', 'study-button study-button-secondary study-favorite', () => {
            favorites = favorites.includes(path)
                ? favorites.filter(favorite => favorite !== path)
                : [...favorites, path];
            saveStorage(FAVORITES_KEY, favorites);
            render();
        }, { 'aria-label': isFavorite ? 'Remove from favorites' : 'Add to favorites', 'aria-pressed': String(isFavorite) });
    }

    function addFolderCard(folder) {
        const { card, content } = createCardShell(folder.name, 'Folder', folder.cover, folderEmoji(folder.name));
        const description = document.createElement('p');
        description.className = 'study-card-description';
        description.textContent = `${folder.count} ${folder.count === 1 ? 'resource' : 'resources'}`;
        const actions = document.createElement('div');
        actions.className = 'study-card-actions';
        actions.append(createButton('Open folder →', 'study-button study-button-primary', () => navigateTo(folder.path)));
        content.append(description, actions);
        elements.results.append(card);
    }

    function addFileCard(file) {
        const name = getName(file.path);
        const extension = getExtension(file.path);
        const coverPath = PDF_EXTENSIONS.has(extension) || IMAGE_EXTENSIONS.has(extension) ? file.path : '';
        const coverType = PDF_EXTENSIONS.has(extension) ? 'pdf' : 'image';
        const { card, content } = createCardShell(name, getFileType(file.path), coverPath, '📄', coverType);
        const description = document.createElement('p');
        description.className = 'study-card-description';
        description.textContent = formatFileSize(file.size);
        const actions = document.createElement('div');
        actions.className = 'study-card-actions';
        const previewButton = createButton(isPreviewable(file.path) ? 'Preview' : 'Open', 'study-button study-button-primary', () => openPreview(file));
        const downloadButton = createButton('↓', 'study-button study-button-secondary', () => downloadResource(file.path, downloadButton), {
            'aria-label': `Download ${name}`,
            title: `Download ${name}`
        });
        actions.append(previewButton, downloadButton, getFavoriteButton(file.path));
        if (!isPreviewable(file.path)) {
            previewButton.setAttribute('aria-label', `Open ${name} in a new tab`);
        }
        content.append(description, actions);
        elements.results.append(card);
    }

    function formatFileSize(bytes) {
        if (!bytes) return 'Study resource';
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

    function renderBreadcrumbs() {
        elements.breadcrumbs.replaceChildren();
        const segments = currentPath.split('/').filter(Boolean);
        const root = document.createElement('a');
        root.href = '/studymaterial/';
        root.textContent = 'All material';
        if (!segments.length) root.setAttribute('aria-current', 'page');
        root.addEventListener('click', event => {
            event.preventDefault();
            navigateTo('');
        });
        elements.breadcrumbs.append(root);

        let path = '';
        segments.forEach((segment, index) => {
            const separator = document.createElement('span');
            separator.setAttribute('aria-hidden', 'true');
            separator.textContent = '›';
            elements.breadcrumbs.append(separator);
            path = path ? `${path}/${segment}` : segment;
            const link = document.createElement('a');
            link.href = `/studymaterial/?path=${encodeURIComponent(path)}`;
            link.textContent = segment;
            if (index === segments.length - 1) link.setAttribute('aria-current', 'page');
            link.addEventListener('click', event => {
                event.preventDefault();
                navigateTo(path);
            });
            elements.breadcrumbs.append(link);
        });
    }

    function navigateTo(path) {
        currentPath = path;
        const url = new URL(window.location.href);
        if (path) url.searchParams.set('path', path);
        else url.searchParams.delete('path');
        window.history.pushState({ path }, '', url);
        elements.search.value = '';
        render();
    }

    function render() {
        renderBreadcrumbs();
        const contents = getDirectoryContents(currentPath);
        const query = elements.search.value.trim().toLowerCase();
        let folders = contents.folders;
        let visibleFiles = contents.files;

        if (showFavorites) {
            folders = [];
            visibleFiles = files.filter(file => favorites.includes(file.path));
        }
        if (query) {
            folders = folders.filter(folder => folder.name.toLowerCase().includes(query));
            visibleFiles = visibleFiles.filter(file => getName(file.path).toLowerCase().includes(query));
        }

        folders.sort((a, b) => a.name.localeCompare(b.name));
        visibleFiles.sort((a, b) => a.path.localeCompare(b.path));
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
                heading.textContent = 'No matches found';
                detail.textContent = 'Try a different search, or clear the search box.';
            } else {
                heading.textContent = 'This folder is ready for your notes';
                detail.textContent = 'Add folders and files to the studymaterial directory in the repository and they will show up here.';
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
        recentFiles.slice(0, 5).forEach(path => {
            const link = document.createElement('a');
            link.className = 'study-recent-link';
            link.href = getRawUrl(path);
            link.target = '_blank';
            link.rel = 'noopener noreferrer';
            link.textContent = getName(path);
            link.title = path;
            list.append(link);
        });
        elements.recents.append(heading, list);
    }

    function recordRecent(path) {
        recentFiles = [path, ...recentFiles.filter(item => item !== path)].slice(0, 5);
        saveStorage(RECENTS_KEY, recentFiles);
        renderRecents();
    }

    function openPreview(file) {
        const url = getRawUrl(file.path);
        downloadUrl = url;
        elements.previewTitle.textContent = getName(file.path);
        elements.previewOpen.href = url;
        elements.previewBody.replaceChildren();
        elements.previewDownloadFeedback.hidden = true;
        elements.previewDownloadFeedback.textContent = '';
        recordRecent(file.path);

        const extension = getExtension(file.path);
        if (PDF_EXTENSIONS.has(extension)) {
            const frame = document.createElement('iframe');
            frame.src = `${url}#page=1&toolbar=0&navpanes=0`;
            frame.title = `First page of ${getName(file.path)}`;
            elements.previewBody.append(frame);
        } else if (IMAGE_EXTENSIONS.has(extension)) {
            const image = document.createElement('img');
            image.src = url;
            image.alt = getName(file.path);
            elements.previewBody.append(image);
        } else if (VIDEO_EXTENSIONS.has(extension)) {
            const video = document.createElement('video');
            video.src = url;
            video.controls = true;
            video.playsInline = true;
            elements.previewBody.append(video);
        } else if (AUDIO_EXTENSIONS.has(extension)) {
            const audio = document.createElement('audio');
            audio.src = url;
            audio.controls = true;
            elements.previewBody.append(audio);
        } else if (PREVIEWABLE_TEXT.has(extension)) {
            const message = document.createElement('div');
            message.className = 'study-preview-message';
            const text = document.createElement('p');
            text.textContent = 'Text files open in a new browser tab so they remain easy to read and copy.';
            const link = document.createElement('a');
            link.className = 'study-button study-button-secondary';
            link.href = url;
            link.target = '_blank';
            link.rel = 'noopener noreferrer';
            link.textContent = 'Open text in a new tab';
            message.append(text, link);
            elements.previewBody.append(message);
        } else {
            elements.previewOpen.click();
            return;
        }

        if (!elements.previewDialog.open) elements.previewDialog.showModal();
    }

    async function downloadResource(path, button) {
        const originalText = button.textContent;
        const url = getRawUrl(path);
        button.disabled = true;
        button.textContent = '…';
        if (button === elements.previewDownload) {
            elements.previewDownloadFeedback.hidden = true;
            elements.previewDownloadFeedback.textContent = '';
        }
        try {
            const response = await fetch(url);
            if (!response.ok) throw new Error(`Download failed (${response.status}).`);
            const blob = await response.blob();
            const objectUrl = URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = objectUrl;
            link.download = getName(path);
            document.body.append(link);
            link.click();
            link.remove();
            window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
        } catch (error) {
            const message = `${error.message} Use “Open in new tab” and save the file from there.`;
            if (button === elements.previewDownload) {
                elements.previewDownloadFeedback.textContent = message;
                elements.previewDownloadFeedback.hidden = false;
            } else {
                showStatus(message, 'error');
            }
        } finally {
            button.disabled = false;
            button.textContent = originalText;
        }
    }

    function downloadPreview() {
        const path = downloadUrl.slice(RAW_ROOT.length).split('/').map(decodeURIComponent).join('/');
        return downloadResource(path, elements.previewDownload);
    }

    function surpriseMe() {
        const contents = getDirectoryContents(currentPath);
        const candidates = contents.files.filter(file => isPreviewable(file.path));
        if (candidates.length) {
            openPreview(candidates[Math.floor(Math.random() * candidates.length)]);
            return;
        }
        if (files.length) {
            const randomFile = files[Math.floor(Math.random() * files.length)];
            openPreview(randomFile);
            return;
        }
        showStatus('Add some study files to the repository first, then try again.', 'error');
    }

    function handleTree(tree) {
        const prefix = `${ROOT}/`;
        files = tree
            .filter(item => item.type === 'blob' && item.path.startsWith(prefix))
            .filter(item => item.path !== `${ROOT}/index.html`)
            .map(item => ({ path: item.path.slice(prefix.length), size: item.size || 0 }))
            .filter(item => item.path && !item.path.split('/').some(segment => segment.startsWith('.')));
        directories = [...new Set(files.map(file => {
            const parts = file.path.split('/');
            return parts.slice(0, -1).map((_, index) => parts.slice(0, index + 1).join('/'));
        }).flat())];

        if (currentPath && !directories.includes(currentPath) && !files.some(file => file.path.startsWith(`${currentPath}/`))) {
            currentPath = '';
            window.history.replaceState({ path: '' }, '', '/studymaterial/');
        }
        hideStatus();
        render();
    }

    async function loadTree() {
        showStatus('Loading your library…', 'loading');
        elements.refreshButton.disabled = true;
        try {
            const response = await fetch(`${MANIFEST_URL}?v=${Date.now()}`, {
                cache: 'no-store'
            });
            if (!response.ok) {
                if (response.status === 404) throw new Error('The study library index is missing. Push a change under studymaterial/ to generate it.');
                throw new Error(`Could not load the study library index (${response.status}).`);
            }
            const data = await response.json();
            if (!Array.isArray(data.tree)) throw new Error('The study library index has an invalid format.');
            handleTree(data.tree);
        } catch (error) {
            showStatus(`${error.message} Check your connection and try refreshing.`, 'error');
        } finally {
            elements.refreshButton.disabled = false;
        }
    }

    elements.search.addEventListener('input', render);
    elements.favoritesToggle.addEventListener('click', () => {
        showFavorites = !showFavorites;
        render();
    });
    elements.refreshButton.addEventListener('click', loadTree);
    elements.surpriseButton.addEventListener('click', surpriseMe);
    elements.previewClose.addEventListener('click', () => elements.previewDialog.close());
    elements.previewDialog.addEventListener('click', event => {
        if (event.target === elements.previewDialog) elements.previewDialog.close();
    });
    elements.previewDownload.addEventListener('click', downloadPreview);
    window.addEventListener('popstate', () => {
        currentPath = getCurrentPath();
        render();
    });
    window.addEventListener('keydown', event => {
        if (event.key === '/' && !event.ctrlKey && !event.metaKey && !event.altKey && document.activeElement !== elements.search) {
            event.preventDefault();
            elements.search.focus();
        }
        if (event.key === 'Escape' && elements.previewDialog.open) elements.previewDialog.close();
    });

    loadTree();
})();

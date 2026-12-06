(() => {
  'use strict';
  const DB_NAME = 'musicflow-library';
  const DB_VERSION = 1;
  const STORE = 'tracks';
  const COLORS = ['linear-gradient(135deg,#57469c,#bc7186)','linear-gradient(135deg,#325d69,#75aaa0)','linear-gradient(135deg,#80503e,#d39b69)','linear-gradient(135deg,#4d714b,#9ebd67)','linear-gradient(135deg,#8a456e,#cf7f97)','linear-gradient(135deg,#46618d,#79a3d2)','linear-gradient(135deg,#75653d,#c4a967)'];
  const $ = (id) => document.getElementById(id);
  const audio = $('audioPlayer');
  let db;
  let tracks = [];
  let currentId = null;
  let favoritesOnly = false;
  let shuffle = false;
  let repeat = 0;
  let sortNewest = true;
  let toastTimer;
  let objectUrl = null;

  function openDatabase() {
    return new Promise((resolve, reject) => {
      if (!('indexedDB' in window)) return reject(new Error('This browser does not support local music storage.'));
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const store = request.result.createObjectStore(STORE, { keyPath: 'id' });
        store.createIndex('addedAt', 'addedAt');
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error('Could not open your music library.'));
    });
  }
  function requestPromise(request) {
    return new Promise((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error('Storage request failed.'));
    });
  }
  async function getAllTracks() {
    return requestPromise(db.transaction(STORE, 'readonly').objectStore(STORE).getAll());
  }
  async function saveTrack(track) {
    return requestPromise(db.transaction(STORE, 'readwrite').objectStore(STORE).put(track));
  }
  async function deleteTrack(id) {
    return requestPromise(db.transaction(STORE, 'readwrite').objectStore(STORE).delete(id));
  }
  function safeName(file) { return file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim() || file.name; }
  function parseName(file) {
    const title = safeName(file);
    const parts = title.split(' - ');
    return parts.length > 1 ? { artist: parts[0].trim(), title: parts.slice(1).join(' - ').trim() } : { artist: 'Unknown artist', title };
  }
  function formatTime(seconds) {
    if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
    const min = Math.floor(seconds / 60);
    const sec = Math.floor(seconds % 60).toString().padStart(2, '0');
    return `${min}:${sec}`;
  }
  function formatDate(timestamp) {
    return new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' }).format(new Date(timestamp));
  }
  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
  }
  function showToast(message) {
    const toast = $('toast');
    toast.textContent = message;
    toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('show'), 2600);
  }
  function visibleTracks() {
    const query = $('searchInput').value.trim().toLowerCase();
    return tracks.filter((track) => (!favoritesOnly || track.favorite) && (!query || `${track.title} ${track.artist} ${track.album || ''}`.toLowerCase().includes(query)))
      .sort((a, b) => sortNewest ? b.addedAt - a.addedAt : a.title.localeCompare(b.title));
  }
  function render() {
    const list = $('trackList');
    const visible = visibleTracks();
    $('trackCount').textContent = `${tracks.length} ${tracks.length === 1 ? 'track' : 'tracks'}`;
    $('favoriteCount').textContent = tracks.filter((track) => track.favorite).length;
    $('emptyState').hidden = tracks.length > 0;
    $('libraryTable').hidden = tracks.length === 0;
    $('noResults').hidden = tracks.length === 0 || visible.length > 0;
    list.innerHTML = visible.map((track, index) => {
      const playing = track.id === currentId;
      const color = COLORS[Math.abs(hash(track.id)) % COLORS.length];
      return `<div class="track-row${playing ? ' playing' : ''}" data-track-id="${escapeHtml(track.id)}" role="button" tabindex="0" aria-label="Play ${escapeHtml(track.title)} by ${escapeHtml(track.artist)}"><span class="row-number"><span>${index + 1}</span></span><span class="row-play">${playing && !audio.paused ? '♫' : '▶'}</span><div class="track-main"><div class="track-cover" style="background:${color}">♫</div><div class="track-title-wrap"><span class="track-title">${escapeHtml(track.title)}</span><span class="track-artist">${escapeHtml(track.artist)}</span></div></div><span class="track-album">${escapeHtml(track.album || '—')}</span><span class="track-date">${formatDate(track.addedAt)}</span><span class="track-duration">${formatTime(track.duration || 0)}</span><button class="row-like${track.favorite ? ' liked' : ''}" type="button" data-favorite="${escapeHtml(track.id)}" aria-label="${track.favorite ? 'Remove from' : 'Add to'} favorites" title="${track.favorite ? 'Remove from' : 'Add to'} favorites">${track.favorite ? '♥' : '♡'}</button></div>`;
    }).join('');
    list.querySelectorAll('.track-row').forEach((row) => {
      row.addEventListener('click', (event) => {
        if (event.target.closest('[data-favorite]')) return;
        playTrack(row.dataset.trackId);
      });
      row.addEventListener('keydown', (event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); playTrack(row.dataset.trackId); } });
    });
    list.querySelectorAll('[data-favorite]').forEach((button) => button.addEventListener('click', (event) => { event.stopPropagation(); toggleFavorite(button.dataset.favorite); }));
    updatePlayer();
  }
  function hash(text) { let value = 0; for (let i = 0; i < text.length; i++) value = ((value << 5) - value + text.charCodeAt(i)) | 0; return value; }
  function updatePlayer() {
    const track = tracks.find((item) => item.id === currentId);
    $('currentTitle').textContent = track ? track.title : 'Choose a track';
    $('currentArtist').textContent = track ? track.artist : 'Your library is waiting';
    $('currentCover').style.background = track ? COLORS[Math.abs(hash(track.id)) % COLORS.length] : '';
    $('currentCover').firstElementChild.textContent = track ? '♫' : '♫';
    $('playIcon').textContent = track && !audio.paused ? 'Ⅱ' : '▶';
    $('playButton').setAttribute('aria-label', track && !audio.paused ? 'Pause' : 'Play');
    $('likeCurrent').classList.toggle('liked', Boolean(track && track.favorite));
    $('likeCurrent').textContent = track && track.favorite ? '♥' : '♡';
    $('seekBar').value = audio.duration ? Math.round((audio.currentTime / audio.duration) * 1000) : 0;
    $('currentTime').textContent = formatTime(audio.currentTime);
    $('totalTime').textContent = formatTime(audio.duration);
  }
  async function playTrack(id) {
    const track = tracks.find((item) => item.id === id);
    if (!track) return;
    if (currentId === id && audio.src) {
      if (audio.paused) { try { await audio.play(); } catch { showToast('Could not play this audio file.'); } }
      else audio.pause();
      render(); return;
    }
    currentId = id;
    if (objectUrl) URL.revokeObjectURL(objectUrl);
    objectUrl = URL.createObjectURL(track.blob);
    audio.src = objectUrl;
    try { await audio.play(); } catch { showToast('Could not play this audio file in your browser.'); }
    render();
  }
  function nextTrack(direction = 1) {
    const list = visibleTracks();
    if (!list.length) return;
    const currentIndex = list.findIndex((track) => track.id === currentId);
    let nextIndex;
    if (shuffle && list.length > 1) {
      do { nextIndex = Math.floor(Math.random() * list.length); } while (nextIndex === currentIndex);
    } else nextIndex = (currentIndex + direction + list.length) % list.length;
    playTrack(list[nextIndex].id);
  }
  async function toggleFavorite(id) {
    const track = tracks.find((item) => item.id === id);
    if (!track) return;
    track.favorite = !track.favorite;
    try { await saveTrack(track); render(); } catch { showToast('Could not update favorites.'); }
  }
  async function addFiles(fileList) {
    const files = Array.from(fileList).filter((file) => file.type.startsWith('audio/') || /\.(mp3|wav|ogg|m4a|flac|aac|opus|aiff|wma)$/i.test(file.name));
    if (!files.length) { showToast('No supported audio files found.'); return; }
    let added = 0;
    for (const file of files) {
      const duplicate = tracks.some((track) => track.name === file.name && track.size === file.size && track.lastModified === file.lastModified);
      if (duplicate) continue;
      const details = parseName(file);
      const track = { id: `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`, name: file.name, size: file.size, lastModified: file.lastModified, title: details.title, artist: details.artist, album: '', duration: 0, addedAt: Date.now(), favorite: false, blob: file };
      try {
        await saveTrack(track);
        tracks.unshift(track);
        added++;
      } catch (error) {
        console.error(error);
        showToast('Storage is full or unavailable. Some tracks could not be saved.');
        break;
      }
    }
    render();
    showToast(added ? `Added ${added} ${added === 1 ? 'track' : 'tracks'} to your library` : 'Those tracks are already in your library.');
  }
  async function removeCurrentTrack() {
    const track = tracks.find((item) => item.id === currentId);
    if (!track) return;
    if (!confirm(`Remove “${track.title}” from your MusicFlow library?`)) return;
    audio.pause(); audio.removeAttribute('src'); audio.load();
    if (objectUrl) URL.revokeObjectURL(objectUrl);
    objectUrl = null;
    try { await deleteTrack(track.id); tracks = tracks.filter((item) => item.id !== track.id); currentId = null; render(); showToast('Track removed from your library.'); }
    catch { showToast('Could not remove this track.'); }
  }
  function openPicker() { $('fileInput').click(); }

  $('addMusicHero').addEventListener('click', openPicker);
  $('addMusicButton').addEventListener('click', openPicker);
  $('addMusicEmpty').addEventListener('click', openPicker);
  $('dialogAddMusic').addEventListener('click', () => { $('infoDialog').close(); openPicker(); });
  $('fileInput').addEventListener('change', (event) => { addFiles(event.target.files); event.target.value = ''; });
  $('searchInput').addEventListener('input', render);
  $('favoritesNav').addEventListener('click', () => { favoritesOnly = !favoritesOnly; $('favoritesNav').classList.toggle('active', favoritesOnly); document.querySelector('.nav-item:not(#favoritesNav)').classList.toggle('active', !favoritesOnly); $('libraryTitle').firstChild.textContent = favoritesOnly ? 'Favorites ' : 'Your library '; render(); });
  $('sortButton').addEventListener('click', () => { sortNewest = !sortNewest; $('sortButton').innerHTML = `${sortNewest ? 'Recently added' : 'Title'} <span>⌄</span>`; render(); });
  $('playButton').addEventListener('click', () => {
    if (!currentId) { const first = visibleTracks()[0] || tracks[0]; if (first) playTrack(first.id); return; }
    if (audio.paused) audio.play().catch(() => showToast('Could not play this audio file.')); else audio.pause();
    updatePlayer(); render();
  });
  $('previousButton').addEventListener('click', () => { if (audio.currentTime > 3) audio.currentTime = 0; else nextTrack(-1); });
  $('nextButton').addEventListener('click', () => nextTrack(1));
  $('shuffleButton').addEventListener('click', () => { shuffle = !shuffle; $('shuffleButton').classList.toggle('enabled', shuffle); showToast(shuffle ? 'Shuffle on' : 'Shuffle off'); });
  $('repeatButton').addEventListener('click', () => { repeat = (repeat + 1) % 3; $('repeatButton').classList.toggle('enabled', repeat > 0); $('repeatButton').textContent = repeat === 2 ? '↻¹' : '↻'; $('repeatButton').title = ['Repeat off', 'Repeat all', 'Repeat one'][repeat]; $('repeatButton').setAttribute('aria-label', $('repeatButton').title); });
  $('seekBar').addEventListener('input', () => { if (audio.duration) audio.currentTime = (Number($('seekBar').value) / 1000) * audio.duration; });
  $('volumeBar').addEventListener('input', () => { audio.volume = Number($('volumeBar').value); });
  $('likeCurrent').addEventListener('click', () => { if (currentId) toggleFavorite(currentId); });
  $('queueButton').addEventListener('click', removeCurrentTrack);
  $('howItWorks').addEventListener('click', () => $('infoDialog').showModal());
  $('closeDialog').addEventListener('click', () => $('infoDialog').close());
  $('newPlaylist').addEventListener('click', () => showToast('Playlist creation is coming soon.'));
  audio.addEventListener('timeupdate', updatePlayer);
  audio.addEventListener('loadedmetadata', async () => {
    const track = tracks.find((item) => item.id === currentId);
    if (track && Number.isFinite(audio.duration)) { track.duration = audio.duration; try { await saveTrack(track); } catch {} render(); }
  });
  audio.addEventListener('play', () => { updatePlayer(); render(); });
  audio.addEventListener('pause', () => { updatePlayer(); render(); });
  audio.addEventListener('ended', () => { if (repeat === 2) { audio.currentTime = 0; audio.play(); } else if (repeat === 1 || visibleTracks().length > 1) nextTrack(1); else updatePlayer(); });
  document.addEventListener('keydown', (event) => {
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') { event.preventDefault(); $('searchInput').focus(); }
    if (event.code === 'Space' && !['INPUT', 'TEXTAREA', 'BUTTON'].includes(document.activeElement.tagName) && !$('infoDialog').open) { event.preventDefault(); $('playButton').click(); }
  });
  const main = $('libraryTable');
  ['dragenter', 'dragover'].forEach((type) => main.addEventListener(type, (event) => { event.preventDefault(); main.classList.add('drag-over'); }));
  ['dragleave', 'drop'].forEach((type) => main.addEventListener(type, (event) => { event.preventDefault(); main.classList.remove('drag-over'); }));
  main.addEventListener('drop', (event) => addFiles(event.dataTransfer.files));
  $('addMusicHero').addEventListener('contextmenu', (event) => { event.preventDefault(); $('folderInput').click(); });
  $('folderInput').addEventListener('change', (event) => { addFiles(event.target.files); event.target.value = ''; });
  window.addEventListener('beforeunload', () => { if (objectUrl) URL.revokeObjectURL(objectUrl); });

  openDatabase().then(async (connection) => {
    db = connection;
    tracks = await getAllTracks();
    render();
  }).catch((error) => {
    console.error(error);
    render();
    showToast('Local storage is unavailable. Try opening MusicFlow in a modern browser.');
  });
})();

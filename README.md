# MusicFlow

MusicFlow is a lightweight, offline-first music player that runs in your browser. Add audio files from your device, then listen later without an internet connection. Your music is stored locally in the browser using IndexedDB and is never uploaded.

## Run it

Open `index.html` in a modern browser. For the most reliable IndexedDB support, serve this folder from a local static web server (for example, `python -m http.server`) and visit the local address. No build step or external runtime dependencies are required.

## Use it

- Choose **Add your music** or drag audio files onto the library.
- Search and sort your tracks, or favorite songs.
- Use the player controls for play/pause, seeking, volume, shuffle, repeat, and track navigation.
- Files remain in this browser on this device. Clearing browser data or moving to a different browser/device removes access to the saved library; add the files again to restore it.

MusicFlow uses system fonts if optional web fonts are not available. Audio playback depends on the formats supported by your browser.

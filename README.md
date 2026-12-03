# Desktop Music Player & Audio Downloader

Full-stack desktop music streaming and downloading application built with a React frontend, local Python backend server, and FFmpeg audio processing.

## Architecture & Features
- **Client-Server Architecture:** React web interface communicating with a local Python backend service (`Cod/`) for media search, stream extraction, and downloads.
- **Audio Processing (FFmpeg):** Automated audio conversion, metadata handling, and local track storage.
- **Cloud Sync (Supabase):** User authentication, playlists, listening history, and themes synced with Row Level Security (RLS).
- **Playback Features:** Smart Queue, Daily Mixes, synchronized Karaoke lyrics, Crossfade, Sleep Timer, and listening statistics.

import './App.css';
import { useState, useRef, useEffect } from 'react';
import { useColor } from 'color-thief-react';
import { DragDropContext, Droppable, Draggable } from '@hello-pangea/dnd';

const API_BASE = "http://127.0.0.1:5000";

const sanitizeSongs = (songs) => {
  if (!Array.isArray(songs)) return songs;
  return songs.map(song => {
    const { url, stream_url, ...rest } = song;
    return rest;
  });
};

const sanitizePlaylists = (playlists) => {
  if (!playlists) return playlists;
  const sanitized = {};
  for (const key in playlists) {
    sanitized[key] = sanitizeSongs(playlists[key]);
  }
  return sanitized;
};

function App() {
  const [user, setUser] = useState(localStorage.getItem('user_id') || null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isLoginView, setIsLoginView] = useState(true);

  const [profileName, setProfileName] = useState(localStorage.getItem('profileName') || '');
  const [profileAvatar, setProfileAvatar] = useState(localStorage.getItem('profileAvatar') || '');

  const [view, setView] = useState('home');
  const [homeData, setHomeData] = useState([]);
  const [playlistData, setPlaylistData] = useState(null);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [playlistSearchQuery, setPlaylistSearchQuery] = useState('');
  const [playlistSearchResults, setPlaylistSearchResults] = useState([]);
  const [downloads, setDownloads] = useState([]);
  const [favorites, setFavorites] = useState([]);
  const [favoriteTitles, setFavoriteTitles] = useState([]);
  const [dislikedSongs, setDislikedSongs] = useState(JSON.parse(localStorage.getItem('dislikedSongs') || '[]'));
  const [customPlaylists, setCustomPlaylists] = useState({});
  const [currentCustomPlaylist, setCurrentCustomPlaylist] = useState(null);

  const [spotifyLink, setSpotifyLink] = useState('');
  const [isSpotifyImporting, setIsSpotifyImporting] = useState(false);

  const [sortOption, setSortOption] = useState('recent');
  const [viewMode, setViewMode] = useState('list');
  const [showSortMenu, setShowSortMenu] = useState(false);

  const [showModal, setShowModal] = useState(false);
  const [songToAdd, setSongToAdd] = useState(null);
  const [newPlaylistName, setNewPlaylistName] = useState('');

  const [activeQueue, setActiveQueue] = useState([]);
  const [currentIndex, setCurrentIndex] = useState(null);
  const [currentSongUrl, setCurrentSongUrl] = useState(null);
  const [loadingUrl, setLoadingUrl] = useState(null);
  const [artistInfo, setArtistInfo] = useState(null);

  const [isLooping, setIsLooping] = useState(false);
  const [isShuffle, setIsShuffle] = useState(false);
  const [volume, setVolume] = useState(1);
  const [isPlaying, setIsPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState(0);
  const [hasCountedHistory, setHasCountedHistory] = useState(false);
  const [isRightPanelOpen, setIsRightPanelOpen] = useState(false);
  const [rightPanelTab, setRightPanelTab] = useState('queue');

  const [sleepTimerMinutes, setSleepTimerMinutes] = useState(0);
  const [sleepTimerActive, setSleepTimerActive] = useState(false);
  const [showSleepTimerMenu, setShowSleepTimerMenu] = useState(false);
  const [activeMenu, setActiveMenu] = useState(null);
  const sleepTimerRef = useRef(null);

  const [lyrics, setLyrics] = useState([]);
  const [isLyricsLoading, setIsLyricsLoading] = useState(false);
  const [playlistCovers, setPlaylistCovers] = useState(JSON.parse(localStorage.getItem('playlistCovers') || '{}'));
  const [isCrossfadeEnabled, setIsCrossfadeEnabled] = useState(localStorage.getItem('isCrossfadeEnabled') === 'true');
  const [scrollOpacity, setScrollOpacity] = useState(0);

  const [showSettings, setShowSettings] = useState(false);
  const [settingsTab, setSettingsTab] = useState('history');
  const [themeColor, setThemeColor] = useState(localStorage.getItem('themeColor') || '#1db954');
  const [contextMenu, setContextMenu] = useState({ show: false, x: 0, y: 0, song: null });
  const [historyData, setHistoryData] = useState([]);
  const [downloadedTitles, setDownloadedTitles] = useState([]);
  const [recentSearches, setRecentSearches] = useState([]);
  const [dailyMixes, setDailyMixes] = useState([]);
  const [moreLikeThis, setMoreLikeThis] = useState([]);

  const audioRef = useRef(null);
  const playSessionRef = useRef(0);
  const availableColors = ['#1db954', '#1d70b9', '#b91d1d', '#8a1db9', '#e8a317', '#e8177d'];

  const { data: bgColor } = useColor(activeQueue[currentIndex]?.thumbnail || '', 'hex', { crossOrigin: 'anonymous' });

  const handleOnDragEnd = (result) => {
    if (!result.destination) return;
    const items = Array.from(activeQueue);
    const sourceIndex = result.source.index + currentIndex + 1;
    const destinationIndex = result.destination.index + currentIndex + 1;
    const [reorderedItem] = items.splice(sourceIndex, 1);
    items.splice(destinationIndex, 0, reorderedItem);
    setActiveQueue(items);
  };

  const syncToCloud = async (updates) => {
    if (!user) return;
    try {
      const payload = {
        user_id: user,
        history: updates.history || JSON.parse(localStorage.getItem('listeningHistory') || '{}'),
        playlists: sanitizePlaylists(updates.playlists || customPlaylists),
        favorites: sanitizeSongs(updates.favorites || favorites),
        disliked: updates.disliked || dislikedSongs,
        theme: updates.theme || themeColor,
        profile_name: updates.profile_name !== undefined ? updates.profile_name : profileName,
        profile_avatar: updates.profile_avatar !== undefined ? updates.profile_avatar : profileAvatar
      };
      await fetch(`${API_BASE}/api/sync`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
    } catch (e) { console.error("Eroare la sincronizare", e); }
  };

  const handleAuth = async (type) => {
    try {
      const res = await fetch(`${API_BASE}/api/${type}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }) });
      const data = await res.json();

      if (data.status === 'success') {
        setUser(data.user);
        localStorage.setItem('user_id', data.user);
        fetch(`${API_BASE}/api/session`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ user_id: data.user }) });
        setEmail(''); setPassword('');
      } else { alert(data.error); }
    } catch (err) { alert("Nu ne-am putut conecta la server."); }
  };

  const handleLogout = () => {
    fetch(`${API_BASE}/api/logout`, { method: 'POST' });
    setUser(null); localStorage.clear(); setFavorites([]); setFavoriteTitles([]);
    setDislikedSongs([]); setCustomPlaylists({}); setProfileName(''); setProfileAvatar(''); setShowSettings(false);
  };

  const startSleepTimer = (minutes) => {
    if (sleepTimerRef.current) clearTimeout(sleepTimerRef.current);
    if (minutes === 0) {
      setSleepTimerActive(false); setSleepTimerMinutes(0); setShowSleepTimerMenu(false); return;
    }
    setSleepTimerActive(true); setSleepTimerMinutes(minutes); setShowSleepTimerMenu(false);
    sleepTimerRef.current = setTimeout(() => {
      if (audioRef.current) { audioRef.current.pause(); setIsPlaying(false); }
      setSleepTimerActive(false); setSleepTimerMinutes(0);
    }, minutes * 60 * 1000);
  };

  useEffect(() => {
    fetch(`${API_BASE}/api/session`).then(res => res.json()).then(data => {
      if (data.status === 'success' && data.user_id) { setUser(data.user_id); localStorage.setItem('user_id', data.user_id); }
    }).catch(e => console.error(e));

    const handleKeyDown = (e) => {
      if (e.code === 'Space' && e.target.tagName !== 'INPUT' && e.target.tagName !== 'TEXTAREA') {
        e.preventDefault();
        if (audioRef.current) {
          if (audioRef.current.paused) {
            const playPromise = audioRef.current.play();
            if (playPromise !== undefined) {
              playPromise.catch(error => {
                console.log("Play interrupted or auto-play prevented:", error);
              });
            }
          } else {
            audioRef.current.pause();
          }
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible' && audioRef.current) {
        setProgress(audioRef.current.currentTime);
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, []);

  useEffect(() => {
    if (!user) return;
    const fetchInitialData = async () => {
      try {
        const syncRes = await fetch(`${API_BASE}/api/sync/${user}`);
        const syncData = await syncRes.json();
        if (syncData.status === 'success') {
          const db = syncData.data;
          if (db.history) localStorage.setItem('listeningHistory', JSON.stringify(db.history));
          if (db.theme) { setThemeColor(db.theme); localStorage.setItem('themeColor', db.theme); }
          if (db.playlists) setCustomPlaylists(sanitizePlaylists(db.playlists));
          if (db.favorites) { 
            const sanitizedFavs = sanitizeSongs(db.favorites);
            setFavorites(sanitizedFavs); 
            setFavoriteTitles(sanitizedFavs.map(s => s.title)); 
          }
          if (db.disliked) { setDislikedSongs(db.disliked); localStorage.setItem('dislikedSongs', JSON.stringify(db.disliked)); }
          if (db.profile_name) { setProfileName(db.profile_name); localStorage.setItem('profileName', db.profile_name); }
          if (db.profile_avatar) { setProfileAvatar(db.profile_avatar); localStorage.setItem('profileAvatar', db.profile_avatar); }
        }

        const resHome = await fetch(`${API_BASE}/api/home`);
        const dataHome = await resHome.json();
        if (dataHome.status === 'success') setHomeData(dataHome.categories);

        const resLocal = await fetch(`${API_BASE}/api/local_library`);
        const dataLocal = await resLocal.json();
        if (dataLocal.status === 'success') setDownloadedTitles(dataLocal.data.map(s => s.title));

        const savedRecents = JSON.parse(localStorage.getItem('recentSearches') || '[]');
        setRecentSearches(savedRecents);

        const history = JSON.parse(localStorage.getItem('listeningHistory') || '{}');
        const sortedHistory = Object.values(history).sort((a, b) => b.count - a.count);
        const topArtists = [...new Set(sortedHistory.map(s => s.artist).filter(Boolean))].slice(0, 4);

        const mixes = topArtists.map((artist, idx) => ({
          id: `mix-${idx}`, title: `Daily Mix ${idx + 1}`, artist: `${artist} și alții`,
          thumbnail: sortedHistory.find(s => s.artist === artist)?.thumbnail || 'https://images.unsplash.com/photo-1614613535308-eb5fbd3d2c17?w=500&q=80'
        }));
        setDailyMixes(mixes);

        const moreCards = topArtists.map((artist, idx) => ({
          id: `more-${idx}`, title: `More like ${artist}`, artist: artist,
          thumbnail: sortedHistory.find(s => s.artist === artist)?.thumbnail || 'https://images.unsplash.com/photo-1614613535308-eb5fbd3d2c17?w=500&q=80'
        }));
        setMoreLikeThis(moreCards);
      } catch (error) { console.error("Eroare la încărcarea datelor:", error); }
    };
    fetchInitialData();
  }, [user]);

  const handleSearch = async () => {
    if (!query) return;
    const response = await fetch(`${API_BASE}/api/search`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ query: query }) });
    const data = await response.json();
    if (data.status === 'success') { setResults(data.results); setView('search'); }
  };

  const handlePlaylistSearch = async () => {
    if (!playlistSearchQuery) return;
    const response = await fetch(`${API_BASE}/api/search`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ query: playlistSearchQuery }) });
    const data = await response.json();
    if (data.status === 'success') { setPlaylistSearchResults(data.results); }
  };

  const handleAddFromLocalSearch = (song) => {
    const currentList = customPlaylists[currentCustomPlaylist] || [];
    if (!currentList.some(s => s.title === song.title)) {
      const songWithDate = { ...song, dateAdded: new Date().toLocaleDateString('ro-RO') };
      const newPlaylists = { ...customPlaylists, [currentCustomPlaylist]: [...currentList, songWithDate] };
      setCustomPlaylists(newPlaylists);
      syncToCloud({ playlists: newPlaylists });
    }
  };

  const loadDownloads = async () => {
    setView('downloads');
    try {
      const response = await fetch(`${API_BASE}/api/local_library`);
      const data = await response.json();
      if (data.status === 'success') { setDownloads(data.data); setDownloadedTitles(data.data.map(s => s.title)); }
    } catch (error) { alert("Nu mă pot conecta la server."); setView('home'); }
  };

  const loadPlaylist = async (chartId) => {
    setView('playlist'); setPlaylistData(null);
    try {
      const response = await fetch(`${API_BASE}/api/playlist/${chartId}`);
      const data = await response.json();
      if (data.status === 'success') setPlaylistData(data);
    } catch (error) { alert("Eroare de conexiune la server."); setView('home'); }
  };

  const openCustomPlaylist = (name) => { setCurrentCustomPlaylist(name); setView('single_custom_playlist'); setSortOption('recent'); };

  const handleToggleFavorite = async (song, e) => {
    if (e) e.stopPropagation();
    let newFavs = [...favorites];
    if (favoriteTitles.includes(song.title)) {
      newFavs = newFavs.filter(s => s.title !== song.title);
      setFavoriteTitles(favoriteTitles.filter(t => t !== song.title));
    } else {
      newFavs.push({ ...song, dateAdded: new Date().toLocaleDateString('ro-RO') });
      setFavoriteTitles([...favoriteTitles, song.title]);
    }
    setFavorites(newFavs); syncToCloud({ favorites: newFavs });
  };

  const handleToggleDislike = (song) => {
    let newDisliked = [...dislikedSongs];
    if (!newDisliked.includes(song.title)) {
      newDisliked.push(song.title); setDislikedSongs(newDisliked); localStorage.setItem('dislikedSongs', JSON.stringify(newDisliked));
      syncToCloud({ disliked: newDisliked });
      alert(`Piesa "${song.title}" a fost blocată din recomandări.`);
      playNext();
    }
  };

  const handleOfflineToggle = async (song, e) => {
    if (e) e.stopPropagation();
    if (downloadedTitles.includes(song.title)) {
      await fetch(`${API_BASE}/api/delete_local`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: song.title }) });
      setDownloadedTitles(prev => prev.filter(t => t !== song.title));
      setDownloads(prev => prev.filter(s => s.title !== song.title));
    } else {
      let targetUrl = song.url;
      if (!targetUrl) {
        const searchRes = await fetch(`${API_BASE}/api/search`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ query: `${song.title} ${song.artist}` }) });
        const searchData = await searchRes.json();
        if (searchData.status === 'success' && searchData.results.length > 0) targetUrl = searchData.results[0].url;
      }
      if (targetUrl) {
        await fetch(`${API_BASE}/api/download`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url: targetUrl, title: song.title }) });
        setDownloadedTitles(prev => [...prev, song.title]);
      }
    }
  };

  const handleOpenModal = (song, e) => { if (e) e.stopPropagation(); setSongToAdd(song); setShowModal(true); };

  const handleCreateNewPlaylist = async () => {
    if (!newPlaylistName) return;

    // Adaugă automat melodia curentă (songToAdd) în noul playlist!
    const initialSongs = songToAdd ? [{ ...songToAdd, dateAdded: new Date().toLocaleDateString('ro-RO') }] : [];
    const newPlaylists = { ...customPlaylists, [newPlaylistName]: initialSongs };

    setCustomPlaylists(newPlaylists);
    syncToCloud({ playlists: newPlaylists });
    setNewPlaylistName('');
  };

  const handleAddSongToPlaylist = async (playlistName) => {
    const currentList = customPlaylists[playlistName] || [];
    const songWithDate = { ...songToAdd, dateAdded: new Date().toLocaleDateString('ro-RO') };
    const updatedList = [...currentList, songWithDate];
    const newPlaylists = { ...customPlaylists, [playlistName]: updatedList };
    setCustomPlaylists(newPlaylists); syncToCloud({ playlists: newPlaylists }); setShowModal(false);
  };

  const handleRemoveFromPlaylist = (playlistName, songTitle, e) => {
    if (e) e.stopPropagation();
    const currentList = customPlaylists[playlistName] || [];
    const updatedList = currentList.filter(s => s.title !== songTitle);
    const newPlaylists = { ...customPlaylists, [playlistName]: updatedList };
    setCustomPlaylists(newPlaylists); syncToCloud({ playlists: newPlaylists });
  };

  const handleAddSpotifyToPlaylist = async () => {
    if (!spotifyLink.includes('track/') && !spotifyLink.includes('playlist/') && !spotifyLink.includes('album/')) {
      alert('Te rog introdu un link valid de Piesă, Playlist sau Album Spotify!'); return;
    }
    setIsSpotifyImporting(true);
    try {
      const response = await fetch(`${API_BASE}/api/import_spotify`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url: spotifyLink }) });
      const data = await response.json();

      if (data.status === 'success' && data.tracks.length > 0) {
        const currentList = customPlaylists[currentCustomPlaylist] || [];
        const newTracks = data.tracks.filter(t => !currentList.some(s => s.title === t.title)).map(t => ({ ...t, dateAdded: new Date().toLocaleDateString('ro-RO') }));
        const updatedList = [...currentList, ...newTracks];

        const newPlaylists = { ...customPlaylists, [currentCustomPlaylist]: updatedList };
        setCustomPlaylists(newPlaylists); syncToCloud({ playlists: newPlaylists });
        setSpotifyLink('');
        alert(`S-au adăugat ${newTracks.length} melodii noi! Ele vor fi căutate nativ pe YouTube când apeși Play.`);
      } else {
        alert(data.error || "Nu am putut prelua piesele.");
      }
    } catch (e) { alert("Eroare la conectarea cu Spotify."); }
    setIsSpotifyImporting(false);
  };

  const saveToHistory = (song) => {
    let history = JSON.parse(localStorage.getItem('listeningHistory') || '{}');
    const key = `${song.artist} - ${song.title}`;
    if (!history[key]) history[key] = { ...song, count: 1 };
    else history[key].count += 1;
    history[key].lastPlayed = Date.now();
    localStorage.setItem('listeningHistory', JSON.stringify(history)); syncToCloud({ history: history });
  };

  const openSettings = () => {
    const history = JSON.parse(localStorage.getItem('listeningHistory') || '{}');
    const sortedHistory = Object.values(history).sort((a, b) => (b.lastPlayed || 0) - (a.lastPlayed || 0));
    setHistoryData(sortedHistory); setShowSettings(true);
  };

  const changeTheme = (color) => { setThemeColor(color); localStorage.setItem('themeColor', color); syncToCloud({ theme: color }); };

  const handleAddToQueue = (song, e) => {
    if (e) e.stopPropagation();
    if (activeQueue.length > 0 && currentIndex !== null) {
      const newQueue = [...activeQueue];
      newQueue.splice(currentIndex + 1, 0, song);
      setActiveQueue(newQueue);
    } else {
      playSong([song], 0);
    }
    setActiveMenu(null);
  };

  const prefetchQueue = async (queue, startIndex) => {
    const nextSong = queue[startIndex + 1];
    if (!nextSong || downloadedTitles.includes(nextSong.title) || nextSong.stream_url) return;
    try {
      let targetUrl = null;
      const searchRes = await fetch(`${API_BASE}/api/search`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ query: `${nextSong.title} ${nextSong.artist} audio` }) });
      const searchData = await searchRes.json();
      if (searchData.status === 'success' && searchData.results.length > 0) {
        targetUrl = searchData.results[0].url; 
        queue[startIndex + 1] = { ...queue[startIndex + 1], url: targetUrl }; 
        if (!queue[startIndex + 1].thumbnail) {
          queue[startIndex + 1] = { ...queue[startIndex + 1], thumbnail: searchData.results[0].thumbnail };
        }
        setActiveQueue([...queue]);
      }
      
      if (targetUrl) {
        const streamRes = await fetch(`${API_BASE}/api/stream`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url: targetUrl }) });
        const streamData = await streamRes.json();
        if (streamData.status === 'success') {
          queue[startIndex + 1] = { ...queue[startIndex + 1], stream_url: streamData.stream_url };
          setActiveQueue([...queue]);
        }
      }
    } catch (e) { console.error("Eroare prefetch:", e); }
  };

  const loadLyrics = async () => {
    if (currentIndex === null || !activeQueue[currentIndex]) return;
    setView('lyrics'); setLyrics([]); setIsLyricsLoading(true);
    const song = activeQueue[currentIndex];
    try {
      const res = await fetch(`${API_BASE}/api/lyrics`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: song.title, artist: song.artist }) });
      const data = await res.json();
      if (data.status === 'success' && data.data.syncedLyrics) {
        const lines = data.data.syncedLyrics.split('\n');
        const parsedLyrics = [];
        lines.forEach(line => {
          const match = line.match(/\[(\d{2}):(\d{2}(?:\.\d+)?)\](.*)/);
          if (match) parsedLyrics.push({ time: parseInt(match[1]) * 60 + parseFloat(match[2]), text: match[3].trim() });
        });
        setLyrics(parsedLyrics.filter(l => l.text !== ''));
      } else if (data.status === 'success' && data.data.plainLyrics) {
        setLyrics([{ time: 0, text: "Avem doar varianta nesincronizată:" }, ...data.data.plainLyrics.split('\n').map(l => ({ time: 0, text: l }))]);
      } else { setLyrics([{ time: 0, text: "Versurile nu au fost găsite." }]); }
    } catch (err) { setLyrics([{ time: 0, text: "Eroare la preluarea versurilor." }]); }
    setIsLyricsLoading(false);
  };

  useEffect(() => { if (view === 'lyrics' && activeQueue[currentIndex]) loadLyrics(); }, [currentIndex]);
  useEffect(() => { setHasCountedHistory(false); }, [currentIndex]);
  useEffect(() => {
    if (progress > 60 && !hasCountedHistory && currentIndex !== null && activeQueue[currentIndex]) {
      saveToHistory(activeQueue[currentIndex]); setHasCountedHistory(true);
    }

    // Gapless playback prefetch
    if (duration > 0 && duration - progress <= 15 && currentIndex !== null && activeQueue.length > currentIndex + 1) {
      prefetchQueue(activeQueue, currentIndex);
    }

    // 3. Setare Crossfade (Fade-out lin)
    if (isCrossfadeEnabled && audioRef.current && duration > 0) {
      if (duration - progress <= 4) {
        const fadeFraction = Math.max(0, (duration - progress) / 4);
        audioRef.current.volume = Math.max(0, fadeFraction * volume);
      } else {
        audioRef.current.volume = volume;
      }
    } else if (audioRef.current && !isCrossfadeEnabled) {
      audioRef.current.volume = volume;
    }
  }, [progress, duration, isCrossfadeEnabled, volume]);

  // 1. Versuri Auto-Scroll (Karaoke Mode)
  useEffect(() => {
    if (view === 'lyrics') {
      const activeLine = document.querySelector('.lyric-line.active');
      if (activeLine) {
        activeLine.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }
  }, [progress, view]);

  useEffect(() => {
    const fetchArtistInfo = async () => {
      const currentArtist = activeQueue[currentIndex]?.artist;
      if (currentArtist) {
        try {
          const res = await fetch(`${API_BASE}/api/artist_info`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ artist: currentArtist })
          });
          const data = await res.json();
          if (data.status === 'success') {
            setArtistInfo(data);
          } else {
            setArtistInfo(null);
          }
        } catch (e) {
          console.error("Eroare fetch artist info:", e);
          setArtistInfo(null);
        }
      } else {
        setArtistInfo(null);
      }
    };
    fetchArtistInfo();
  }, [currentIndex, activeQueue]);

  useEffect(() => {
    const timeoutId = setTimeout(() => {
      if (query.trim() !== '') {
        handleSearch();
      } else {
        setResults([]);
      }
    }, 500);

    return () => clearTimeout(timeoutId);
  }, [query]);

  // 1. Implementarea Cozii Infinite (Background Fetch)
  useEffect(() => {
    if (currentIndex !== null && activeQueue.length > 0 && currentIndex >= activeQueue.length - 3) {
      const lastSong = activeQueue[activeQueue.length - 1];
      generateSmartQueue(lastSong).then(newSongs => {
        if (newSongs && newSongs.length > 0) {
          setActiveQueue(prevQueue => {
            const uniqueNewSongs = newSongs.filter(ns =>
              !prevQueue.some(ps => ps.title === ns.title || ps.id === ns.id)
            );
            if (uniqueNewSongs.length > 0) {
              return [...prevQueue, ...uniqueNewSongs];
            }
            return prevQueue;
          });
        }
      });
    }
  }, [currentIndex]);

  // 3. Forțarea redării la schimbarea sursei
  useEffect(() => {
    if (currentSongUrl && audioRef.current) {
      audioRef.current.play().catch(e => console.log('Autoplay blocked:', e));
    }
  }, [currentSongUrl]);

  const generateSmartQueue = async (currentSong) => {
    // Extragem toate titlurile din coada curentă pentru a nu le repeta
    const playedTitles = activeQueue.map(s => s.title);
    
    try {
      const res = await fetch(`${API_BASE}/api/smart_queue`, { 
        method: 'POST', 
        headers: { 'Content-Type': 'application/json' }, 
        body: JSON.stringify({ 
          current_song: currentSong, 
          disliked: dislikedSongs,
          played_history: playedTitles
        }) 
      });
      const data = await res.json();
      if (data.status === 'success' && data.results) {
        return data.results.map(s => ({ ...s, isSmart: true }));
      }
    } catch (e) { console.error(e); }
    return [];
  };

  const playMix = async (mix) => {
    setView('playlist'); setPlaylistData(null);
    try {
      const baseArtist = mix.artist.replace(' și alții', '').trim();
      const res = await fetch(`${API_BASE}/api/daily_mix`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ artist: baseArtist }) });
      const data = await res.json();
      if (data.status === 'success') {
        setPlaylistData({ playlist_name: mix.title, date: `Mix creat automat pe baza lui ${baseArtist}`, total_songs: data.results.length, songs: data.results });
      }
    } catch (error) { console.error(error); setView('home'); }
  };

  const playSong = async (queue, index) => {
    setProgress(0);
    const currentSession = ++playSessionRef.current;
    const song = queue[index];
    let newQueue = queue;
    let newIndex = index;

    // Izolăm salvarea în istoricul de căutări doar pentru căutări noi
    if (queue === results) {
      let recents = JSON.parse(localStorage.getItem('recentSearches') || '[]');
      recents = recents.filter(s => s.title !== song.title);
      recents.unshift(song); recents = recents.slice(0, 10);
      localStorage.setItem('recentSearches', JSON.stringify(recents)); setRecentSearches(recents);
    }

    // Pentru ambele scenarii (căutare nouă SAU căutări recente/array cu o melodie) izolăm piesa și pre-generăm coada
    if (queue === results || queue.length === 1) {
      newQueue = [song];
      newIndex = 0;

      generateSmartQueue(song).then(newSongs => {
        if (playSessionRef.current === currentSession && newSongs && newSongs.length > 0) {
          setActiveQueue(prevQueue => [...prevQueue, ...newSongs]);
        }
      });
    }

    setActiveQueue(newQueue);
    setCurrentIndex(newIndex);
    setLoadingUrl(song.title);

    // 2. Repararea tranziției instantanee (Auto-play Bypass)
    if (song.stream_url && false) {
      setCurrentSongUrl(song.stream_url);
      setIsPlaying(true);
      setLoadingUrl(null);
      prefetchQueue(newQueue, newIndex);
      return;
    }

    try {
      const checkRes = await fetch(`${API_BASE}/api/check_local`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: song.title }) });
      if (playSessionRef.current !== currentSession) return;
      const checkData = await checkRes.json();

      if (checkData.status === 'found') {
        setCurrentSongUrl(`${API_BASE}/api/play/${encodeURIComponent(checkData.title)}`);
        setIsPlaying(true); setLoadingUrl(null); prefetchQueue(newQueue, newIndex);

        if (queue === results || queue.length === 1) {
          generateSmartQueue(song).then(newSongs => {
            if (playSessionRef.current === currentSession && newSongs && newSongs.length > 0) {
              setActiveQueue(prevQueue => [...prevQueue, ...newSongs]);
            }
          });
        }
        return;
      }

      // Căutare forțată mereu după nume și artist pentru a evita link-uri expirate
      let targetUrl = null;
      const searchRes = await fetch(`${API_BASE}/api/search`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ query: `${song.title} ${song.artist} audio` }) });
      
      if (playSessionRef.current !== currentSession) return;
      
      const searchData = await searchRes.json();
      if (searchData.status === 'success' && searchData.results.length > 0) { 
          targetUrl = searchData.results[0].url; 
          if (!newQueue[newIndex].thumbnail) {
              newQueue[newIndex] = { ...newQueue[newIndex], thumbnail: searchData.results[0].thumbnail }; 
          }
      }

      if (!targetUrl) {
          playNext();
          return;
      }

      const response = await fetch(`${API_BASE}/api/stream`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url: targetUrl }) });
      if (playSessionRef.current !== currentSession) return;
      const data = await response.json();
      if (data.status === 'success') {
        newQueue[newIndex] = {
          ...newQueue[newIndex],
          stream_url: data.stream_url,
          view_count: data.view_count,
          upload_date: data.upload_date
        };
        setActiveQueue([...newQueue]);
        setCurrentSongUrl(data.stream_url); setIsPlaying(true);

        if (queue === results || queue.length === 1) {
          generateSmartQueue(song).then(newSongs => {
            if (playSessionRef.current === currentSession && newSongs && newSongs.length > 0) {
              setActiveQueue(prevQueue => [...prevQueue, ...newSongs]);
            }
          });
        }
      }
    } catch (error) { console.error("Eroare:", error); } finally { if (playSessionRef.current === currentSession) setLoadingUrl(null); }
  };

  const playNext = async () => {
    setProgress(0);
    if (currentIndex === null || activeQueue.length === 0) return;
    if (isShuffle) {
      let nextIdx = Math.floor(Math.random() * activeQueue.length); playSong(activeQueue, nextIdx);
    } else if (currentIndex < activeQueue.length - 1) {
      playSong(activeQueue, currentIndex + 1);
    } else {
      setLoadingUrl("smart-queue");
      const newSongs = await generateSmartQueue(activeQueue[currentIndex]);
      if (newSongs.length > 0) {
        const newQueue = [...activeQueue, ...newSongs]; setActiveQueue(newQueue); playSong(newQueue, currentIndex + 1);
      } else {
        setLoadingUrl(null);
        alert("Nu s-au putut încărca melodii noi pentru Smart Queue. Redarea s-a oprit.");
      }
      setLoadingUrl(null);
    }
  };

  const playPrevious = () => { if (currentIndex !== null && currentIndex > 0) playSong(activeQueue, currentIndex - 1); };
  const togglePlay = () => {
    if (isPlaying) {
      audioRef.current.pause();
    } else {
      const playPromise = audioRef.current.play();
      if (playPromise !== undefined) {
        playPromise.catch(error => {
          console.log("Play interrupted or auto-play prevented:", error);
        });
      }
    }
  };

  useEffect(() => {
    if ('mediaSession' in navigator && currentIndex !== null && activeQueue[currentIndex]) {
      const song = activeQueue[currentIndex];
      navigator.mediaSession.metadata = new MediaMetadata({
        title: song.title || 'Unknown Title',
        artist: song.artist || 'Unknown Artist',
        artwork: song.thumbnail ? [
          { src: song.thumbnail, sizes: '512x512', type: 'image/jpeg' }
        ] : []
      });

      navigator.mediaSession.setActionHandler('play', togglePlay);
      navigator.mediaSession.setActionHandler('pause', togglePlay);
      navigator.mediaSession.setActionHandler('previoustrack', playPrevious);
      navigator.mediaSession.setActionHandler('nexttrack', playNext);
    }
  }, [currentIndex, activeQueue, isPlaying]);

  const formatTime = (time) => {
    if (isNaN(time)) return "0:00";
    const minutes = Math.floor(time / 60); const seconds = Math.floor(time % 60);
    return `${minutes}:${seconds < 10 ? '0' : ''}${seconds}`;
  };

  const checkInAnyPlaylist = (title) => { return Object.values(customPlaylists).some(playlist => playlist.some(s => s.title === title)); };

  const getSortedTracks = (tracks) => {
    let sorted = [...tracks];
    if (sortOption === 'title') sorted.sort((a, b) => a.title.localeCompare(b.title));
    else if (sortOption === 'artist') sorted.sort((a, b) => a.artist.localeCompare(b.artist));
    else if (sortOption === 'album') sorted.sort((a, b) => (a.album || a.title).localeCompare(b.album || b.title));
    else if (sortOption === 'recent') sorted.reverse();
    else if (sortOption === 'duration') sorted.sort((a, b) => (a.duration || 0) - (b.duration || 0));
    return sorted;
  };

  const getSortLabel = () => {
    switch (sortOption) {
      case 'custom': return 'Custom order';
      case 'title': return 'Title';
      case 'artist': return 'Artist';
      case 'album': return 'Album';
      case 'recent': return 'Recently added';
      case 'duration': return 'Duration';
      default: return 'Recently added';
    }
  };

  const renderSongRow = (song, index, currentList) => {
    const isActiveTrack = currentIndex !== null && activeQueue[currentIndex]?.title === song.title;
    const isInAnyPlaylist = checkInAnyPlaylist(song.title);
    const menuKey = `${view}-${index}-${song.title}`;
    const isCompact = viewMode === 'compact';

    return (
      <div key={index} className={`song-item tracklist-grid ${isActiveTrack ? 'active' : ''}`} style={{ borderLeft: isActiveTrack ? `4px solid ${themeColor}` : '4px solid transparent' }} onContextMenu={(e) => { e.preventDefault(); setContextMenu({ show: true, x: e.pageX, y: e.pageY, song: song }); }}>

        <div style={{ textAlign: 'center', color: isActiveTrack ? themeColor : '#b3b3b3', fontSize: '14px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <span className="index-number">{index + 1}</span>
          <button className="play-btn-hover" onClick={() => playSong(currentList, index)} disabled={loadingUrl === song.title} style={{ display: 'none', background: 'transparent', color: 'white', border: 'none', cursor: 'pointer', padding: 0, alignItems: 'center', justifyContent: 'center' }}>
            {loadingUrl === song.title ? '⏳' : (
              <svg height="24" width="24" viewBox="0 0 24 24" fill="currentColor">
                <polygon points="5 3 19 12 5 21 5 3"></polygon>
              </svg>
            )}
          </button>
        </div>

        <div className="song-info" style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', gap: '15px', overflow: 'hidden' }}>
          {song.thumbnail && !isCompact && <img src={song.thumbnail} alt={song.title} style={{ width: '40px', height: '40px', objectFit: 'cover', borderRadius: '4px', flexShrink: 0 }} />}
          <div style={{ display: 'flex', flexDirection: 'column', overflow: 'hidden', justifyContent: 'center' }}>
            <span className="song-title" style={{ color: isActiveTrack ? themeColor : 'white', fontSize: isCompact ? '14px' : '16px', fontWeight: '600', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {song.title}
            </span>
            <span className="song-artist" style={{ color: '#b3b3b3', fontSize: isCompact ? '12px' : '14px', marginTop: '2px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {song.artist}
            </span>
          </div>
        </div>

        <div style={{ color: '#b3b3b3', fontSize: '14px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
          {song.dateAdded || 'Recent'}
        </div>

        <div style={{ color: '#b3b3b3', fontSize: '14px' }}>
          {song.duration ? formatTime(song.duration) : "-:--"}
        </div>

        <div className="song-actions" style={{ display: 'flex', alignItems: 'center', gap: '15px', justifyContent: 'flex-end' }}>
          <button onClick={(e) => handleToggleFavorite(song, e)} style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0, display: 'flex', alignItems: 'center', color: favoriteTitles.includes(song.title) ? themeColor : '#b3b3b3' }} title="Favorite">
            {favoriteTitles.includes(song.title) ? (
              <svg height={isCompact ? "16" : "20"} width={isCompact ? "16" : "20"} viewBox="0 0 24 24" fill={themeColor}><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" /></svg>
            ) : (
              <svg height={isCompact ? "16" : "20"} width={isCompact ? "16" : "20"} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"></path></svg>
            )}
          </button>

          <button onClick={(e) => handleOpenModal(song, e)} style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0, color: isInAnyPlaylist ? themeColor : '#b3b3b3', display: 'flex', alignItems: 'center' }} title="Gestionează Playlisturi">
            {isInAnyPlaylist ? (
              <svg height={isCompact ? "18" : "22"} width={isCompact ? "18" : "22"} viewBox="0 0 24 24" fill={themeColor} stroke="none"><circle cx="12" cy="12" r="10"></circle><polyline points="8 12 11 15 16 9" fill="none" stroke="#000000" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"></polyline></svg>
            ) : (
              <svg height={isCompact ? "18" : "22"} width={isCompact ? "18" : "22"} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="8" x2="12" y2="16"></line><line x1="8" y1="12" x2="16" y2="12"></line></svg>
            )}
          </button>

          {/* Meniul contextual 3 dots a fost înlocuit de click dreapta */}
        </div>
      </div>
    );
  };

  const isCurrentInAnyPlaylist = activeQueue[currentIndex] ? checkInAnyPlaylist(activeQueue[currentIndex].title) : false;

  if (!user) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center', height: '100vh', backgroundColor: '#121212', color: 'white' }}>
        <div style={{ backgroundColor: '#181818', padding: '40px', borderRadius: '10px', width: '350px', textAlign: 'center', border: `1px solid ${themeColor}` }}>
          <h1 style={{ marginBottom: '30px', color: themeColor }}>Music Hub</h1>
          <h2 style={{ marginBottom: '20px' }}>{isLoginView ? 'Intră în cont' : 'Creare Cont'}</h2>
          <input type="email" placeholder="Email" value={email} onChange={e => setEmail(e.target.value)} style={{ width: '100%', padding: '12px', marginBottom: '15px', borderRadius: '5px', border: 'none', backgroundColor: '#333', color: 'white', boxSizing: 'border-box' }} />
          <input type="password" placeholder="Parola" value={password} onChange={e => setPassword(e.target.value)} style={{ width: '100%', padding: '12px', marginBottom: '20px', borderRadius: '5px', border: 'none', backgroundColor: '#333', color: 'white', boxSizing: 'border-box' }} />
          <button onClick={() => handleAuth(isLoginView ? 'login' : 'signup')} style={{ width: '100%', padding: '12px', backgroundColor: themeColor, color: 'white', border: 'none', borderRadius: '25px', fontWeight: 'bold', cursor: 'pointer', fontSize: '16px' }}>{isLoginView ? 'Logare' : 'Înregistrare'}</button>
          <p style={{ marginTop: '20px', fontSize: '14px', color: '#b3b3b3', cursor: 'pointer' }} onClick={() => setIsLoginView(!isLoginView)}>{isLoginView ? 'Nu ai cont? Creează unul.' : 'Ai deja cont? Loghează-te.'}</p>
        </div>
      </div>
    );
  }

  const TracklistHeader = () => (
    <div className="tracklist-header tracklist-grid">
      <div style={{ textAlign: 'center' }}>#</div>
      <div>Title</div>
      <div>Date added</div>
      <div style={{ display: 'flex', alignItems: 'center' }}><svg height="16" width="16" viewBox="0 0 16 16" fill="currentColor"><path d="M8 1.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM0 8a8 8 0 1 1 16 0A8 8 0 0 1 0 8z"></path><path d="M8 3.25a.75.75 0 0 1 .75.75v3.25H11a.75.75 0 0 1 0 1.5H7.25V4A.75.75 0 0 1 8 3.25z"></path></svg></div>
      <div></div>
    </div>
  );

  return (
    <div className={`app-container ${isRightPanelOpen ? 'show-queue' : ''}`} onClick={() => { if (activeMenu) setActiveMenu(null); if (showSortMenu) setShowSortMenu(false); if (contextMenu.show) setContextMenu({ show: false, x: 0, y: 0, song: null }); }}>
      <div className="sidebar">
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '30px', paddingBottom: '20px', borderBottom: '1px solid #282828' }}>
          <div style={{ width: '36px', height: '36px', borderRadius: '50%', backgroundColor: themeColor, color: 'white', display: 'flex', justifyContent: 'center', alignItems: 'center', fontWeight: 'bold', fontSize: '18px', overflow: 'hidden' }}>
            {profileAvatar ? <img src={profileAvatar} alt="Avatar" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : (profileName ? profileName.charAt(0).toUpperCase() : (email ? email.charAt(0).toUpperCase() : 'U'))}
          </div>
          <div style={{ overflow: 'hidden' }}>
            <div style={{ color: 'white', fontWeight: 'bold', fontSize: '14px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {profileName || (email ? email.split('@')[0] : 'Utilizator')}
            </div>
          </div>
        </div>
        <h2 style={{ fontSize: '14px', color: '#b3b3b3', letterSpacing: '1px', textTransform: 'uppercase', marginBottom: '15px' }}>Meniu</h2>
        <ul>
          <li onClick={() => setView('home')} style={{ cursor: 'pointer', color: view === 'home' ? 'white' : '#b3b3b3', marginBottom: '15px', display: 'flex', alignItems: 'center', gap: '12px', fontWeight: 'bold' }}>
            <svg height="24" width="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"></path><polyline points="9 22 9 12 15 12 15 22"></polyline></svg> Acasă
          </li>
          <li onClick={() => setView('search')} style={{ cursor: 'pointer', color: view === 'search' ? 'white' : '#b3b3b3', marginBottom: '15px', display: 'flex', alignItems: 'center', gap: '12px', fontWeight: 'bold' }}>
            <svg height="24" width="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line></svg> Caută
          </li>
          <li onClick={loadDownloads} style={{ cursor: 'pointer', color: view === 'downloads' ? 'white' : '#b3b3b3', marginBottom: '15px', display: 'flex', alignItems: 'center', gap: '12px', fontWeight: 'bold' }}>
            <svg height="24" width="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" y1="15" x2="12" y2="3"></line></svg> Descărcări
          </li>
          <li onClick={() => setView('favorites')} style={{ cursor: 'pointer', color: view === 'favorites' ? 'white' : '#b3b3b3', marginBottom: '15px', display: 'flex', alignItems: 'center', gap: '12px', fontWeight: 'bold' }}>
            <svg height="24" width="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"></path></svg> Favoritele Tale
          </li>
          <li onClick={() => setView('my_playlists')} style={{ cursor: 'pointer', color: (view === 'my_playlists' || view === 'single_custom_playlist') ? 'white' : '#b3b3b3', marginBottom: '15px', display: 'flex', alignItems: 'center', gap: '12px', fontWeight: 'bold' }}>
            <svg height="24" width="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 18V5l12-2v13"></path><circle cx="6" cy="18" r="3"></circle><circle cx="18" cy="16" r="3"></circle></svg> Playlisturile Mele
          </li>
          <li onClick={() => setView('profile')} style={{ cursor: 'pointer', color: view === 'profile' ? 'white' : '#b3b3b3', marginBottom: '15px', display: 'flex', alignItems: 'center', gap: '12px', fontWeight: 'bold' }}>
            <svg height="24" width="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path><circle cx="12" cy="7" r="4"></circle></svg> Profilul Meu
          </li>
          <li onClick={openSettings} style={{ cursor: 'pointer', color: '#b3b3b3', marginTop: '30px', display: 'flex', alignItems: 'center', gap: '12px', fontWeight: 'bold' }}>
            <svg height="24" width="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="3"></circle><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"></path></svg> Setări
          </li>
        </ul>
      </div>

      <div className="main-content" onScroll={(e) => {
        if (view === 'single_custom_playlist') setScrollOpacity(Math.min(1, e.target.scrollTop / 150));
      }} style={{ background: view === 'single_custom_playlist' ? `linear-gradient(to bottom, ${themeColor} 0%, #121212 300px)` : `linear-gradient(to bottom, ${themeColor}, #121212)` }}>
        {view === 'home' && (
          <div className="home-view">
            <h1 style={{ fontSize: '32px', marginBottom: '30px', fontWeight: 'bold' }}>
              {(() => {
                const hour = new Date().getHours();
                const greeting = hour < 12 ? 'Bună dimineața' : hour < 18 ? 'Bună ziua' : 'Bună seara';
                return `${greeting}${profileName ? `, ${profileName}` : ''}`;
              })()}
            </h1>
            <div className="home-category">
              <h2 style={{ fontSize: '24px', color: 'white', marginBottom: '20px' }}>Topuri Globale</h2>
              {homeData.length === 0 ? (
                <div className="cards-grid">
                  {[...Array(6)].map((_, i) => (
                    <div key={i} className="skeleton-card">
                      <div className="skeleton-img"></div>
                      <div className="skeleton-text"></div>
                      <div className="skeleton-text short"></div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="cards-grid">
                  {homeData.map((category, index) => (
                    <div key={index} className="song-card" onClick={() => loadPlaylist(category.id)}>
                      <img src={category.thumbnail} alt={category.title} />
                      <div className="card-title">{category.title}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {dailyMixes.length > 0 && (
              <div className="home-category">
                <h2 style={{ fontSize: '24px', color: 'white', marginBottom: '20px' }}>Made For You</h2>
                <div className="cards-grid">
                  {dailyMixes.map((mix, index) => (
                    <div key={index} className="song-card" onClick={() => playMix(mix)}>
                      <img src={mix.thumbnail} alt={mix.title} />
                      <div className="card-title" style={{ color: themeColor }}>{mix.title}</div>
                      <div className="card-artist">{mix.artist}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {recentSearches.length > 0 && (
              <div className="home-category">
                <h2 style={{ fontSize: '24px', color: 'white', marginBottom: '20px' }}>Jump back in</h2>
                <div className="cards-grid">
                  {recentSearches.map((song, idx) => (
                    <div key={idx} className="song-card" onClick={() => playSong([song], 0)}>
                      <img src={song.thumbnail || 'https://via.placeholder.com/150'} alt="cover" style={{ objectFit: 'cover' }} />
                      <div className="card-title">{song.title}</div>
                      <div className="card-artist">{song.artist}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {moreLikeThis.length > 0 && (
              <div className="home-category">
                <h2 style={{ fontSize: '24px', color: 'white', marginBottom: '20px' }}>More of what you like</h2>
                <div className="cards-grid">
                  {moreLikeThis.map((mix, index) => (
                    <div key={index} className="song-card" onClick={() => playMix({ artist: mix.artist, title: mix.title })}>
                      <img src={mix.thumbnail} alt={mix.title} />
                      <div className="card-title">{mix.title}</div>
                      <div className="card-artist">{mix.artist}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {view === 'lyrics' && (
          <div className="lyrics-view">
            {isLyricsLoading ? (
              <p style={{ color: themeColor, fontSize: '20px' }}>Se caută versurile...</p>
            ) : (
              lyrics.map((line, index) => {
                const isActive = progress >= line.time && (!lyrics[index + 1] || progress < lyrics[index + 1].time);
                return <div key={index} className={`lyric-line ${isActive ? 'active' : ''}`}>{line.text}</div>
              })
            )}
          </div>
        )}

        {view === 'playlist' && (
          <div className="playlist-view">
            {!playlistData ? (
              <p style={{ color: '#b3b3b3' }}>Se preiau datele...</p>
            ) : (
              <>
                <h1>{playlistData.playlist_name}</h1>
                <p style={{ color: '#b3b3b3', marginBottom: '20px' }}>{playlistData.date} • {playlistData.total_songs} melodii</p>
                <TracklistHeader />
                <div className="results-list">
                  {playlistData.songs.map((song, index) => renderSongRow(song, index, playlistData.songs))}
                </div>
              </>
            )}
          </div>
        )}

        {/* MODIFICĂRI CĂUTARE - STIL SPOTIFY UI */}
        {view === 'search' && (
          <>
            <h1>Caută Muzică</h1>
            <div className="search-section">
              <input
                type="text"
                placeholder="Ce vrei să asculți?"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  if (e.target.value === '') setResults([]);
                }}
                onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
              />
              <button onClick={handleSearch} style={{ backgroundColor: themeColor, color: 'white' }}>Caută</button>
            </div>

            {results.length > 0 ? (
              <div className="results-list">
                {results.map((song, index) => renderSongRow(song, index, results))}
              </div>
            ) : (
              <div style={{ marginTop: '20px' }}>
                {recentSearches.length > 0 && (
                  <div style={{ marginBottom: '40px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
                      <h2 className="search-recommendations-title" style={{ margin: 0 }}>Căutări recente</h2>
                      <button className="clear-history-btn" onClick={() => { localStorage.removeItem('recentSearches'); setRecentSearches([]); }}>Șterge istoricul</button>
                    </div>
                    <div className="cards-grid">
                      {recentSearches.map((song, idx) => (
                        <div key={idx} className="song-card" onClick={() => playSong([song], 0)}>
                          <img src={song.thumbnail || 'https://via.placeholder.com/150'} alt="cover" style={{ borderRadius: '50%', width: '120px', height: '120px', margin: '0 auto 16px', display: 'block', objectFit: 'cover' }} />
                          <div className="card-title" style={{ textAlign: 'center' }}>{song.title}</div>
                          <div className="card-artist" style={{ textAlign: 'center' }}>{song.artist}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <h2 className="search-recommendations-title" style={{ marginBottom: '20px' }}>Răsfoiește genurile</h2>
                <div className="cards-grid">
                  {homeData.map((category, index) => (
                    <div key={index} className="song-card" onClick={() => loadPlaylist(category.id)}>
                      <img src={category.thumbnail} alt={category.title} />
                      <div className="card-title">{category.title}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        )}

        {view === 'downloads' && (
          <>
            <h1>Descărcări Locale</h1>
            <p style={{ color: '#b3b3b3', marginBottom: '20px' }}>Melodiile salvate fizic pe calculatorul tău.</p>
            <TracklistHeader />
            <div className="results-list">
              {downloads.map((song, index) => renderSongRow(song, index, downloads))}
            </div>
          </>
        )}

        {view === 'favorites' && (
          <>
            <h1>Favoritele Tale</h1>
            <p style={{ color: '#b3b3b3', marginBottom: '20px' }}>Melodiile apreciate (salvate în cloud).</p>
            <TracklistHeader />
            <div className="results-list">
              {favorites.map((song, index) => renderSongRow(song, index, favorites))}
            </div>
          </>
        )}

        {view === 'my_playlists' && (
          <>
            <h1>Playlisturile Mele</h1>
            <p style={{ color: '#b3b3b3', marginBottom: '20px' }}>Aici sunt mixurile pe care le-ai creat.</p>
            {Object.keys(customPlaylists).length === 0 ? (
              <p style={{ color: '#b3b3b3' }}>Nu ai creat niciun playlist încă. Apasă pe ⊕ din dreptul unei melodii.</p>
            ) : (
              <div className="cards-grid">
                {Object.keys(customPlaylists).map((plName, idx) => {
                  const coverImage = playlistCovers[plName] || (customPlaylists[plName] && customPlaylists[plName].length > 0 && customPlaylists[plName][0].thumbnail) || null;
                  return (
                    <div key={idx} className="song-card playlist-card" onClick={() => openCustomPlaylist(plName)}>
                      <div
                        className="playlist-image-container"
                        style={{ backgroundColor: '#333', width: '100%', aspectRatio: '1', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '40px', borderRadius: '5px', position: 'relative', backgroundImage: coverImage ? `url(${coverImage})` : 'none', backgroundSize: 'cover', backgroundPosition: 'center' }}
                      >
                        {!coverImage && "🎵"}
                        <div
                          className="play-button-overlay"
                          onClick={(e) => { e.stopPropagation(); playSong(customPlaylists[plName], 0); }}
                        >
                          <svg height="24" width="24" viewBox="0 0 24 24" fill="black"><polygon points="21.57 12 5.98 3 5.98 21 21.57 12"></polygon></svg>
                        </div>
                      </div>
                      <div className="card-title" style={{ marginTop: '10px' }}>{plName}</div>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}

        {view === 'single_custom_playlist' && currentCustomPlaylist && (
          <>
            <div className={`playlist-header-container ${scrollOpacity > 0.8 ? 'playlist-header-sticky' : ''}`} style={{ backgroundColor: `rgba(18, 18, 18, ${scrollOpacity})` }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '20px' }}>
                {playlistCovers[currentCustomPlaylist] && (
                  <img src={playlistCovers[currentCustomPlaylist]} alt="cover" style={{ width: '100px', height: '100px', objectFit: 'cover', borderRadius: '10px' }} />
                )}
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '15px' }}>
                    <h1 style={{ margin: 0 }}>{currentCustomPlaylist}</h1>
                    <button onClick={(e) => {
                      e.stopPropagation();
                      const url = prompt("Introdu link-ul pentru coperta playlistului:");
                      if (url !== null) {
                        const newCovers = { ...playlistCovers, [currentCustomPlaylist]: url };
                        setPlaylistCovers(newCovers);
                        localStorage.setItem('playlistCovers', JSON.stringify(newCovers));
                      }
                    }} style={{ background: 'transparent', color: themeColor, border: `1px solid ${themeColor}`, borderRadius: '15px', padding: '5px 10px', cursor: 'pointer', fontSize: '12px', fontWeight: 'bold' }}>
                      Schimbă Coperta
                    </button>
                  </div>
                  <p style={{ color: '#b3b3b3', margin: '5px 0 0 0' }}>{(customPlaylists[currentCustomPlaylist] || []).length} melodii salvate</p>
                </div>
              </div>

              <div style={{ position: 'relative' }}>
                <button onClick={(e) => { e.stopPropagation(); setShowSortMenu(!showSortMenu); }} style={{ background: 'transparent', color: '#b3b3b3', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '8px', fontSize: '14px', fontWeight: '600' }}>
                  {getSortLabel()}
                  <svg height="16" width="16" viewBox="0 0 16 16" fill="currentColor"><path d="M15 15H1v-1.5h14V15zm0-4.5H1V9h14v1.5zm-14-7A2.5 2.5 0 0 1 3.5 1h9a2.5 2.5 0 0 1 0 5h-9A2.5 2.5 0 0 1 1 3.5zm2.5-1a1 1 0 0 0 0 2h9a1 1 0 1 0 0-2h-9z"></path></svg>
                </button>

                {showSortMenu && (
                  <div style={{ position: 'absolute', right: '0', top: '100%', marginTop: '5px', backgroundColor: '#282828', zIndex: 100, borderRadius: '6px', padding: '8px 0', minWidth: '180px', boxShadow: '0 8px 16px rgba(0,0,0,0.6)', border: '1px solid #383838' }}>
                    <div style={{ padding: '6px 15px', fontSize: '11px', fontWeight: 'bold', color: '#888', textTransform: 'uppercase' }}>Sort by</div>

                    <div onClick={() => { setSortOption('custom'); setShowSortMenu(false); }} style={{ padding: '8px 15px', cursor: 'pointer', color: sortOption === 'custom' ? themeColor : 'white', fontSize: '13px', display: 'flex', justifyContent: 'space-between' }} onMouseEnter={e => e.target.style.backgroundColor = '#383838'} onMouseLeave={e => e.target.style.backgroundColor = 'transparent'}>
                      Custom order {sortOption === 'custom' && '✓'}
                    </div>
                    <div onClick={() => { setSortOption('title'); setShowSortMenu(false); }} style={{ padding: '8px 15px', cursor: 'pointer', color: sortOption === 'title' ? themeColor : 'white', fontSize: '13px', display: 'flex', justifyContent: 'space-between' }} onMouseEnter={e => e.target.style.backgroundColor = '#383838'} onMouseLeave={e => e.target.style.backgroundColor = 'transparent'}>
                      Title {sortOption === 'title' && '✓'}
                    </div>
                    <div onClick={() => { setSortOption('artist'); setShowSortMenu(false); }} style={{ padding: '8px 15px', cursor: 'pointer', color: sortOption === 'artist' ? themeColor : 'white', fontSize: '13px', display: 'flex', justifyContent: 'space-between' }} onMouseEnter={e => e.target.style.backgroundColor = '#383838'} onMouseLeave={e => e.target.style.backgroundColor = 'transparent'}>
                      Artist {sortOption === 'artist' && '✓'}
                    </div>
                    <div onClick={() => { setSortOption('album'); setShowSortMenu(false); }} style={{ padding: '8px 15px', cursor: 'pointer', color: sortOption === 'album' ? themeColor : 'white', fontSize: '13px', display: 'flex', justifyContent: 'space-between' }} onMouseEnter={e => e.target.style.backgroundColor = '#383838'} onMouseLeave={e => e.target.style.backgroundColor = 'transparent'}>
                      Album {sortOption === 'album' && '✓'}
                    </div>
                    <div onClick={() => { setSortOption('recent'); setShowSortMenu(false); }} style={{ padding: '8px 15px', cursor: 'pointer', color: sortOption === 'recent' ? themeColor : 'white', fontSize: '13px', display: 'flex', justifyContent: 'space-between' }} onMouseEnter={e => e.target.style.backgroundColor = '#383838'} onMouseLeave={e => e.target.style.backgroundColor = 'transparent'}>
                      Recently added {sortOption === 'recent' && '✓'}
                    </div>
                    <div onClick={() => { setSortOption('duration'); setShowSortMenu(false); }} style={{ padding: '8px 15px', cursor: 'pointer', color: sortOption === 'duration' ? themeColor : 'white', fontSize: '13px', display: 'flex', justifyContent: 'space-between' }} onMouseEnter={e => e.target.style.backgroundColor = '#383838'} onMouseLeave={e => e.target.style.backgroundColor = 'transparent'}>
                      Duration {sortOption === 'duration' && '✓'}
                    </div>

                    <div style={{ height: '1px', backgroundColor: '#383838', margin: '6px 0' }} />

                    <div style={{ padding: '6px 15px', fontSize: '11px', fontWeight: 'bold', color: '#888', textTransform: 'uppercase' }}>View as</div>

                    <div onClick={() => { setViewMode('compact'); setShowSortMenu(false); }} style={{ padding: '8px 15px', cursor: 'pointer', color: viewMode === 'compact' ? themeColor : 'white', fontSize: '13px', display: 'flex', justifyContent: 'space-between' }} onMouseEnter={e => e.target.style.backgroundColor = '#383838'} onMouseLeave={e => e.target.style.backgroundColor = 'transparent'}>
                      Compact {viewMode === 'compact' && '✓'}
                    </div>
                    <div onClick={() => { setViewMode('list'); setShowSortMenu(false); }} style={{ padding: '8px 15px', cursor: 'pointer', color: viewMode === 'list' ? themeColor : 'white', fontSize: '13px', display: 'flex', justifyContent: 'space-between' }} onMouseEnter={e => e.target.style.backgroundColor = '#383838'} onMouseLeave={e => e.target.style.backgroundColor = 'transparent'}>
                      List {viewMode === 'list' && '✓'}
                    </div>
                  </div>
                )}
              </div>
            </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginBottom: '25px', position: 'relative' }}>
              <div style={{ display: 'flex', gap: '10px' }}>
                <input
                  type="text"
                  placeholder="Caută melodii de adăugat în acest playlist..."
                  value={playlistSearchQuery}
                  onChange={(e) => { setPlaylistSearchQuery(e.target.value); if (e.target.value === '') setPlaylistSearchResults([]); }}
                  onKeyDown={(e) => e.key === 'Enter' && handlePlaylistSearch()}
                  style={{ width: '450px', padding: '10px 15px', borderRadius: '20px', border: 'none', outline: 'none', backgroundColor: '#333', color: 'white' }}
                />
                <button onClick={handlePlaylistSearch} style={{ backgroundColor: 'transparent', color: 'white', border: `1px solid ${themeColor}`, borderRadius: '20px', padding: '10px 20px', fontWeight: 'bold', cursor: 'pointer' }}>
                  Caută
                </button>
                {playlistSearchResults.length > 0 && (
                  <button onClick={() => { setPlaylistSearchResults([]); setPlaylistSearchQuery(''); }} style={{ backgroundColor: 'transparent', color: '#b3b3b3', border: 'none', cursor: 'pointer' }}>
                    Închide
                  </button>
                )}
              </div>

              {playlistSearchResults.length > 0 && (
                <div style={{ backgroundColor: '#181818', borderRadius: '10px', padding: '15px', width: '600px', maxHeight: '400px', overflowY: 'auto', border: '1px solid #333' }}>
                  <h3 style={{ fontSize: '14px', marginBottom: '15px', color: '#b3b3b3' }}>Rezultate căutare:</h3>
                  {playlistSearchResults.map((song, idx) => (
                    <div key={idx} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid #282828' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <img src={song.thumbnail} alt="cover" style={{ width: '40px', height: '40px', borderRadius: '4px', objectFit: 'cover' }} />
                        <div style={{ display: 'flex', flexDirection: 'column' }}>
                          <span style={{ fontSize: '14px', color: 'white', fontWeight: '600' }}>{song.title}</span>
                          <span style={{ fontSize: '12px', color: '#b3b3b3' }}>{song.artist}</span>
                        </div>
                      </div>
                      <button onClick={() => { handleAddFromLocalSearch(song); }} style={{ background: 'transparent', border: `1px solid ${themeColor}`, color: themeColor, borderRadius: '50%', width: '32px', height: '32px', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
                        <svg height="16" width="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <TracklistHeader />
            <div className="results-list">
              {getSortedTracks(customPlaylists[currentCustomPlaylist] || []).map((song, index) => renderSongRow(song, index, getSortedTracks(customPlaylists[currentCustomPlaylist] || [])))}
            </div>
          </>
        )}

        {view === 'profile' && (
          <div className="profile-dashboard">
            <h1 style={{ fontSize: '36px', marginBottom: '10px' }}>Profilul Tău</h1>
            <div style={{ display: 'flex', alignItems: 'center', gap: '20px', marginBottom: '30px' }}>
              <div style={{ width: '100px', height: '100px', borderRadius: '50%', backgroundColor: themeColor, display: 'flex', justifyContent: 'center', alignItems: 'center', fontSize: '40px', overflow: 'hidden' }}>
                {profileAvatar ? <img src={profileAvatar} alt="Avatar" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : (profileName ? profileName.charAt(0).toUpperCase() : 'U')}
              </div>
              <h2 style={{ fontSize: '28px', margin: 0 }}>{profileName || 'Utilizator'}</h2>
            </div>
            
            <h2 style={{ fontSize: '22px', borderBottom: '1px solid #333', paddingBottom: '10px', marginBottom: '20px' }}>Statistici Ascultări</h2>
            
            {(() => {
              const history = JSON.parse(localStorage.getItem('listeningHistory') || '{}');
              const sortedHistory = Object.values(history).sort((a, b) => b.count - a.count);
              const totalPlays = sortedHistory.reduce((sum, song) => sum + song.count, 0);
              
              const artistCounts = {};
              sortedHistory.forEach(s => {
                artistCounts[s.artist] = (artistCounts[s.artist] || 0) + s.count;
              });
              const topArtists = Object.entries(artistCounts).sort((a, b) => b[1] - a[1]).slice(0, 5);
              const topTrack = sortedHistory.length > 0 ? sortedHistory[0] : null;

              return (
                <div className="stats-grid">
                  <div className="stat-card">
                    <div className="stat-title">Total redări</div>
                    <div className="stat-value">{totalPlays} melodii</div>
                  </div>
                  
                  {topTrack && (
                    <div className="stat-card">
                      <div className="stat-title">Piesa preferată</div>
                      <div style={{ display: 'flex', gap: '15px', alignItems: 'center', marginTop: '10px' }}>
                        <img src={topTrack.thumbnail} alt={topTrack.title} style={{ width: '60px', height: '60px', borderRadius: '4px', objectFit: 'cover' }} />
                        <div>
                          <div style={{ color: 'white', fontWeight: 'bold' }}>{topTrack.title}</div>
                          <div style={{ color: '#b3b3b3', fontSize: '13px' }}>{topTrack.count} redări</div>
                        </div>
                      </div>
                    </div>
                  )}

                  <div className="stat-card" style={{ gridColumn: '1 / -1' }}>
                    <div className="stat-title" style={{ marginBottom: '15px' }}>Top 5 Artiști</div>
                    {topArtists.length > 0 ? topArtists.map(([artist, count], i) => (
                      <div key={i} style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 0', borderBottom: i < topArtists.length - 1 ? '1px solid #282828' : 'none' }}>
                        <span style={{ color: 'white', fontWeight: 'bold' }}>{i + 1}. {artist}</span>
                        <span style={{ color: themeColor }}>{count} redări</span>
                      </div>
                    )) : <div style={{ color: '#b3b3b3' }}>Încă nu ai ascultat muzică.</div>}
                  </div>
                </div>
              );
            })()}
          </div>
        )}
      </div>

      {isRightPanelOpen && (
        <div className="queue-section" style={{ display: 'flex', flexDirection: 'column', background: `linear-gradient(to bottom, ${bgColor || '#121212'}, #121212)` }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', paddingBottom: '10px', borderBottom: '1px solid #282828' }}>
            <div style={{ display: 'flex', gap: '15px' }}>
              <button
                onClick={() => setRightPanelTab('now-playing')}
                style={{ background: 'transparent', border: 'none', color: rightPanelTab === 'now-playing' ? 'white' : '#b3b3b3', fontWeight: 'bold', cursor: 'pointer', fontSize: '14px', borderBottom: rightPanelTab === 'now-playing' ? `2px solid ${themeColor}` : '2px solid transparent', paddingBottom: '4px' }}
              >
                Now Playing
              </button>
              <button
                onClick={() => setRightPanelTab('queue')}
                style={{ background: 'transparent', border: 'none', color: rightPanelTab === 'queue' ? 'white' : '#b3b3b3', fontWeight: 'bold', cursor: 'pointer', fontSize: '14px', borderBottom: rightPanelTab === 'queue' ? `2px solid ${themeColor}` : '2px solid transparent', paddingBottom: '4px' }}
              >
                Queue
              </button>
            </div>
            <button onClick={() => setIsRightPanelOpen(false)} style={{ background: 'transparent', border: 'none', color: '#b3b3b3', cursor: 'pointer', fontSize: '16px' }}>✕</button>
          </div>

          <div style={{ flex: 1, overflowY: 'auto' }}>
            {rightPanelTab === 'now-playing' && currentIndex !== null && activeQueue[currentIndex] && (
              <div style={{ paddingBottom: '20px' }}>
                <div style={{ marginBottom: '20px', borderRadius: '8px', overflow: 'hidden', boxShadow: '0 8px 24px rgba(0,0,0,.5)' }}>
                  <img src={activeQueue[currentIndex].thumbnail || 'https://via.placeholder.com/300'} alt="cover" style={{ width: '100%', height: 'auto', display: 'block', aspectRatio: '1/1', objectFit: 'cover' }} />
                </div>
                <div style={{ marginBottom: '20px' }}>
                  <h2 style={{ color: 'white', fontSize: '24px', fontWeight: 'bold', marginBottom: '5px' }}>{activeQueue[currentIndex].title}</h2>
                  <p style={{ color: '#b3b3b3', fontSize: '16px' }}>{activeQueue[currentIndex].artist}</p>
                </div>

                <div style={{ backgroundColor: '#242424', borderRadius: '8px', padding: '16px', marginBottom: '20px' }}>
                  <h3 style={{ fontSize: '14px', color: 'white', marginBottom: '10px', fontWeight: 'bold' }}>About the artist</h3>
                  <div style={{ fontWeight: 'bold', fontSize: '16px', color: 'white', marginBottom: '4px' }}>{activeQueue[currentIndex].artist}</div>
                  {artistInfo && artistInfo.bio ? (
                    <>
                      <div style={{ color: '#b3b3b3', fontSize: '12px', marginBottom: '10px' }}>
                        {parseInt(artistInfo.listeners).toLocaleString()} monthly listeners
                      </div>
                      <div style={{ color: '#b3b3b3', fontSize: '13px', lineHeight: '1.5' }}>
                        {artistInfo.bio.length > 200 ? artistInfo.bio.substring(0, 200) + '...' : artistInfo.bio}
                      </div>
                    </>
                  ) : (
                    <div style={{ color: '#b3b3b3', fontSize: '13px', lineHeight: '1.5' }}>
                      Nu există informații biografice pentru acest artist.
                    </div>
                  )}
                </div>

                <div style={{ backgroundColor: '#242424', borderRadius: '8px', padding: '16px', marginBottom: '20px' }}>
                  <h3 style={{ fontSize: '14px', color: 'white', marginBottom: '10px', fontWeight: 'bold' }}>Credits</h3>
                  <div style={{ color: 'white', fontWeight: 'bold', fontSize: '14px' }}>{activeQueue[currentIndex].title}</div>
                  <div style={{ color: '#b3b3b3', fontSize: '12px', marginTop: '4px' }}>
                    {activeQueue[currentIndex].artist} <br />
                    <span style={{ fontSize: '11px', color: '#a7a7a7' }}>Main Artist</span>
                  </div>
                  {(activeQueue[currentIndex].view_count || activeQueue[currentIndex].upload_date) && (
                    <div style={{ marginTop: '15px', paddingTop: '15px', borderTop: '1px solid #333' }}>
                      <h3 style={{ fontSize: '14px', color: 'white', marginBottom: '8px', fontWeight: 'bold' }}>Stats</h3>
                      {activeQueue[currentIndex].view_count && (
                        <div style={{ color: '#b3b3b3', fontSize: '12px', marginBottom: '4px' }}>
                          <span style={{ color: 'white' }}>Ascultări:</span> {parseInt(activeQueue[currentIndex].view_count).toLocaleString()}
                        </div>
                      )}
                      {activeQueue[currentIndex].upload_date && (
                        <div style={{ color: '#b3b3b3', fontSize: '12px' }}>
                          <span style={{ color: 'white' }}>Data lansării:</span> {activeQueue[currentIndex].upload_date}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}

            {rightPanelTab === 'queue' && (
              <div>
                {currentIndex !== null && activeQueue[currentIndex] && (
                  <>
                    <h3 style={{ fontSize: '16px', color: 'white', marginBottom: '15px' }}>Now playing</h3>
                    <div className="queue-item" style={{ marginBottom: '20px', cursor: 'default', backgroundColor: 'rgba(255,255,255,0.1)' }}>
                      <img src={activeQueue[currentIndex].thumbnail || 'https://via.placeholder.com/40'} alt="cover" />
                      <div style={{ display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
                        <span style={{ color: themeColor, fontWeight: 'bold', fontSize: '14px', whiteSpace: 'nowrap', textOverflow: 'ellipsis', overflow: 'hidden' }}>{activeQueue[currentIndex].title}</span>
                        <span style={{ color: '#b3b3b3', fontSize: '12px', whiteSpace: 'nowrap', textOverflow: 'ellipsis', overflow: 'hidden' }}>{activeQueue[currentIndex].artist}</span>
                      </div>
                    </div>
                  </>
                )}

                {activeQueue.length > 0 && currentIndex !== null && currentIndex < activeQueue.length - 1 && (
                  <>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '15px', marginTop: '10px' }}>
                      <h3 style={{ fontSize: '16px', color: '#b3b3b3', margin: 0 }}>Next in queue</h3>
                      {activeQueue.slice(currentIndex + 1).some(s => !s.isSmart) && (
                        <button onClick={() => {
                          const newQueue = activeQueue.filter((s, i) => i <= currentIndex || s.isSmart);
                          setActiveQueue(newQueue);
                        }} style={{ background: 'transparent', border: `1px solid ${themeColor}`, color: themeColor, borderRadius: '15px', padding: '4px 10px', cursor: 'pointer', fontSize: '12px', fontWeight: 'bold' }}>Clear Queue</button>
                      )}
                    </div>
                    <DragDropContext onDragEnd={handleOnDragEnd}>
                      <Droppable droppableId="queue-droppable">
                        {(provided) => (
                          <div {...provided.droppableProps} ref={provided.innerRef} style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                            {activeQueue.slice(currentIndex + 1).map((song, idx) => {
                              const originalIndex = currentIndex + 1 + idx;
                              const isFirstSmart = song.isSmart && (idx === 0 || !activeQueue[currentIndex + idx].isSmart);
                              
                              return (
                                <div key={String(originalIndex)}>
                                  {isFirstSmart && <h3 style={{ fontSize: '14px', color: themeColor, margin: '15px 0 10px 0', paddingLeft: '10px' }}>Next from: Smart Queue</h3>}
                                  <Draggable draggableId={String(originalIndex)} index={idx}>
                                    {(provided) => (
                                      <div
                                        ref={provided.innerRef}
                                        {...provided.draggableProps}
                                        className="queue-item"
                                        onClick={() => playSong(activeQueue, originalIndex)}
                                        style={{ ...provided.draggableProps.style }}
                                      >
                                        <div {...provided.dragHandleProps} onClick={(e) => e.stopPropagation()} style={{ color: '#b3b3b3', cursor: 'grab', paddingRight: '10px', display: 'flex', alignItems: 'center' }}>
                                          ☰
                                        </div>
                                        <img src={song.thumbnail || 'https://via.placeholder.com/40'} alt="cover" />
                                        <div style={{ display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
                                          <span style={{ color: 'white', fontSize: '14px', fontWeight: '500', whiteSpace: 'nowrap', textOverflow: 'ellipsis', overflow: 'hidden' }}>{song.title}</span>
                                          <span style={{ color: '#b3b3b3', fontSize: '12px', whiteSpace: 'nowrap', textOverflow: 'ellipsis', overflow: 'hidden' }}>{song.artist}</span>
                                        </div>
                                      </div>
                                    )}
                                  </Draggable>
                                </div>
                              );
                            })}
                            {provided.placeholder}
                          </div>
                        )}
                      </Droppable>
                    </DragDropContext>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {showSettings && (
        <div style={{ position: 'fixed', top: 0, left: 0, width: '100%', height: '100%', backgroundColor: 'rgba(0,0,0,0.8)', zIndex: 2000, display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
          <div style={{ backgroundColor: '#282828', padding: '24px', borderRadius: '10px', width: '400px', border: '1px solid #444' }}>
            <div className="settings-tabs">
              <span className={settingsTab === 'history' ? 'active' : ''} onClick={() => setSettingsTab('history')}>Istoric Ascultări</span>
              <span className={settingsTab === 'custom' ? 'active' : ''} onClick={() => setSettingsTab('custom')}>Customizare</span>
            </div>

            {settingsTab === 'history' && (
              <div className="history-list">
                {historyData.length === 0 ? <p style={{ color: '#b3b3b3' }}>Nu ai ascultat nicio piesă.</p> : null}
                <ul>
                  {historyData.map((item, idx) => (
                    <li key={idx}>
                      <div>
                        <div style={{ fontWeight: 'bold', fontSize: '14px' }}>{item.title}</div>
                        <div style={{ fontSize: '12px', color: '#b3b3b3' }}>{item.artist}</div>
                      </div>
                      <div style={{ color: themeColor, fontSize: '14px', fontWeight: 'bold' }}>x{item.count}</div>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {settingsTab === 'custom' && (
              <div>
                <p style={{ color: 'white', fontWeight: 'bold' }}>Nume Profil</p>
                <input type="text" value={profileName} onChange={(e) => { setProfileName(e.target.value); localStorage.setItem('profileName', e.target.value); syncToCloud({ profile_name: e.target.value }); }} style={{ width: '100%', padding: '8px', borderRadius: '5px', border: 'none', backgroundColor: '#333', color: 'white', marginBottom: '10px' }} />
                <p style={{ color: 'white', fontWeight: 'bold' }}>Link Poză Profil (URL)</p>
                <input type="text" placeholder="https://..." value={profileAvatar} onChange={(e) => { setProfileAvatar(e.target.value); localStorage.setItem('profileAvatar', e.target.value); syncToCloud({ profile_avatar: e.target.value }); }} style={{ width: '100%', padding: '8px', borderRadius: '5px', border: 'none', backgroundColor: '#333', color: 'white', marginBottom: '20px' }} />
                <p style={{ color: 'white', fontWeight: 'bold' }}>Alege Culoarea Temei</p>
                <div className="theme-colors">
                  {availableColors.map(color => (
                    <div key={color} className="color-btn" style={{ backgroundColor: color, border: themeColor === color ? '2px solid white' : 'none' }} onClick={() => changeTheme(color)} />
                  ))}
                </div>

                <div style={{ marginTop: '20px', display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <input type="checkbox" id="crossfadeToggle" checked={isCrossfadeEnabled} onChange={(e) => {
                    setIsCrossfadeEnabled(e.target.checked);
                    localStorage.setItem('isCrossfadeEnabled', e.target.checked);
                  }} style={{ width: '18px', height: '18px', cursor: 'pointer' }} />
                  <label htmlFor="crossfadeToggle" style={{ color: 'white', cursor: 'pointer', fontWeight: 'bold' }}>Tranziție fluidă între piese (Crossfade)</label>
                </div>
              </div>
            )}
            <button onClick={handleLogout} style={{ marginTop: '20px', width: '100%', padding: '10px', backgroundColor: '#b91d1d', color: 'white', border: 'none', borderRadius: '5px', cursor: 'pointer', fontWeight: 'bold' }}>Deconectare</button>
            <button onClick={() => setShowSettings(false)} style={{ marginTop: '10px', width: '100%', padding: '12px', backgroundColor: 'transparent', color: 'white', border: '1px solid #444', borderRadius: '20px', cursor: 'pointer', fontWeight: 'bold' }}>Închide</button>
          </div>
        </div>
      )}

      {showModal && (
        <div style={{ position: 'fixed', top: 0, left: 0, width: '100%', height: '100%', backgroundColor: 'rgba(0,0,0,0.8)', zIndex: 1000, display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
          <div style={{ backgroundColor: '#282828', padding: '20px', borderRadius: '10px', width: '300px', border: '1px solid #444' }}>
            <h3 style={{ color: 'white', marginTop: 0, textAlign: 'center' }}>Gestionează Playlisturi</h3>
            <p style={{ color: '#b3b3b3', textAlign: 'center', fontSize: '12px', marginBottom: '15px' }}>{songToAdd?.title}</p>

            <ul style={{ listStyle: 'none', padding: 0, color: 'white', maxHeight: '200px', overflowY: 'auto' }}>
              {Object.keys(customPlaylists).map(pl => {
                const isAlreadyInThisPl = customPlaylists[pl].some(s => s.title === songToAdd?.title);
                return (
                  <li key={pl} style={{ padding: '10px 0', borderBottom: '1px solid #444', cursor: isAlreadyInThisPl ? 'default' : 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'space-between', color: isAlreadyInThisPl ? themeColor : 'white' }} onClick={() => !isAlreadyInThisPl && handleAddSongToPlaylist(pl)}>
                    <span>{pl}</span>
                    {isAlreadyInThisPl && <svg height="18" width="18" viewBox="0 0 24 24" fill="none" stroke={themeColor} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>}
                  </li>
                );
              })}
            </ul>
            <div style={{ display: 'flex', marginTop: '20px' }}>
              <input type="text" placeholder="Nume playlist nou..." value={newPlaylistName} onChange={e => setNewPlaylistName(e.target.value)} style={{ flex: 1, padding: '8px', borderRadius: '5px', border: 'none', outline: 'none', backgroundColor: '#444', color: 'white' }} />
              <button onClick={handleCreateNewPlaylist} style={{ marginLeft: '5px', padding: '8px 12px', backgroundColor: themeColor, color: 'white', border: 'none', borderRadius: '5px', cursor: 'pointer', fontWeight: 'bold' }}>Creare</button>
            </div>
            <button onClick={() => setShowModal(false)} style={{ marginTop: '15px', width: '100%', padding: '10px', backgroundColor: 'transparent', color: 'white', border: '1px solid #444', borderRadius: '5px', cursor: 'pointer' }}>Gata</button>
          </div>
        </div>
      )}

      <div className="player" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: `linear-gradient(to right, ${bgColor || '#181818'} 0%, #181818 35%)` }}>
        <div className="now-playing" style={{ width: '30%', display: 'flex', alignItems: 'center', gap: '15px' }}>
          {currentIndex !== null && activeQueue[currentIndex] && (
            <>
              {activeQueue[currentIndex].thumbnail ? (
                <img src={activeQueue[currentIndex].thumbnail} alt="Copertă" className="now-playing-img" />
              ) : (
                <div className="now-playing-img" style={{ backgroundColor: '#282828', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '24px' }}>🎵</div>
              )}
              <div className="now-playing-info" style={{ display: 'flex', alignItems: 'center', gap: '15px' }}>
                <div>
                  <div className="player-text-container">
                    <div className={activeQueue[currentIndex].title.length > 20 ? "player-title-marquee now-playing-title" : "now-playing-title"}>
                      {activeQueue[currentIndex].title}
                    </div>
                  </div>
                  <div className="now-playing-artist">{activeQueue[currentIndex].artist}</div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <button onClick={(e) => handleToggleFavorite(activeQueue[currentIndex], e)} style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0, color: favoriteTitles.includes(activeQueue[currentIndex].title) ? themeColor : '#b3b3b3', display: 'flex', alignItems: 'center' }}>
                    {favoriteTitles.includes(activeQueue[currentIndex].title) ? (
                      <svg height="20" width="20" viewBox="0 0 24 24" fill={themeColor}><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" /></svg>
                    ) : (
                      <svg height="20" width="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"></path></svg>
                    )}
                  </button>
                  <button onClick={(e) => handleOpenModal(activeQueue[currentIndex], e)} style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0, color: isCurrentInAnyPlaylist ? themeColor : '#b3b3b3', display: 'flex', alignItems: 'center' }} title="Gestionează Playlisturi">
                    {isCurrentInAnyPlaylist ? (
                      <svg height="20" width="20" viewBox="0 0 24 24" fill={themeColor} stroke="none"><circle cx="12" cy="12" r="10"></circle><polyline points="8 12 11 15 16 9" fill="none" stroke="#000000" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"></polyline></svg>
                    ) : (
                      <svg height="20" width="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="8" x2="12" y2="16"></line><line x1="8" y1="12" x2="16" y2="12"></line></svg>
                    )}
                  </button>
                  <button onClick={() => handleToggleDislike(activeQueue[currentIndex])} style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0, color: '#b3b3b3', display: 'flex', alignItems: 'center' }} title="Nu mai recomanda piesa">
                    <svg height="20" width="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"></circle><line x1="4.93" y1="4.93" x2="19.07" y2="19.07"></line></svg>
                  </button>
                </div>
              </div>
            </>
          )}
        </div>

        <div className="player-controls-center" style={{ width: '40%' }}>
          <div className="buttons-row">
            <button className="control-btn" onClick={() => setIsShuffle(!isShuffle)} style={{ color: isShuffle ? themeColor : '#b3b3b3' }}>
              <svg role="img" height="16" width="16" viewBox="0 0 16 16" fill="currentColor"><path d="M13.151.922a.75.75 0 1 0-1.06 1.06L13.109 3H11.16a3.75 3.75 0 0 0-2.873 1.34l-6.173 7.356A2.25 2.25 0 0 1 .39 12.5H0V14h.391a3.75 3.75 0 0 0 2.873-1.34l6.173-7.356a2.25 2.25 0 0 1 1.724-.804h1.947l-1.017 1.018a.75.75 0 0 0 1.06 1.06L15.98 3.75 13.15.922zM.391 3.5H0V2h.391c1.109 0 2.16.49 2.873 1.34L4.89 5.277l-.979 1.167-1.796-2.14A2.25 2.25 0 0 0 .39 3.5z" /><path d="m7.5 10.723.98-1.167 1.737 2.071A2.25 2.25 0 0 0 11.936 12.5H13.88l-1.018-1.018a.75.75 0 1 1 1.06-1.06l2.829 2.828-2.829 2.828a.75.75 0 1 1-1.06-1.06L13.88 14h-1.943a3.75 3.75 0 0 1-2.874-1.34l-1.563-1.86z" /></svg>
            </button>
            <button className="control-btn" onClick={playPrevious}>
              <svg role="img" height="16" width="16" viewBox="0 0 16 16" fill="currentColor"><path d="M3.3 1a.7.7 0 0 1 .7.7v5.15l9.95-5.744a.7.7 0 0 1 1.05.606v12.575a.7.7 0 0 1-1.05.607L4 9.149V14.3a.7.7 0 0 1-.7.7H1.7a.7.7 0 0 1-.7-.7V1.7a.7.7 0 0 1 .7-.7h1.6z"></path></svg>
            </button>
            <button className="control-btn play-circle" onClick={togglePlay}>
              {isPlaying ? (
                <svg role="img" height="16" width="16" viewBox="0 0 16 16" fill="currentColor"><path d="M2.7 1a.7.7 0 0 0-.7.7v12.6a.7.7 0 0 0 .7.7h2.6a.7.7 0 0 0 .7-.7V1.7a.7.7 0 0 0-.7-.7H2.7zm8 0a.7.7 0 0 0-.7.7v12.6a.7.7 0 0 0 .7.7h2.6a.7.7 0 0 0 .7-.7V1.7a.7.7 0 0 0-.7-.7h-2.6z"></path></svg>
              ) : (
                <svg role="img" height="16" width="16" viewBox="0 0 16 16" fill="currentColor"><path d="M3 1.713a.7.7 0 0 1 1.05-.607l10.89 6.288a.7.7 0 0 1 0 1.212L4.05 14.894A.7.7 0 0 1 3 14.288V1.713z"></path></svg>
              )}
            </button>
            <button className="control-btn" onClick={playNext}>
              <svg role="img" height="16" width="16" viewBox="0 0 16 16" fill="currentColor"><path d="M12.7 1a.7.7 0 0 0-.7.7v5.15L2.05 1.107A.7.7 0 0 0 1 1.712v12.575a.7.7 0 0 0 1.05.607L12 9.149V14.3a.7.7 0 0 0 .7.7h1.6a.7.7 0 0 0 .7-.7V1.7a.7.7 0 0 0-.7-.7h-1.6z"></path></svg>
            </button>
            <button className="control-btn" onClick={() => setIsLooping(!isLooping)} style={{ color: isLooping ? themeColor : '#b3b3b3' }}>
              <svg role="img" height="16" width="16" viewBox="0 0 16 16" fill="currentColor"><path d="M0 4.75A3.75 3.75 0 0 1 3.75 1h8.5A3.75 3.75 0 0 1 16 4.75v5a3.75 3.75 0 0 1-3.75 3.75H9.81l1.018 1.018a.75.75 0 1 1-1.06 1.06L6.939 12.75l2.829-2.828a.75.75 0 1 1 1.06 1.06L9.811 12h2.439a2.25 2.25 0 0 0 2.25-2.25v-5a2.25 2.25 0 0 0-2.25-2.25h-8.5A2.25 2.25 0 0 0 1.5 4.75v5A2.25 2.25 0 0 0 3.75 12H5v1.5H3.75A3.75 3.75 0 0 1 0 9.75v-5z"></path></svg>
            </button>
          </div>

          <div className="progress-row">
            <span className="time-text">{formatTime(progress)}</span>
            <input type="range" min="0" max={duration || 100} value={progress} onChange={(e) => { audioRef.current.currentTime = e.target.value; setProgress(e.target.value); }} className="progress-bar" style={{ '--progress-pct': `${duration ? (progress / duration) * 100 : 0}%` }} />
            <span className="time-text">{formatTime(duration)}</span>
          </div>

          {currentSongUrl && (
            <audio ref={audioRef} src={currentSongUrl} autoPlay loop={isLooping} onEnded={playNext} onError={playNext} onTimeUpdate={() => { if (document.visibilityState === 'visible') setProgress(audioRef.current.currentTime); }} onLoadedMetadata={() => setDuration(audioRef.current.duration)} onPlay={() => setIsPlaying(true)} onPause={() => setIsPlaying(false)} style={{ display: 'none' }} />
          )}
          {activeQueue[currentIndex + 1]?.stream_url && (
            <audio src={activeQueue[currentIndex + 1].stream_url} preload="auto" muted onError={() => console.log('Eroare pre-buffer')} style={{ display: 'none' }} />
          )}
        </div>

        <div className="player-right-controls" style={{ width: '30%', display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: '15px', paddingRight: '20px' }}>
          <div style={{ position: 'relative' }}>
            <button className="control-btn" onClick={(e) => { e.stopPropagation(); setShowSleepTimerMenu(!showSleepTimerMenu); }} title="Sleep Timer" style={{ color: sleepTimerActive ? themeColor : '#b3b3b3' }}>
              <svg role="img" height="16" width="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 16 14"></polyline></svg>
            </button>
            {showSleepTimerMenu && (
              <div style={{ position: 'absolute', bottom: '30px', right: 0, backgroundColor: '#282828', border: '1px solid #444', borderRadius: '8px', padding: '10px', zIndex: 3000, width: '130px', boxShadow: '0 4px 12px rgba(0,0,0,0.5)' }}>
                <div style={{ fontSize: '12px', fontWeight: 'bold', color: 'white', marginBottom: '8px', textAlign: 'center' }}>Sleep Timer</div>
                <div onClick={() => startSleepTimer(15)} style={{ padding: '6px 8px', fontSize: '13px', color: '#b3b3b3', cursor: 'pointer', borderRadius: '4px' }} onMouseEnter={e => e.target.style.background = '#333'} onMouseLeave={e => e.target.style.background = 'transparent'}>15 minute</div>
                <div onClick={() => startSleepTimer(30)} style={{ padding: '6px 8px', fontSize: '13px', color: '#b3b3b3', cursor: 'pointer', borderRadius: '4px' }} onMouseEnter={e => e.target.style.background = '#333'} onMouseLeave={e => e.target.style.background = 'transparent'}>30 minute</div>
                <div onClick={() => startSleepTimer(60)} style={{ padding: '6px 8px', fontSize: '13px', color: '#b3b3b3', cursor: 'pointer', borderRadius: '4px' }} onMouseEnter={e => e.target.style.background = '#333'} onMouseLeave={e => e.target.style.background = 'transparent'}>60 minute</div>
                <div onClick={() => startSleepTimer(0)} style={{ padding: '6px 8px', fontSize: '13px', color: '#e02424', cursor: 'pointer', borderRadius: '4px', borderTop: '1px solid #444', marginTop: '4px' }} onMouseEnter={e => e.target.style.background = '#333'} onMouseLeave={e => e.target.style.background = 'transparent'}>Oprește timer</div>
              </div>
            )}
          </div>

          <button className="control-btn" onClick={() => view === 'lyrics' ? setView('home') : loadLyrics()} title="Lyrics" style={{ color: view === 'lyrics' ? themeColor : '#b3b3b3' }}>
            <svg role="img" height="16" width="16" viewBox="0 0 16 16" fill="currentColor"><path d="M8 12.5a4.5 4.5 0 0 0 4.5-4.5V3.5a4.5 4.5 0 0 0-9 0V8A4.5 4.5 0 0 0 8 12.5zm3-9a3 3 0 0 1-6 0V8a3 3 0 0 1 6 0V3.5zM7.25 14.938v-1.55a6 6 0 0 1-4.75-5.888h1.5a4.5 4.5 0 1 0 8 0h1.5a6 6 0 0 1-4.75 5.888v1.55h-1.5z"></path></svg>
          </button>
          <button className="control-btn" onClick={() => setIsRightPanelOpen(!isRightPanelOpen)} title="Queue" style={{ color: isRightPanelOpen ? themeColor : '#b3b3b3' }}>
            <svg role="presentation" height="16" width="16" aria-hidden="true" viewBox="0 0 16 16" fill="currentColor"><path d="M15 15H1v-1.5h14V15zm0-4.5H1V9h14v1.5zm-14-7A2.5 2.5 0 0 1 3.5 1h9a2.5 2.5 0 0 1 0 5h-9A2.5 2.5 0 0 1 1 3.5zm2.5-1a1 1 0 0 0 0 2h9a1 1 0 1 0 0-2h-9z"></path></svg>
          </button>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span style={{ color: '#b3b3b3', display: 'flex', alignItems: 'center' }}>
              <svg role="presentation" height="16" width="16" aria-label="Volum" viewBox="0 0 16 16" fill="currentColor"><path d="M9.741.85a.75.75 0 0 1 .375.65v13a.75.75 0 0 1-1.125.65l-6.925-4a3.642 3.642 0 0 1-1.33-4.967 3.639 3.639 0 0 1 1.33-1.332l6.925-4a.75.75 0 0 1 .75 0zm-6.924 5.3a2.139 2.139 0 0 0 0 3.7l5.8 3.35V2.8l-5.8 3.35zm8.683 4.29V5.56a2.75 2.75 0 0 1 0 4.88z"></path><path d="M11.5 13.614a5.752 5.752 0 0 0 0-11.228v1.55a4.252 4.252 0 0 1 0 8.127v1.55z"></path></svg>
            </span>
            <div className="volume-wrapper">
              <input type="range" min="0" max="1" step="0.01" value={volume} className="volume-bar" style={{ '--volume-pct': `${volume * 100}%` }} onChange={(e) => { const newVol = parseFloat(e.target.value); setVolume(newVol); if (audioRef.current) audioRef.current.volume = newVol; }} />
            </div>
          </div>
        </div>
      </div>

      {contextMenu.show && contextMenu.song && (
        <div style={{ position: 'absolute', left: contextMenu.x, top: contextMenu.y, backgroundColor: '#282828', zIndex: 9999, borderRadius: '8px', padding: '5px 0', minWidth: '180px', boxShadow: '0 4px 12px rgba(0,0,0,0.5)', border: '1px solid #444' }}>
          <div onClick={(e) => { e.stopPropagation(); handleAddToQueue(contextMenu.song, e); setContextMenu({ show: false, x: 0, y: 0, song: null }); }} style={{ padding: '12px 15px', cursor: 'pointer', color: 'white', fontSize: '13px', display: 'flex', alignItems: 'center' }} onMouseEnter={e => e.target.style.backgroundColor = '#3a3a3a'} onMouseLeave={e => e.target.style.backgroundColor = 'transparent'}>
            Adaugă în coadă
          </div>
          <div onClick={(e) => { e.stopPropagation(); handleToggleFavorite(contextMenu.song, e); setContextMenu({ show: false, x: 0, y: 0, song: null }); }} style={{ padding: '12px 15px', cursor: 'pointer', color: favoriteTitles.includes(contextMenu.song.title) ? themeColor : 'white', fontSize: '13px', display: 'flex', alignItems: 'center', borderTop: '1px solid #444' }} onMouseEnter={e => e.target.style.backgroundColor = '#3a3a3a'} onMouseLeave={e => e.target.style.backgroundColor = 'transparent'}>
            {favoriteTitles.includes(contextMenu.song.title) ? "Șterge de la Favorite" : "Adaugă la Favorite"}
          </div>
          <div onClick={(e) => { e.stopPropagation(); handleOfflineToggle(contextMenu.song, e); setContextMenu({ show: false, x: 0, y: 0, song: null }); }} style={{ padding: '12px 15px', cursor: 'pointer', color: downloadedTitles.includes(contextMenu.song.title) ? themeColor : 'white', fontSize: '13px', display: 'flex', alignItems: 'center', borderTop: '1px solid #444' }} onMouseEnter={e => e.target.style.backgroundColor = '#3a3a3a'} onMouseLeave={e => e.target.style.backgroundColor = 'transparent'}>
            {downloadedTitles.includes(contextMenu.song.title) ? "Șterge descărcarea" : "Descarcă offline"}
          </div>
          {view === 'single_custom_playlist' && (
            <div onClick={(e) => { e.stopPropagation(); handleRemoveFromPlaylist(currentCustomPlaylist, contextMenu.song.title, e); setContextMenu({ show: false, x: 0, y: 0, song: null }); }} style={{ padding: '12px 15px', cursor: 'pointer', color: '#e02424', fontSize: '13px', display: 'flex', alignItems: 'center', borderTop: '1px solid #444' }} onMouseEnter={e => e.target.style.backgroundColor = '#3a3a3a'} onMouseLeave={e => e.target.style.backgroundColor = 'transparent'}>
              Șterge din playlist
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default App;
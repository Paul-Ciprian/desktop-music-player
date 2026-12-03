import os
import sys
import requests
import billboard
from supabase import create_client, Client
import yt_dlp
from flask import Flask, request, jsonify, send_file, send_from_directory
from flask_cors import CORS
import datetime
import unicodedata
import json
import random
import re
from bs4 import BeautifulSoup
from dotenv import load_dotenv

if getattr(sys, 'frozen', False):
    # Când rulează ca .exe, folderul build este extras de PyInstaller în _MEIPASS
    BASE_DIR = sys._MEIPASS
else:
    BASE_DIR = os.path.dirname(os.path.abspath(__file__))

load_dotenv(os.path.join(BASE_DIR, '.env'))

BUILD_DIR = os.path.join(BASE_DIR, 'build')
app = Flask(__name__, static_folder=BUILD_DIR, static_url_path='')

CORS(app)

COOKIES_PATH = os.path.join(BASE_DIR, 'cookies.txt')
SUPABASE_URL = "https://ikyngxmkmqsibwadhgdg.supabase.co"
SUPABASE_KEY = os.getenv("SUPABASE_KEY", "")
LASTFM_API_KEY = os.getenv(
    "LASTFM_API_KEY", "b25b959554ed76058ac220b7b2e0a026")

supabase: Client = create_client(SUPABASE_URL, SUPABASE_KEY)

PLAYLIST_CACHE = {}
DOWNLOADS_DIR = os.path.join(BASE_DIR, "downloads")
CUSTOM_PLAYLISTS_FILE = os.path.join(BASE_DIR, "custom_playlists.json")
SESSION_FILE = os.path.join(BASE_DIR, "session.json")

if not os.path.exists(DOWNLOADS_DIR):
    os.makedirs(DOWNLOADS_DIR)


def get_similar_artists(artist_name, limit=5):
    try:
        url = f"http://ws.audioscrobbler.com/2.0/?method=artist.getsimilar&artist={artist_name}&api_key={LASTFM_API_KEY}&format=json&limit={limit}"
        res = requests.get(url, timeout=5).json()
        if 'similarartists' in res and 'artist' in res['similarartists']:
            return [a['name'] for a in res['similarartists']['artist']]
    except:
        pass
    return []


def get_top_tracks_for_artist(artist_name, limit=5):
    try:
        url = f"http://ws.audioscrobbler.com/2.0/?method=artist.gettoptracks&artist={artist_name}&api_key={LASTFM_API_KEY}&format=json&limit={limit}"
        res = requests.get(url, timeout=5).json()
        if 'toptracks' in res and 'track' in res['toptracks']:
            return [t['name'] for t in res['toptracks']['track']]
    except:
        pass
    return []


def get_tracks_by_tag(tag, limit=5):
    url = f"http://ws.audioscrobbler.com/2.0/?method=tag.gettoptracks&tag={tag}&api_key={LASTFM_API_KEY}&format=json&limit={limit}"
    try:
        tracks = requests.get(url).json().get('tracks', {}).get('track', [])
        return [{"artist": t['artist']['name'], "name": t['name']} for t in tracks]
    except Exception as e:
        print(f"Eroare la preluarea tag-ului {tag}: {e}")
        return []


def search_youtube(query, limit=1):
    ydl_opts = {
        'extract_flat': True,
        'quiet': True,
        'cookiefile': COOKIES_PATH if os.path.exists(COOKIES_PATH) else None,
        'extractor_args': {'youtube': {'player_client': ['android']}}
    }
    try:
        with yt_dlp.YoutubeDL(ydl_opts) as ydl:
            info = ydl.extract_info(
                f"ytsearch{limit + 10}:{query}", download=False)
            valid_results = []
            for entry in info.get('entries', []):
                title = entry.get('title', 'Unknown')
                title_lower = title.lower()
                bad_keywords = [' mix', 'mix ', 'full album',
                                'compilation', 'megamix', 'playlist']
                if any(word in title_lower for word in bad_keywords):
                    continue
                uploader = entry.get('uploader', 'Unknown')
                if ' - ' in title:
                    artist = title.split(' - ')[0].strip()
                else:
                    artist = uploader
                v_id = entry.get('id')
                if v_id:
                    valid_results.append({
                        'id': v_id, 'title': title, 'artist': artist,
                        'url': f"https://www.youtube.com/watch?v={v_id}",
                        'thumbnail': f"https://i.ytimg.com/vi/{v_id}/mqdefault.jpg",
                        'duration': entry.get('duration')
                    })
                if len(valid_results) >= limit:
                    break
            if valid_results:
                return valid_results[0] if limit == 1 else valid_results
    except Exception as e:
        print(f"Eroare cautare youtube: {e}")
    return None if limit == 1 else []


def normalize_text(text):
    if not text:
        return ""
    text = unicodedata.normalize('NFD', text)
    text = ''.join(char for char in text if unicodedata.category(char) != 'Mn')
    return text.lower().strip()


def load_custom_playlists():
    if not os.path.exists(CUSTOM_PLAYLISTS_FILE):
        return {}
    with open(CUSTOM_PLAYLISTS_FILE, 'r') as f:
        return json.load(f)


def save_custom_playlists(data):
    with open(CUSTOM_PLAYLISTS_FILE, 'w') as f:
        json.dump(data, f)


def download_song(video_url):
    ydl_opts = {
        'format': 'bestaudio/best',
        'cookiefile': COOKIES_PATH if os.path.exists(COOKIES_PATH) else None,
        'outtmpl': f'{DOWNLOADS_DIR}/%(title)s.%(ext)s',
        'postprocessors': [{'key': 'FFmpegExtractAudio', 'preferredcodec': 'mp3', 'preferredquality': '192'}],
        'quiet': True, 'no_warnings': True,
        'extractor_args': {'youtube': {'player_client': ['android']}},
        'nocheckcertificate': True,
        'socket_timeout': 5
    }
    with yt_dlp.YoutubeDL(ydl_opts) as ydl:
        info = ydl.extract_info(video_url, download=True)
        return info.get('title', 'Unknown'), info.get('uploader', 'Unknown')

# --- NOUL IMPORTER SPOTIFY (Embed Web Scraper fără API/Token) ---


@app.route('/api/import_spotify', methods=['POST'])
def import_spotify():
    link = request.json.get('url')
    if not link:
        return jsonify({"error": "Link lipsă"}), 400

    headers = {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36'
    }

    try:
        # Convertim link-ul normal de Spotify în link de Embed pentru parsare ușoară
        embed_url = link.replace(
            "open.spotify.com/", "open.spotify.com/embed/")
        res = requests.get(embed_url, headers=headers, timeout=10)

        if res.status_code != 200:
            return jsonify({"error": "Nu s-a putut accesa link-ul de Spotify"}), 400

        tracks = []
        soup = BeautifulSoup(res.text, 'html.parser')

        # Căutăm datele JSON brute transmise în pagina de embed
        script_tag = soup.find(
            'script', id='initial-state') or soup.find('script', id='resource')

        if script_tag:
            data = json.loads(script_tag.string)
            # Extragem piesele din structura JSON
            for key, val in data.get('entities', {}).items():
                if 'tracks' in key or 'items' in key:
                    for item in val.get('items', []):
                        track_data = item.get('track', item)
                        if 'name' in track_data:
                            title = track_data['name']
                            artist = track_data['artists'][0]['name'] if track_data.get(
                                'artists') else 'Unknown'
                            tracks.append({"title": title, "artist": artist})

        # Fallback de siguranță prin Regex dacă pagina HTML e diferită
        if not tracks:
            titles = re.findall(r'"name":"([^"]+)"', res.text)
            artists = re.findall(r'"artistName":"([^"]+)"', res.text) or re.findall(
                r'"artists":\[{"name":"([^"]+)"', res.text)

            if titles and artists:
                for t, a in zip(titles[:50], artists[:50]):
                    tracks.append({"title": t, "artist": a})

        # Dificultate extremă: dacă e o singură piesă, o extragem din Titlul Paginii
        if not tracks:
            page_title = soup.title.string if soup.title else ""
            if " - song" in page_title or " - song and lyrics by" in page_title:
                parts = page_title.split(" - ")
                if len(parts) >= 2:
                    title = parts[0].strip()
                    artist = parts[1].replace(
                        "song and lyrics by", "").replace("song by", "").strip()
                    tracks.append({"title": title, "artist": artist})

        if not tracks:
            return jsonify({"error": "Nu s-au găsit melodii în playlistul/albumul trimis."}), 400

        return jsonify({"status": "success", "tracks": tracks}), 200

    except Exception as e:
        return jsonify({"error": f"Eroare import: {str(e)}"}), 500
# ---------------------------------------------------------------


@app.route('/api/tag_search', methods=['POST'])
def api_tag_search():
    tag = request.json.get('tag')
    if not tag:
        return jsonify({"error": "Lipsa gen muzical"}), 400
    tracks = get_tracks_by_tag(tag, limit=10)
    results = []
    for t in tracks:
        yt_res = search_youtube(
            f"{t['artist']} {t['name']} official audio", limit=1)
        if yt_res:
            results.append(yt_res)
    return jsonify({"status": "success", "results": results}), 200


@app.route('/api/daily_mix', methods=['POST'])
def get_daily_mix():
    artist = request.json.get('artist')
    if not artist:
        return jsonify({"error": "Lipsa artist"}), 400
    mix_songs = []
    seen_titles = set()
    base_top = get_top_tracks_for_artist(artist, limit=10)
    for track in random.sample(base_top, min(5, len(base_top))):
        yt_res = search_youtube(f"{artist} {track} official audio", limit=1)
        if yt_res:
            mix_songs.append(yt_res)
            seen_titles.add(track)
    similar_artists = get_similar_artists(artist, limit=5)
    for t_art in similar_artists:
        top_tracks = get_top_tracks_for_artist(t_art, limit=3)
        if top_tracks:
            track = random.choice(top_tracks)
            if track not in seen_titles:
                seen_titles.add(track)
                yt_res = search_youtube(
                    f"{t_art} {track} official audio", limit=1)
                if yt_res:
                    mix_songs.append(yt_res)
    random.shuffle(mix_songs)
    return jsonify({"status": "success", "results": mix_songs}), 200


@app.route('/api/custom_playlists', methods=['GET'])
def get_custom_playlists():
    return jsonify({"status": "success", "data": load_custom_playlists()}), 200


@app.route('/api/custom_playlists', methods=['POST'])
def create_custom_playlist():
    name = request.json.get('name')
    if not name:
        return jsonify({"error": "Nume lipsa"}), 400
    playlists = load_custom_playlists()
    if name not in playlists:
        playlists[name] = []
        save_custom_playlists(playlists)
    return jsonify({"status": "success", "data": playlists}), 200


@app.route('/api/custom_playlists/add', methods=['POST'])
def add_to_custom_playlist():
    name = request.json.get('name')
    song = request.json.get('song')
    playlists = load_custom_playlists()
    if name in playlists:
        if not any(s['title'] == song['title'] for s in playlists[name]):
            playlists[name].append(song)
            save_custom_playlists(playlists)
    return jsonify({"status": "success"}), 200


@app.route('/api/toggle_favorite', methods=['POST'])
def toggle_favorite():
    data = request.json
    title = data.get('title')
    artist = data.get('artist')
    res = supabase.table("favorite_songs").select(
        "*").eq("title", title).execute()
    if res.data:
        supabase.table("favorite_songs").delete().eq("title", title).execute()
        return jsonify({"status": "removed"}), 200
    else:
        supabase.table("favorite_songs").insert(
            {"title": title, "artist": artist, "is_offline": True}).execute()
        return jsonify({"status": "added"}), 200


@app.route('/api/check_local', methods=['POST'])
def check_local():
    title = normalize_text(request.json.get('title', ''))
    for filename in os.listdir(DOWNLOADS_DIR):
        if title in normalize_text(filename) and len(title) > 2:
            return jsonify({"status": "found", "title": filename}), 200
    return jsonify({"status": "not_found"}), 200


@app.route('/api/download', methods=['POST'])
def api_download():
    data = request.json
    video_url = data.get('url')
    title_hint = data.get('title')
    if title_hint:
        title_norm = normalize_text(title_hint)
        for filename in os.listdir(DOWNLOADS_DIR):
            if title_norm in normalize_text(filename):
                return jsonify({"status": "success", "title": title_hint}), 200
    if not video_url:
        return jsonify({"error": "Nu ai trimis niciun link!"}), 400
    try:
        titlu, artist = download_song(video_url)
        return jsonify({"status": "success", "title": titlu, "artist": artist}), 200
    except Exception:
        return jsonify({"error": "A aparut o eroare la descarcare."}), 500


@app.route('/api/search', methods=['POST'])
def api_search():
    query = request.json.get('query')
    if not query:
        return jsonify({"error": "Nu ai trimis niciun text!"}), 400
    ydl_opts = {'extract_flat': True, 'quiet': True,
                'cookiefile': COOKIES_PATH if os.path.exists(COOKIES_PATH) else None}
    try:
        with yt_dlp.YoutubeDL(ydl_opts) as ydl:
            info = ydl.extract_info(f"ytsearch10:{query}", download=False)
            results = []
            for entry in info.get('entries', []):
                title = entry.get('title', 'Unknown')
                title_lower = title.lower()
                bad_keywords = [' mix', 'mix ', 'full album', 'compilation']
                if any(word in title_lower for word in bad_keywords):
                    continue
                artist = entry.get('uploader', 'Unknown')
                if ' - ' in title:
                    artist = title.split(' - ')[0].strip()
                v_id = entry.get('id')
                if v_id:
                    results.append({'id': v_id, 'title': title, 'artist': artist, 'url': f"https://www.youtube.com/watch?v={v_id}",
                                   'thumbnail': f"https://i.ytimg.com/vi/{v_id}/mqdefault.jpg", 'duration': entry.get('duration')})
            return jsonify({"status": "success", "results": results}), 200
    except Exception:
        return jsonify({"error": "Eroare la cautare."}), 500


@app.route('/api/sync', methods=['POST'])
def sync_data():
    data = request.json
    user_id = data.get('user_id')
    if not user_id:
        return jsonify({"error": "Lipsa user_id"}), 400
    payload = {
        "user_id": user_id, "history": data.get('history', {}), "playlists": data.get('playlists', {}),
        "favorites": data.get('favorites', []), "disliked": data.get('disliked', []),
        "theme": data.get('theme', '#1db954'), "profile_name": data.get('profile_name', 'Utilizator'),
        "profile_avatar": data.get('profile_avatar', '')
    }
    try:
        supabase.table("user_data").upsert(payload).execute()
        return jsonify({"status": "success"}), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route('/api/sync/<user_id>', methods=['GET'])
def get_sync(user_id):
    try:
        res = supabase.table("user_data").select(
            "*").eq("user_id", user_id).execute()
        if res.data:
            return jsonify({"status": "success", "data": res.data[0]}), 200
        return jsonify({"status": "not_found"}), 404
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route('/api/smart_queue', methods=['POST'])
def generate_smart_queue():
    data = request.json
    current_song = data.get('current_song', {})
    disliked = data.get('disliked', [])
    played_history = data.get('played_history', [])

    video_id = current_song.get('id')
    if not video_id and current_song.get('url'):
        if 'v=' in current_song['url']:
            video_id = current_song['url'].split('v=')[-1].split('&')[0]

    if not video_id:
        base_artist = current_song.get('artist', 'Unknown')
        yt_res = search_youtube(f"{base_artist} mix")
        if yt_res and yt_res.get('id'):
            video_id = yt_res['id']
        else:
            return jsonify({"error": "Lipsa ID melodie curentă și fallback eșuat"}), 400

    mix_url = f"https://www.youtube.com/watch?v={video_id}&list=RD{video_id}"
    ydl_opts = {
        'extract_flat': True, 'quiet': True,
        'cookiefile': COOKIES_PATH if os.path.exists(COOKIES_PATH) else None,
        'extractor_args': {'youtube': {'player_client': ['android']}}
    }

    queue_results = []
    seen_titles = {current_song.get('title', '').lower()}

    # Adăugăm tot istoricul în lista de melodii excluse
    for title in played_history:
        seen_titles.add(title.lower())

    bad_keywords = [' mix', 'mix ', 'full album', 'compilation', 'playlist']

    try:
        with yt_dlp.YoutubeDL(ydl_opts) as ydl:
            info = ydl.extract_info(mix_url, download=False)
            entries = info.get('entries', [])

            for entry in entries:
                if len(queue_results) >= 15:
                    break

                title = entry.get('title', '')
                title_lower = title.lower()

                # Excludere cuvinte nedorite
                if any(word in title_lower for word in bad_keywords):
                    continue

                # Curățare artist
                artist = entry.get('uploader', 'Unknown')
                if ' - ' in title:
                    artist = title.split(' - ')[0].strip()

                # Excludere disliked și duplicate
                if title_lower in [d.lower() for d in disliked] or title_lower in seen_titles:
                    continue

                # Regula Distanțării (Spacing Rule)
                if queue_results:
                    last_artist = queue_results[-1]['artist']
                    if last_artist.lower() == artist.lower():
                        continue

                v_id = entry.get('id')
                if v_id and v_id != video_id:
                    song_obj = {
                        'id': v_id,
                        'title': title,
                        'artist': artist,
                        'url': f"https://www.youtube.com/watch?v={v_id}",
                        'thumbnail': f"https://i.ytimg.com/vi/{v_id}/mqdefault.jpg",
                        'duration': entry.get('duration')
                    }
                    queue_results.append(song_obj)
                    seen_titles.add(title_lower)

        return jsonify({"status": "success", "results": queue_results}), 200
    except Exception as e:
        print(f"Eroare smart queue yt-dlp: {e}")
        return jsonify({"error": str(e)}), 500


@app.route('/api/play/<path:title>', methods=['GET'])
def play_song(title):
    file_path = os.path.join(DOWNLOADS_DIR, title)
    if os.path.exists(file_path):
        return send_file(file_path)
    for filename in os.listdir(DOWNLOADS_DIR):
        if filename.startswith(title):
            return send_file(os.path.join(DOWNLOADS_DIR, filename))
    return jsonify({"error": "Melodia nu a fost gasita"}), 404


@app.route('/api/local_library', methods=['GET'])
def get_local_library():
    songs = []
    if os.path.exists(DOWNLOADS_DIR):
        for filename in os.listdir(DOWNLOADS_DIR):
            if filename.endswith('.mp3'):
                title = os.path.splitext(filename)[0]
                artist = "Local"
                if " - " in title:
                    parts = title.split(" - ", 1)
                    artist = parts[0]
                    title = parts[1]
                songs.append({"title": title, "artist": artist, "url": ""})
    return jsonify({"status": "success", "data": songs}), 200


@app.route('/api/playlist/<chart_name>', methods=['GET'])
def get_playlist(chart_name):
    current_week = datetime.date.today().strftime("%Y-W%V")
    cache_key = f"{chart_name}_{current_week}"
    if cache_key in PLAYLIST_CACHE:
        return jsonify(PLAYLIST_CACHE[cache_key]), 200
    try:
        chart = billboard.ChartData(chart_name)
        songs = []
        for song in chart:
            songs.append({"rank": song.rank, "title": song.title, "artist": song.artist, "last_week": getattr(
                song, 'lastPos', None), "peak": getattr(song, 'peakPos', None), "weeks": getattr(song, 'weeks', None)})
        response_data = {"status": "success", "playlist_name": chart.title,
                         "date": f"Săptămâna {current_week.split('W')[1]}, {current_week.split('-')[0]}", "total_songs": len(songs), "songs": songs}
        PLAYLIST_CACHE[cache_key] = response_data
        return jsonify(response_data), 200
    except Exception:
        return jsonify({"error": "Nu am putut incarca playlistul."}), 500


@app.route('/api/lyrics', methods=['POST'])
def api_lyrics():
    data = request.json
    try:
        res = requests.get(
            f"https://lrclib.net/api/get?track_name={data.get('title', '')}&artist_name={data.get('artist', '')}")
        if res.status_code == 200:
            return jsonify({"status": "success", "data": res.json()}), 200
        search_res = requests.get(
            f"https://lrclib.net/api/search?q={data.get('title', '')} {data.get('artist', '')}")
        if search_res.status_code == 200 and len(search_res.json()) > 0:
            return jsonify({"status": "success", "data": search_res.json()[0]}), 200
        return jsonify({"status": "not_found"}), 404
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route('/api/delete_local', methods=['POST'])
def delete_local():
    title_hint = normalize_text(request.json.get('title', ''))
    for filename in os.listdir(DOWNLOADS_DIR):
        if title_hint in normalize_text(filename) and len(title_hint) > 2:
            try:
                os.remove(os.path.join(DOWNLOADS_DIR, filename))
                return jsonify({"status": "success"}), 200
            except:
                pass
    return jsonify({"status": "not_found"}), 404


@app.route('/api/home', methods=['GET'])
def api_home():
    categories = [
        {"id": "hot-100", "title": "Billboard Hot 100",
            "thumbnail": "https://images.unsplash.com/photo-1614613535308-eb5fbd3d2c17?w=500&q=80"},
        {"id": "romania-songs", "title": "Top România",
            "thumbnail": "https://images.unsplash.com/photo-1599839619722-39751411ea63?w=500&q=80"},
        {"id": "billboard-global-200", "title": "Global 200",
            "thumbnail": "https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=500&q=80"},
        {"id": "pop-songs", "title": "Pop",
            "thumbnail": "https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=500&q=80"},
        {"id": "country-songs", "title": "Country",
            "thumbnail": "https://images.unsplash.com/photo-1594908900066-3f47337549d8?w=500&q=80"},
        {"id": "rock-songs", "title": "Rock",
            "thumbnail": "https://images.unsplash.com/photo-1498038432885-c6f3f1b912ee?w=500&q=80"},
        {"id": "r-b-hip-hop-songs", "title": "R&B/Hip-Hop",
            "thumbnail": "https://images.unsplash.com/photo-1508700115892-45ecd05ae2ad?w=500&q=80"},
        {"id": "latin-songs", "title": "Latin",
            "thumbnail": "https://images.unsplash.com/photo-1506157786151-b8491531f063?w=500&q=80"},
        {"id": "dance-electronic-songs", "title": "Dance & Electronic",
            "thumbnail": "https://images.unsplash.com/photo-1470225620780-dba8ba36b745?w=500&q=80"},
        {"id": "hot-rap-songs", "title": "Rap",
            "thumbnail": "https://images.unsplash.com/photo-1550184658-ff6132a71714?w=500&q=80"},
        {"id": "uk-singles", "title": "UK Top 100",
            "thumbnail": "https://images.unsplash.com/photo-1485686531765-ba63b07845a7?w=500&q=80"},
        {"id": "south-korea-songs", "title": "K-Pop",
            "thumbnail": "https://images.unsplash.com/photo-1614680376408-81e91ffe3db7?w=500&q=80"}
    ]
    return jsonify({"status": "success", "categories": categories}), 200


@app.route('/api/signup', methods=['POST'])
def signup():
    data = request.json
    try:
        res = supabase.auth.sign_up(
            {"email": data.get('email'), "password": data.get('password')})
        return jsonify({"status": "success", "user": res.user.id}), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 400


@app.route('/api/login', methods=['POST'])
def login():
    data = request.json
    try:
        res = supabase.auth.sign_in_with_password(
            {"email": data.get('email'), "password": data.get('password')})
        return jsonify({"status": "success", "user": res.user.id}), 200
    except Exception:
        return jsonify({"error": "Email sau parolă incorectă."}), 400


@app.route('/api/stream', methods=['POST'])
def api_stream():
    video_url = request.json.get('url')
    if not video_url:
        return jsonify({"error": "Lipsă URL"}), 400
    ydl_opts = {
        'format': 'bestaudio/best', 'quiet': True,
        'cookiefile': COOKIES_PATH if os.path.exists(COOKIES_PATH) else None,
        'extractor_args': {'youtube': {'player_client': ['android']}},
        'nocheckcertificate': True,
        'socket_timeout': 5
    }
    try:
        with yt_dlp.YoutubeDL(ydl_opts) as ydl:
            info = ydl.extract_info(video_url, download=False)

            view_count = info.get('view_count')
            upload_date = info.get('upload_date')
            formatted_date = None
            if upload_date and len(upload_date) == 8:
                formatted_date = f"{upload_date[6:8]}.{upload_date[4:6]}.{upload_date[0:4]}"

            return jsonify({
                "status": "success",
                "stream_url": info['url'],
                "view_count": view_count,
                "upload_date": formatted_date
            }), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route('/api/session', methods=['GET', 'POST'])
def manage_session():
    if request.method == 'POST':
        with open(SESSION_FILE, 'w') as f:
            json.dump({"user_id": request.json.get("user_id")}, f)
        return jsonify({"status": "success"})
    else:
        if os.path.exists(SESSION_FILE):
            with open(SESSION_FILE, 'r') as f:
                return jsonify({"status": "success", "user_id": json.load(f).get("user_id")})
        return jsonify({"status": "not_found"})


@app.route('/api/artist_info', methods=['POST'])
def get_artist_info():
    artist = request.json.get('artist')
    if not artist:
        return jsonify({"error": "Lipsa artist"}), 400
    try:
        url = f"http://ws.audioscrobbler.com/2.0/?method=artist.getinfo&artist={artist}&api_key={LASTFM_API_KEY}&format=json"
        res = requests.get(url, timeout=5).json()
        if 'artist' in res:
            listeners = res['artist'].get('stats', {}).get('listeners', '0')
            bio_html = res['artist'].get('bio', {}).get('summary', '')
            bio = re.sub(r'<[^>]+>', '', bio_html).strip()
            bio = bio.split("Read more on Last.fm")[0].strip()
            if not bio:
                bio = "Nu există informații disponibile despre acest artist."
            return jsonify({"status": "success", "listeners": listeners, "bio": bio}), 200
        else:
            return jsonify({"error": "Artistul nu a fost găsit."}), 404
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route('/api/logout', methods=['POST'])
def logout():
    if os.path.exists(SESSION_FILE):
        os.remove(SESSION_FILE)
    return jsonify({"status": "success"})


@app.route('/')
def serve_index():
    return send_from_directory(app.static_folder, 'index.html')


@app.route('/<path:path>')
def serve_static_files(path):
    if os.path.exists(os.path.join(app.static_folder, path)):
        return send_from_directory(app.static_folder, path)
    return send_from_directory(app.static_folder, 'index.html')


if __name__ == "__main__":
    app.run(port=5000, debug=True)

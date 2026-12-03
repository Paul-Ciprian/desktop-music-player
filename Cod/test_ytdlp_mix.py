import yt_dlp
import json

ydl_opts = {'extract_flat': True, 'quiet': True}
video_id = "dQw4w9WgXcQ"
mix_url = f"https://www.youtube.com/watch?v={video_id}&list=RD{video_id}"

with yt_dlp.YoutubeDL(ydl_opts) as ydl:
    info = ydl.extract_info(mix_url, download=False)
    entries = info.get('entries', [])
    for e in entries[:5]:
        print(e.get('title'), e.get('uploader'))

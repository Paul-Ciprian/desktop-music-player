import os
import sys
import threading
import time
import webview
from pathlib import Path
from backend import app

def start_server():
    import logging
    log = logging.getLogger('werkzeug')
    log.setLevel(logging.ERROR)
    app.run(port=5000, debug=False, use_reloader=False)

if __name__ == '__main__':
    # 1. Pornește backend-ul în fundal
    server_thread = threading.Thread(target=start_server)
    server_thread.daemon = True
    server_thread.start()
    time.sleep(1)

    # 2. Găsește calea corectă
    if getattr(sys, 'frozen', False):
        current_dir = os.path.dirname(sys.executable)
    else:
        current_dir = os.path.dirname(os.path.abspath(__file__))

    index_path = os.path.join(current_dir, 'build', 'index.html')
    
    # 3. Transformă calea într-un URI nativ care elimină problema spațiilor din nume
    file_url = Path(index_path).as_uri()

    # 4. Deschide fereastra
    window = webview.create_window(
        'Music Hub',
        url='http://127.0.0.1:5000/',
        width=1280,
        height=800,
        background_color='#121212'
    )
    webview.start()
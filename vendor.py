from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import requests
assets={
 'vendor/maplibre-gl.js':'https://cdn.jsdelivr.net/npm/maplibre-gl@5.12.0/dist/maplibre-gl.js',
 'vendor/maplibre-gl.css':'https://cdn.jsdelivr.net/npm/maplibre-gl@5.12.0/dist/maplibre-gl.css',
 'vendor/maplibre-LICENSE.txt':'https://cdn.jsdelivr.net/npm/maplibre-gl@5.12.0/LICENSE.txt',
 'vendor/georgian.woff2':'https://cdn.jsdelivr.net/npm/@fontsource/noto-sans-georgian@5.2.8/files/noto-sans-georgian-georgian-600-normal.woff2',
}
def get(entry):
 dest,url=entry
 r=requests.get(url,timeout=15)
 r.raise_for_status()
 Path('dist',dest).write_bytes(r.content)
 print(dest,len(r.content))
with ThreadPoolExecutor() as pool:
 for entry in pool.map(get,assets.items()): pass

import argparse
import json
from math import asin, cos, radians, sin, sqrt
from pathlib import Path
from urllib.request import urlopen

parser = argparse.ArgumentParser()
parser.add_argument('--boundary', type=Path)
parser.add_argument('--area', type=Path)
args = parser.parse_args()

def read(path, url):
    if path:
        return json.loads(path.read_bytes())['elements']
    with urlopen(url, timeout=30) as response:
        return json.load(response)['elements']

api = 'https://api.openstreetmap.org/api/0.6/'
boundary = read(args.boundary, api+'relation/2027332/full.json')
area = read(args.area, api+'map.json?bbox=46.185,41.794,46.325,41.930')

def lookup(data, kind):
    return {item['id']: item for item in data if item['type'] == kind}

def coordinates(node):
    return [node['lon'], node['lat']]

def signed_area(ring):
    return sum(a[0]*b[1]-b[0]*a[1] for a,b in zip(ring,ring[1:]))

def feature(kind, coords):
    return {'type': 'Feature', 'properties': {}, 'geometry': {'type': kind, 'coordinates': coords}}

bnode, bway = lookup(boundary, 'node'), lookup(boundary, 'way')
relation = lookup(boundary, 'relation')[2027332]
outer = [bway[m['ref']]['nodes'] for m in relation['members'] if m['role'] == 'outer']
ring = outer.pop()[:]
while ring[0] != ring[-1]:
    for index, part in enumerate(outer):
        if ring[-1] == part[0] or ring[-1] == part[-1]:
            chain = outer.pop(index)
            if ring[-1] == chain[-1]:
                chain = chain[::-1]
            ring.extend(chain[1:])
            break
    else:
        raise ValueError('Administrative boundary is not closed')
assert not outer
ring = [coordinates(bnode[node]) for node in ring]
if signed_area(ring) < 0:
    ring.reverse()

anode, away = lookup(area, 'node'), lookup(area, 'way')
relation = lookup(area,'relation')[10543219]
route = []
for member in relation['members']:
    part = away[member['ref']]['nodes'][:]
    if route and route[-1] == part[-1]:
        part.reverse()
    if route and route[-1] != part[0]:
        raise ValueError('Trail geometry is not continuous')
    route.extend(part[1:] if route else part)
route = [coordinates(anode[node]) for node in route]

def length(a, b):
    a_lon, a_lat, b_lon, b_lat = map(radians, (*a,*b))
    x = sin((b_lat-a_lat)/2)**2 + cos(a_lat)*cos(b_lat)*sin((b_lon-a_lon)/2)**2
    return 12742*asin(sqrt(x))

falls = coordinates(anode[4415921197])
assert length(route[-1],falls) < .02
x,y = zip(*ring)
data = {
    'boundary': feature('Polygon',[ring]),
    'mask': feature('Polygon',[[[44,40],[48,40],[48,44],[44,44],[44,40]],ring[::-1]]),
    'bounds': [[min(x),min(y)],[max(x),max(y)]],
    'trail': feature('LineString',route),
    'trailLengthKm': round(sum(length(a,b) for a,b in zip(route,route[1:])),1),
    'falls': falls,
    'town': coordinates(anode[8771928327])
}
Path(__file__).with_name('dist').joinpath('region.json').write_text(json.dumps(data,separators=(',',':')),encoding='utf8')
print(f"{len(ring)} boundary points, {len(route)} trail points, {data['trailLengthKm']} km one way")

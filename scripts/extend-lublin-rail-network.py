"""Extend the original graph at shared OpenStreetMap vertices.

Inputs: original rail-network.json, relation 318953 with member nodes,
directory of OSM API 0.6 railway map extracts, and the output filename.
"""
import collections
import json
import pathlib
import sys

base, relation, tile_dir, output = map(pathlib.Path, sys.argv[1:])
network = json.loads(base.read_text(encoding="utf-8"))
data = json.loads(relation.read_text(encoding="utf-8"))
tiles = [json.loads(file.read_text(encoding="utf-8")) for file in
         sorted([*tile_dir.glob("tile-*.json"), *tile_dir.glob("warsaw-*.json"),
                 *tile_dir.glob("line7-turnouts-*.json"), tile_dir / "chelm-check.json"])]
nodes = {}
ways = {}
for dataset in [data, *tiles]:
    for item in dataset["elements"]:
        if item["type"] == "node":
            nodes[item["id"]] = item
        if item["type"] != "way":
            continue
        tags = item.get("tags", {})
        if tags.get("railway") == "rail":
            ways[item["id"]] = item["nodes"]
adj = collections.defaultdict(set)
for way in ways.values():
    for a, b in zip(way, way[1:]):
        if a != b and a in nodes and b in nodes:
            adj[a].add(b)
            adj[b].add(a)

def coord(node):
    item = nodes[node]
    return round(item["lat"], 6), round(item["lon"], 6)

old_points = {tuple(p) for _, _, geometry in network["edges"] for p in geometry}
ties = {node for node in adj if coord(node) in old_points}
reachable = set(ties)
pending = list(ties)
while pending:
    for node in adj[pending.pop()]:
        if node not in reachable:
            reachable.add(node)
            pending.append(node)
assert len(ties) >= 2 and {9337353909, 9334560264} <= reachable, "Missing OSM connection"

ids = {tuple(point): index for index, point in enumerate(network["nodes"])}
def graph_node(point):
    if point not in ids:
        ids[point] = len(network["nodes"])
        network["nodes"].append(point)
    return ids[point]

join_points = {coord(node) for node in ties}
old_edges = network["edges"]
output_edges = []
for a, b, points in old_edges:
    start = 0
    for i, point in enumerate(points[1:-1], 1):
        if tuple(point) in join_points:
            terminal = graph_node(tuple(point))
            output_edges.append([a, terminal, points[start:i+1]])
            a, start = terminal, i
    output_edges.append([a, b, points[start:]])

junctions = ties | {n for n in reachable if len(adj[n]) != 2}
visited = set()
for start in sorted(junctions):
    for nxt in sorted(adj[start]):
        key = tuple(sorted((start, nxt)))
        if key in visited:
            continue
        path = [start, nxt]
        visited.add(key)
        while path[-1] not in junctions:
            prev, last = path[-2:]
            other = next(iter(adj[last] - {prev}))
            visited.add(tuple(sorted((last, other))))
            path.append(other)
        if path[-1] != start:
            geometry = [coord(n) for n in path]
            a, b = graph_node(geometry[0]), graph_node(geometry[-1])
            if a != b:
                output_edges.append([a, b, geometry])
network["edges"] = output_edges
network["source"]["extensions"] = [
    {"name": "Warszawa - Lublin - Chelm", "relation": "https://www.openstreetmap.org/relation/318953"},
    {"name": "Warszawa and Lublin Zemborzyce connections", "source": "OpenStreetMap API 0.6 railway ways"}
]
output.write_text(json.dumps(network, ensure_ascii=False, separators=(",", ":"))+"\n", encoding="utf-8")

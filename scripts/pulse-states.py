"""Build the private US state index from the DB-IP City Lite CSV archive."""
import csv
import gzip
import hashlib
import ipaddress
import pathlib
import re
import struct
import sys

root = pathlib.Path(__file__).resolve().parents[1] / "examples/day-20-pulse"
codes = {name: code for code, name in re.findall(r'([A-Z]{2}):\s*\[\s*"([^"]+)"', (root / "web/states.js").read_text())}
assert len(codes) == 51
digest = hashlib.sha1()
ranges = {4: bytearray(), 6: bytearray()}
previous = {}
seen = set()
with gzip.open(sys.argv[1]) as source:
    for line in source:
        digest.update(line)
        if b",US," not in line:
            continue
        start, end, _, country, state, *_ = next(csv.reader([line.decode()]))
        if country != "US" or state not in codes:
            continue
        a, b = ipaddress.ip_address(start), ipaddress.ip_address(end)
        family = a.version
        assert family == b.version and a <= b
        code = codes[state].encode()
        seen.add(state)
        block = ranges[family]
        last, old = previous.get(family, (-2, None))
        assert int(a) > last
        if int(a) == last + 1 and old == code:
            del block[-len(a.packed)-2:]
        else:
            block.extend(a.packed + code)
        block.extend((int(b)+1).to_bytes(len(b.packed), "big") + b"--")
        previous[family] = int(b), code
if digest.hexdigest() != "34c215775b442c5e292d0fcf30444ba6aa3b9046" or len(seen) != 51:
    raise ValueError(f"Check DB-IP release checksum and state coverage: {codes.keys()-seen}")

# Keep only a compact prefix directory and independently compressed blocks.
directory = bytearray()
payload = bytearray()
for family, size in [(4, 4), (6, 16)]:
    stride = size + 2
    data = ranges[family]
    step = 512 * stride
    for offset in range(0, len(data), step):
        directory.extend(data[offset:offset+size] + struct.pack(">I",len(payload)))
        payload.extend(gzip.compress(bytes(data[offset:offset+step]), compresslevel=6, mtime=0))
    if family == 4:
        split = len(directory)
index = struct.pack(">II",split,len(directory)) + directory + payload
(root / "lib/us-states.bin").write_bytes(index)
print(len(directory), len(index))

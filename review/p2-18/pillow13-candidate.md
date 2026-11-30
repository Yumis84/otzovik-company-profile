# Review-only dependency upgrade candidate
Base publisher ba7f396ea24f0d2c561a2f5dfda6670349e5d292. No runtime changes authorized.
Official metadata https://pypi.org/pypi/pillow/13.0.0/json: Python >=3.11, no listed vulnerabilities at retrieval (not a guarantee).
CPython 3.12 Windows x64: Pillow==13.0.0 --hash=sha256:ff3fe9eb621fbb9db4c4be33ab946f6bac5f98ab50ca8d3260503653656c961b
CPython 3.12 Linux x86_64 glibc >=2.27: Pillow==13.0.0 --hash=sha256:42d63be3af4f9b951b199b0a9d23365d37ab14687e6d77b74940432c8515c4ca
Both wheels not yanked. Actual download/install NOT RUN. Supersede 12.1.1 pins only after review.
Exact proposed media edit: replace both `Image.open(io.BytesIO(raw))` occurrences with `Image.open(io.BytesIO(raw), formats=[FORMATS[ext]])`. Retain size, frame, format and verify checks. Require separate no-secret decoder process with bounded timeout and OS isolation; environment stripping alone is insufficient. Test valid JPEG/PNG/WebP, mismatched extension, unsupported format, multi-frame, malformed and oversized input, timeout and no registration on failure. No exploit payloads or real credentials. Independent review and owner GO before execution.

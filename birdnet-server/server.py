import hmac
import os
import re
import struct
import subprocess
import tempfile
import threading
import json
import urllib.error
import urllib.parse
import urllib.request

from birdnetlib import Recording
from birdnetlib.analyzer import Analyzer
from birdnetlib.species import SpeciesList
from fastapi import FastAPI, Form, Header, HTTPException, Request, Response, UploadFile

# The longest clip the app records is 60 s of 16 kHz mono 16-bit audio, about 1.9 MB.
MAX_BODY_BYTES = 10 * 1024 * 1024


class LimitBody:
    """Answers 413 before FastAPI parses (and spools to disk) an oversized body."""

    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            return await self.app(scope, receive, send)

        declared = dict(scope["headers"]).get(b"content-length", b"")
        too_large = declared.isdigit() and int(declared) > MAX_BODY_BYTES
        body = bytearray()
        more = True
        while more and not too_large:
            message = await receive()
            if message["type"] == "http.disconnect":
                return
            body += message.get("body", b"")
            more = message.get("more_body", False)
            too_large = len(body) > MAX_BODY_BYTES

        if too_large:
            await send({"type": "http.response.start", "status": 413, "headers": [(b"content-length", b"0")]})
            await send({"type": "http.response.body", "body": b""})
            return

        pending = [{"type": "http.request", "body": bytes(body), "more_body": False}]

        async def replay():
            return pending.pop() if pending else await receive()

        await self.app(scope, replay, send)


app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
app.add_middleware(LimitBody)
analyzer = Analyzer()
# The area model (which species are likely where, by week). One interpreter, which is not thread safe.
species_list = SpeciesList()
species_lock = threading.Lock()
# Lowest probability listed by /species.
SPECIES_THRESHOLD = 0.01

API_KEY = os.environ.get("BIRDNET_API_KEY")


def require_api_key(given):
    # Fails closed: with no key configured, nothing is allowed.
    if not API_KEY or not hmac.compare_digest((given or "").encode(), API_KEY.encode()):
        raise HTTPException(status_code=401, detail="Unauthorized")

# Fixed detection floor used for birdnetlib — intentionally low so all
# candidates reach the client, which applies the user's display threshold.
# The client's min_conf setting is NOT forwarded to birdnetlib.
BIRDNET_FLOOR = 0.1

DEFAULT_WEEK_48 = -1
DEFAULT_SENSITIVITY = 1.0
DEFAULT_OVERLAP = 0.0
DEFAULT_RETURN_ALL_DETECTIONS = False


# A plain def: FastAPI runs it in a thread, so the model does not block /analyze.
@app.get("/species")
def species(lat: float, lon: float, week: int, x_api_key: str = Header(None)):
    require_api_key(x_api_key)
    if not (-90 <= lat <= 90 and -180 <= lon <= 180 and 1 <= week <= 48):
        raise HTTPException(status_code=400, detail="lat, lon or week out of range")
    with species_lock:
        found = species_list.return_list(lat=lat, lon=lon, week_48=week, threshold=SPECIES_THRESHOLD)
    return [[s["scientific_name"], s["common_name"], float(s["threshold"])] for s in found]


# The only iNaturalist calls the relay makes.
INAT_BASE = "https://api.inaturalist.org/v1"
INAT_PATHS = re.compile(r"taxa(/\d+)?|observations|places/nearby")


# iNaturalist rejects the Cloudflare Worker's shared addresses, so it asks through this server.
# A plain def: FastAPI runs it in a thread, so a slow answer does not block /analyze.
@app.get("/inat/{path:path}")
def inat(path: str, request: Request, x_api_key: str = Header(None)):
    require_api_key(x_api_key)
    if not INAT_PATHS.fullmatch(path):
        raise HTTPException(status_code=404, detail="Not found")

    upstream = urllib.request.Request(
        f"{INAT_BASE}/{path}?{urllib.parse.urlencode(request.query_params.multi_items())}",
        headers={"User-Agent": request.headers.get("user-agent", "BirdieEven/1.0"), "Accept": "application/json"},
    )
    try:
        with urllib.request.urlopen(upstream, timeout=7) as answer:
            return Response(answer.read(), answer.status, media_type="application/json")
    except urllib.error.HTTPError as exc:
        return Response(status_code=exc.code)
    except OSError:
        raise HTTPException(status_code=502, detail="iNaturalist unreachable")


def pcm_to_wav(pcm_bytes: bytes, sample_rate=16000, channels=1, bit_depth=16) -> bytes:
    byte_rate = sample_rate * channels * bit_depth // 8
    block_align = channels * bit_depth // 8
    data_size = len(pcm_bytes)
    header = struct.pack(
        "<4sI4s4sIHHIIHH4sI",
        b"RIFF",
        36 + data_size,
        b"WAVE",
        b"fmt ",
        16,
        1,
        channels,
        sample_rate,
        byte_rate,
        block_align,
        bit_depth,
        b"data",
        data_size,
    )
    return header + pcm_bytes


def parse_float(value, default=None):
    if value is None:
        return default
    try:
        return float(value)
    except (TypeError, ValueError):
        return default


def parse_int(value, default=None):
    if value is None:
        return default
    try:
        return int(value)
    except (TypeError, ValueError):
        return default


def parse_bool(value, default=False):
    if isinstance(value, bool):
        return value
    if value is None:
        return default
    if isinstance(value, str):
        lowered = value.strip().lower()
        if lowered in {"true", "1", "yes", "on"}:
            return True
        if lowered in {"false", "0", "no", "off"}:
            return False
    return default


@app.post("/analyze")
async def analyze(file: UploadFile, settings: str = Form(""), x_api_key: str = Header(None)):
    require_api_key(x_api_key)

    raw = await file.read()
    try:
        parsed_settings = json.loads(settings) if settings else {}
        if not isinstance(parsed_settings, dict):
            raise ValueError("settings must be a JSON object")
    except (json.JSONDecodeError, ValueError) as exc:
        raise HTTPException(status_code=400, detail=f"Invalid settings payload: {exc}")

    # If client sends raw PCM (no RIFF header), wrap it in a 16 kHz WAV.
    if raw[:4] != b"RIFF":
        raw = pcm_to_wav(raw)

    tmp_in = None
    tmp_48k = None
    try:
        with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as f:
            f.write(raw)
            tmp_in = f.name

        tmp_48k = tmp_in.replace(".wav", "_48k.wav")

        # Resample to 48 kHz — birdnetlib requires this sample rate.
        result = subprocess.run(
            ["ffmpeg", "-y", "-i", tmp_in, "-ar", "48000", tmp_48k],
            capture_output=True,
            timeout=30,
        )
        if result.returncode != 0:
            raise RuntimeError(f"ffmpeg failed: {result.stderr.decode()}")

        lat = parse_float(parsed_settings.get("lat"))
        lon = parse_float(parsed_settings.get("lon"))
        recording_kwargs = {
            "week_48": parse_int(parsed_settings.get("week_48"), DEFAULT_WEEK_48),
            "min_conf": BIRDNET_FLOOR,
            "sensitivity": parse_float(parsed_settings.get("sensitivity"), DEFAULT_SENSITIVITY),
            "overlap": parse_float(parsed_settings.get("overlap"), DEFAULT_OVERLAP),
            "return_all_detections": parse_bool(
                parsed_settings.get("return_all_detections"), DEFAULT_RETURN_ALL_DETECTIONS
            ),
        }
        if lat is not None and lon is not None:
            recording_kwargs["lat"] = lat
            recording_kwargs["lon"] = lon

        recording = Recording(
            analyzer,
            tmp_48k,
            **recording_kwargs,
        )
        recording.analyze()
        return {"detections": recording.detections}
    finally:
        if tmp_in and os.path.exists(tmp_in):
            os.unlink(tmp_in)
        if tmp_48k and os.path.exists(tmp_48k):
            os.unlink(tmp_48k)

"""Vercel serverless function — proxies chat messages to n8n webhook."""

import json
import os
from urllib.parse import urlencode
from urllib.request import Request, urlopen
from urllib.error import HTTPError, URLError

N8N_WEBHOOK_URL = os.environ.get("N8N_WEBHOOK_URL", "")


def handler(request):
    # CORS preflight
    if request.method == "OPTIONS":
        return _response("", 204, {"Allow": "POST, OPTIONS"})

    if request.method != "POST":
        return _response(json.dumps({"error": "Method not allowed"}), 405)

    # Parse request body
    try:
        body = json.loads(request.body)
    except (json.JSONDecodeError, TypeError):
        body = {}

    message = (body.get("message") or "").strip()
    if not message:
        return _response(json.dumps({"error": "No message provided"}), 400)

    if not N8N_WEBHOOK_URL:
        return _response(
            json.dumps({"message": "Webhook not configured. Set N8N_WEBHOOK_URL environment variable."}),
            503,
        )

    # Call n8n webhook (GET with chatInput query param)
    url = N8N_WEBHOOK_URL + "?" + urlencode({"chatInput": message})
    req = Request(url, method="GET")

    try:
        with urlopen(req, timeout=30) as resp:
            raw = resp.read().decode("utf-8")
    except HTTPError as e:
        return _response(
            json.dumps({"message": f"n8n returned an error (HTTP {e.code})."}), 502
        )
    except (URLError, TimeoutError):
        return _response(
            json.dumps({"message": "Could not connect to n8n. Is it running?"}), 502
        )

    # Parse n8n response
    try:
        data = json.loads(raw)
    except json.JSONDecodeError:
        data = {"message": raw}

    # Handle array responses
    if isinstance(data, list):
        if data and isinstance(data[0], dict):
            data = data[0]
        else:
            data = {"message": raw}

    # Normalise response key to "message"
    if not data.get("message"):
        for key in ("response", "output", "text", "reply", "answer", "content"):
            if key in data and data[key]:
                data["message"] = data.pop(key)
                break

    # Fallback: use raw text
    if not data.get("message"):
        stripped = raw.strip()
        if stripped:
            data["message"] = stripped

    return _response(json.dumps(data), 200)


def _response(body, status=200, extra_headers=None):
    headers = {
        "Content-Type": "application/json",
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "POST, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type",
    }
    if extra_headers:
        headers.update(extra_headers)

    class Response:
        def __init__(self, body, status_code, headers):
            self.body = body
            self.status_code = status_code
            self.headers = headers

    return Response(body, status, headers)

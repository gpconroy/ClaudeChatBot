import os

from flask import Flask, request, jsonify, send_from_directory
import requests as http_requests

app = Flask(__name__, static_folder=".", static_url_path="")

N8N_WEBHOOK_URL = os.environ.get("N8N_WEBHOOK_URL", "")
PORT = int(os.environ.get("PORT", 5000))


@app.route("/")
def index():
    return send_from_directory(".", "index.html")


@app.route("/api/chat", methods=["POST"])
def chat():
    body = request.get_json(silent=True) or {}
    message = body.get("message", "").strip()

    if not message:
        return jsonify({"error": "No message provided"}), 400

    if not N8N_WEBHOOK_URL:
        return jsonify({"message": "Webhook not configured. Set N8N_WEBHOOK_URL environment variable."}), 503

    try:
        resp = http_requests.get(
            N8N_WEBHOOK_URL,
            params={"chatInput": message},
            timeout=30,
        )
        resp.raise_for_status()
    except http_requests.ConnectionError:
        return jsonify({"message": "Could not connect to n8n. Is it running?"}), 502
    except http_requests.Timeout:
        return jsonify({"message": "n8n request timed out."}), 504
    except http_requests.HTTPError as e:
        return (
            jsonify({"message": f"n8n returned an error (HTTP {e.response.status_code})."}),
            502,
        )

    # Log the raw response for debugging
    print(f"[n8n] Status: {resp.status_code}, Body: {resp.text[:500]}")

    # Try to parse JSON; fall back to wrapping raw text
    try:
        data = resp.json()
    except ValueError:
        data = {"message": resp.text}

    # Handle list responses (n8n sometimes returns an array)
    if isinstance(data, list):
        if len(data) > 0 and isinstance(data[0], dict):
            data = data[0]
        else:
            data = {"message": resp.text}

    # Normalise the response key the frontend expects
    if "message" not in data or not data.get("message"):
        for key in ("response", "output", "text", "reply", "answer", "content"):
            if key in data and data[key]:
                data["message"] = data.pop(key)
                break

    # If still no message, use the full response text as fallback
    if not data.get("message"):
        raw = resp.text.strip()
        if raw:
            data["message"] = raw

    return jsonify(data)


if __name__ == "__main__":
    print(f"Serving on http://localhost:{PORT}")
    if N8N_WEBHOOK_URL:
        print(f"Proxying chat to {N8N_WEBHOOK_URL}")
    else:
        print("N8N_WEBHOOK_URL not set — chat will return a 503 until configured")
    app.run(host="0.0.0.0", port=PORT, debug=True)

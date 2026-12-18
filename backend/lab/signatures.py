import hashlib
import hmac
import time


def sign_payload(secret: str, event_id: str, timestamp: str, body: bytes) -> str:
    message = f"{event_id}.{timestamp}.".encode() + body
    return hmac.new(secret.encode(), message, hashlib.sha256).hexdigest()


def verify_signature(
    secret: str, event_id: str, timestamp: str, body: bytes, signature: str
) -> bool:
    try:
        if abs(time.time() - int(timestamp)) > 300:
            return False
    except (ValueError, TypeError):
        return False
    return hmac.compare_digest(sign_payload(secret, event_id, timestamp, body), signature)

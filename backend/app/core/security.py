import base64
import hashlib
import hmac
import json
import os
import time
from typing import Any, Callable, Dict, List, Optional

from fastapi import Depends, HTTPException, Request, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.core.config import JWT_EXPIRY_HOURS, JWT_SECRET

security_scheme = HTTPBearer(auto_error=False)

ROLE_PERMISSIONS: Dict[str, List[str]] = {
    "collector": [
        "read:all",
        "review:hypothesis",
        "simulate:what_if",
        "propose:intervention",
        "approve:intervention",
        "observe:intervention",
        "ingest:csv",
        "read:audit",
    ],
    "dept_officer": [
        "read:all",
        "review:hypothesis",
        "simulate:what_if",
        "propose:intervention",
        "observe:intervention",
        "ingest:csv",
    ],
    "field_engineer": [
        "read:all",
        "observe:intervention",
        "feedback:intervention",
    ],
    "analyst": [
        "read:all",
        "simulate:what_if",
        "run:investigator",
    ],
    "auditor": [
        "read:all",
        "read:audit",
    ],
}


def hash_password(password: str, salt: Optional[str] = None) -> str:
    salt_bytes = bytes.fromhex(salt) if salt else os.urandom(16)
    dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt_bytes, 120_000)
    return f"pbkdf2_sha256${salt_bytes.hex()}${dk.hex()}"


def verify_password(password: str, stored_hash: str) -> bool:
    try:
        algo, salt_hex, expected_hex = stored_hash.split("$")
        if algo != "pbkdf2_sha256":
            return False
        computed = hash_password(password, salt=salt_hex)
        return hmac.compare_digest(computed, stored_hash)
    except Exception:
        return False


def _b64url_encode(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def _b64url_decode(data: str) -> bytes:
    padding = "=" * (-len(data) % 4)
    return base64.urlsafe_b64decode(data + padding)


def create_access_token(payload: Dict[str, Any], expires_hours: int = JWT_EXPIRY_HOURS) -> str:
    header = {"alg": "HS256", "typ": "JWT"}
    now = int(time.time())
    body = {**payload, "iat": now, "exp": now + expires_hours * 3600}
    h_enc = _b64url_encode(json.dumps(header, separators=(",", ":")).encode("utf-8"))
    b_enc = _b64url_encode(json.dumps(body, separators=(",", ":")).encode("utf-8"))
    signing_input = f"{h_enc}.{b_enc}".encode("ascii")
    sig = hmac.new(JWT_SECRET.encode("utf-8"), signing_input, hashlib.sha256).digest()
    return f"{h_enc}.{b_enc}.{_b64url_encode(sig)}"


def decode_access_token(token: str) -> Dict[str, Any]:
    try:
        parts = token.split(".")
        if len(parts) != 3:
            raise ValueError("Malformed token")
        h_enc, b_enc, s_enc = parts
        signing_input = f"{h_enc}.{b_enc}".encode("ascii")
        expected_sig = hmac.new(JWT_SECRET.encode("utf-8"), signing_input, hashlib.sha256).digest()
        actual_sig = _b64url_decode(s_enc)
        if not hmac.compare_digest(expected_sig, actual_sig):
            raise ValueError("Invalid token signature")
        payload = json.loads(_b64url_decode(b_enc).decode("utf-8"))
        if int(payload.get("exp", 0)) < int(time.time()):
            raise ValueError("Token expired")
        return payload
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=f"Invalid or expired authentication token: {exc}",
        )


def get_current_user(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(security_scheme),
) -> Dict[str, Any]:
    if not credentials or not credentials.credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required. Sign in via /api/v1/auth/login.",
        )
    payload = decode_access_token(credentials.credentials)
    sub = payload.get("sub")
    if not isinstance(sub, str) or not sub:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid authentication token: missing subject.",
        )
    role = payload.get("role", "analyst")
    return {
        "username": sub,
        "full_name": payload.get("full_name", sub),
        "role": role,
        "department_code": payload.get("department_code"),
        "district_code": payload.get("district_code"),
        "permissions": ROLE_PERMISSIONS.get(role, []),
    }


def get_optional_user(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(security_scheme),
) -> Dict[str, Any]:
    if credentials and credentials.credentials:
        return get_current_user(credentials)
    # Read-only demo viewer fallback for unauthenticated public-safe aggregate GETs
    return {
        "username": "demo_viewer",
        "full_name": "Read-Only Demo Viewer",
        "role": "analyst",
        "department_code": None,
        "district_code": "BPL",
        "permissions": ["read:all"],
    }


def require_roles(allowed_roles: List[str]) -> Callable:
    def _checker(user: Dict[str, Any] = Depends(get_current_user)) -> Dict[str, Any]:
        if user["role"] not in allowed_roles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=(
                    f"Role '{user['role']}' is not authorized for this action. "
                    f"Required roles: {', '.join(allowed_roles)}."
                ),
            )
        return user

    return _checker


def get_client_ip(request: Request) -> str:
    return request.client.host if request.client else "127.0.0.1"

import re
from typing import Tuple

# Patterns targeting Indian citizen PII in Hindi & English grievance text
PHONE_RE = re.compile(r"(?<!\d)(?:\+91[\s-]?)?[6-9]\d{9}(?!\d)")
AADHAAR_RE = re.compile(r"(?<!\d)\d{4}[\s-]?\d{4}[\s-]?\d{4}(?!\d)")
EMAIL_RE = re.compile(r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b")
EN_NAME_PREFIX_RE = re.compile(
    r"\b(?:Mr\.|Mrs\.|Ms\.|Shri|Smt\.|Citizen\s+|Name\s*:\s*|Complainant\s*:\s*)\s*([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)"
)
HI_NAME_PREFIX_RE = re.compile(
    r"(?:(?:श्री|श्रीमती)\s+|नाम\s*[:\-]\s*)([^\s,।]+(?:\s+[^\s,।]+)?)"
)


def redact_pii(text: str) -> Tuple[str, int]:
    """Redact citizen phone numbers, Aadhaar-like IDs, emails, and prefixed names.

    Returns (redacted_text, redaction_count).
    """
    if not text:
        return "", 0

    count = 0

    def _sub(pattern: re.Pattern, replacement: str, s: str) -> str:
        nonlocal count
        s_new, n = pattern.subn(replacement, s)
        count += n
        return s_new

    out = text
    out = _sub(EMAIL_RE, "[REDACTED_EMAIL]", out)
    out = _sub(AADHAAR_RE, "[REDACTED_GOV_ID]", out)
    out = _sub(PHONE_RE, "[REDACTED_PHONE]", out)
    out = _sub(EN_NAME_PREFIX_RE, "[REDACTED_PERSON]", out)
    out = _sub(HI_NAME_PREFIX_RE, "[REDACTED_PERSON]", out)
    return out, count

"""Modular multilingual (Hindi Devanagari + English) text embedding engine.

Architecture:
- If `sentence-transformers` is installed and enabled via CIVIC_PULSE_USE_TRANSFORMERS=1,
  uses `paraphrase-multilingual-MiniLM-L12-v2` (~420MB).
- By default (optimized for a normal Windows laptop with limited RAM/disk), uses a
  bilingual civic concept normalizer + pure-NumPy word/bigram TF-IDF + Truncated SVD
  semantic projection (<30 MB RAM, <0.15s runtime, zero heavy ML dependencies).
"""

import math
import os
import re
import unicodedata
from collections import Counter
from typing import Dict, List, Tuple

import numpy as np

BILINGUAL_CONCEPT_MAP = {
    "पानी": "water supply",
    "नल": "water tap pipeline",
    "टंकी": "overhead tank water",
    "बोरवेल": "borewell pump water",
    "पंप": "booster pump motor",
    "प्रेशर": "low water pressure",
    "सप्लाई": "supply irregular",
    "pani": "water supply",
    "tanker": "water tanker backup",
    "बिजली": "electricity power outage",
    "वोल्टेज": "voltage fluctuation feeder",
    "कटौती": "power outage trip",
    "ट्रांसफार्मर": "transformer overload",
    "bijli": "electricity power outage",
    "राशन": "pds ration food",
    "गेहूं": "ration grain stockout",
    "चावल": "ration grain stockout",
    "बायोमेट्रिक": "pos biometric authentication",
    "नर्स": "nurse staff shortage phc",
    "डॉक्टर": "doctor staff shortage phc",
    "स्वास्थ्य": "health clinic phc",
    "मरीज": "patient clinic delay",
    "मरम्मत": "repair maintenance",
    "अनियमित": "irregular",
    "खराब": "failed breakdown",
}

TOKEN_RE = re.compile(r"(?u)\b\w+\b")


def normalize_bilingual_text(text: str) -> str:
    norm = unicodedata.normalize("NFKC", text or "").lower()
    norm = re.sub(r"\[redacted_[a-z_]+\]", " ", norm)
    bridge_tokens: List[str] = []
    for src, target in BILINGUAL_CONCEPT_MAP.items():
        if src in norm:
            bridge_tokens.append(target)
    if bridge_tokens:
        norm = f"{norm} {' '.join(bridge_tokens)}"
    return norm


def _tokenize(text: str) -> List[str]:
    words = TOKEN_RE.findall(text)
    bigrams = [f"{words[i]}_{words[i+1]}" for i in range(len(words) - 1)]
    return words + bigrams


class MultilingualEmbedder:
    def __init__(self) -> None:
        self.backend_name = "numpy_tfidf_svd_bilingual_lightweight"
        self._st_model = None
        if os.getenv("CIVIC_PULSE_USE_TRANSFORMERS", "0") == "1":
            try:
                from sentence_transformers import SentenceTransformer

                self._st_model = SentenceTransformer("paraphrase-multilingual-MiniLM-L12-v2")
                self.backend_name = "sentence_transformers_multilingual_minilm"
            except Exception:
                self._st_model = None

    def encode(self, texts: List[str]) -> Tuple[np.ndarray, str]:
        if not texts:
            return np.zeros((0, 8), dtype=np.float32), self.backend_name

        if self._st_model is not None:
            vecs = self._st_model.encode(texts, normalize_embeddings=True)
            return np.asarray(vecs, dtype=np.float32), self.backend_name

        tokenized = [_tokenize(normalize_bilingual_text(t)) for t in texts]
        n_docs = len(tokenized)
        df: Counter = Counter()
        for toks in tokenized:
            df.update(set(toks))

        # Cap vocabulary at top 800 terms for speed and low memory
        vocab_terms = [term for term, _ in df.most_common(800)]
        vocab: Dict[str, int] = {t: i for i, t in enumerate(vocab_terms)}
        n_vocab = max(1, len(vocab))

        tfidf = np.zeros((n_docs, n_vocab), dtype=np.float64)
        for row_idx, toks in enumerate(tokenized):
            if not toks:
                continue
            tf = Counter(toks)
            for term, cnt in tf.items():
                col = vocab.get(term)
                if col is not None:
                    idf = math.log((1.0 + n_docs) / (1.0 + df[term])) + 1.0
                    tfidf[row_idx, col] = (1.0 + math.log(cnt)) * idf

        # Compact Truncated SVD semantic projection via pure NumPy
        n_comp = min(20, n_docs, n_vocab)
        if n_docs >= 3 and n_vocab >= 3 and n_comp >= 2:
            u, s, _vt = np.linalg.svd(tfidf, full_matrices=False)
            dense = u[:, :n_comp] * s[:n_comp]
        else:
            dense = tfidf

        norms = np.linalg.norm(dense, axis=1, keepdims=True)
        norms = np.where(norms == 0.0, 1.0, norms)
        return (dense / norms).astype(np.float32), self.backend_name


embedder = MultilingualEmbedder()

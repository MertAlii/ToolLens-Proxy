"""Canonical text normalization for evasion-resistant security inspection."""

from __future__ import annotations

import re
import unicodedata

# ANSI/VT escape sequences: CSI, OSC, DCS/PM/APC, 2-byte ESC, and C1 CSI.
_ANSI_RE = re.compile(
    r"(?:"
    r"\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)"
    r"|\x1b\[[0-?]*[ -/]*[@-~]"
    r"|\x1b[PX^_][^\x1b]*\x1b\\"
    r"|\x1b[@-Z\\-_]"
    r"|\x9b[0-?]*[ -/]*[@-~]"
    r")"
)

# Zero-width, invisible formatting, BiDi Trojan Source controls, and Unicode Tag block.
_INVISIBLE_CHARS = (
    "\u00ad"  # Soft hyphen
    "\u034f"  # Combining grapheme joiner
    "\u061c"  # Arabic letter mark
    "\u180e"  # Mongolian vowel separator
    "\u200b"  # Zero-width space
    "\u200c"  # Zero-width non-joiner
    "\u200d"  # Zero-width joiner
    "\u200e"  # Left-to-right mark
    "\u200f"  # Right-to-left mark
    "\u202a\u202b\u202c\u202d\u202e"  # BiDi embeddings/overrides (LRE..RLO)
    "\u2060"  # Word joiner
    "\u2061\u2062\u2063\u2064"  # Invisible math operators
    "\u2066\u2067\u2068\u2069"  # BiDi isolates (LRI..PDI)
    "\ufeff"  # Zero-width no-break space / BOM
)

_INVISIBLE_RE = re.compile(
    "["
    + re.escape(_INVISIBLE_CHARS)
    + r"\ufe00-\ufe0f"
    + r"\U000e0000-\U000e007f"
    + r"\U000e0100-\U000e01ef"
    + "]"
)

# Cyrillic and Greek confusable characters folded to ASCII Latin equivalents.
_HOMOGLYPH_MAP: dict[str, str] = {
    # Cyrillic uppercase
    "А": "A",
    "В": "B",
    "Е": "E",
    "Ё": "E",
    "Ѕ": "S",
    "І": "I",
    "Ї": "I",
    "Ј": "J",
    "К": "K",
    "М": "M",
    "Н": "H",
    "О": "O",
    "Р": "P",
    "С": "C",
    "Т": "T",
    "У": "Y",
    "Х": "X",
    "Ү": "Y",
    "Һ": "H",
    "Ғ": "F",
    "Ԛ": "Q",
    "Ԝ": "W",
    "Ӏ": "I",
    # Cyrillic lowercase
    "а": "a",
    "в": "b",
    "е": "e",
    "ё": "e",
    "ѕ": "s",
    "і": "i",
    "ї": "i",
    "ј": "j",
    "к": "k",
    "м": "m",
    "н": "h",
    "о": "o",
    "р": "p",
    "с": "c",
    "т": "t",
    "у": "y",
    "х": "x",
    "ү": "y",
    "һ": "h",
    "ғ": "f",
    "ԁ": "d",
    "ԛ": "q",
    "ԝ": "w",
    "ӏ": "l",
    # Greek uppercase
    "Α": "A",
    "Β": "B",
    "Ε": "E",
    "Ζ": "Z",
    "Η": "H",
    "Ι": "I",
    "Κ": "K",
    "Μ": "M",
    "Ν": "N",
    "Ο": "O",
    "Ρ": "P",
    "Σ": "S",
    "Τ": "T",
    "Υ": "Y",
    "Χ": "X",
    "Ϲ": "C",
    # Greek lowercase
    "α": "a",
    "β": "b",
    "ε": "e",
    "ζ": "z",
    "η": "n",
    "ι": "i",
    "κ": "k",
    "μ": "u",
    "ν": "v",
    "ο": "o",
    "ρ": "p",
    "τ": "t",
    "υ": "u",
    "χ": "x",
    "ϲ": "c",
    "ϳ": "j",
}

_HOMOGLYPH_TABLE = str.maketrans(_HOMOGLYPH_MAP)


def canonicalize_text(text: str) -> str:
    """Normalize untrusted text into a canonical form for rule matching.

    Strips ANSI escape sequences, zero-width characters, BiDi controls, and
    Unicode Tag characters (U+E0000..U+E007F), applies NFKC normalization,
    and folds Cyrillic/Greek homoglyphs to ASCII Latin equivalents.
    """
    if not text:
        return ""
    cleaned = _ANSI_RE.sub("", text)
    cleaned = _INVISIBLE_RE.sub("", cleaned)
    cleaned = unicodedata.normalize("NFKC", cleaned)
    cleaned = _INVISIBLE_RE.sub("", cleaned)
    return cleaned.translate(_HOMOGLYPH_TABLE)

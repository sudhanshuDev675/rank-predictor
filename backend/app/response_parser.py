"""Config-driven official response sheet and answer key parser with SSRF-safe URL fetching."""

from __future__ import annotations

import csv
import io
import ipaddress
import json
import re
import socket
import urllib.error
import urllib.parse
import urllib.request
from dataclasses import dataclass
from html.parser import HTMLParser
from typing import Any

from ml_pipeline.config_loader import ExamBlueprintConfig, SubjectConfig

MAX_REMOTE_BYTES = 6 * 1024 * 1024  # 6 MB safety limit
FETCH_TIMEOUT_SECONDS = 12
MAX_REDIRECT_HOPS = 4

_ROMAN_MAP = {"i": "1", "ii": "2", "iii": "3", "iv": "4", "v": "5"}
_UNATTEMPTED_TOKENS = {"", "-", "--", "---", "na", "n/a", "none", "null", "unattempted", "not answered", "skipped"}
_DROPPED_TOKENS = {"drop", "dropped", "bonus", "all", "cancelled", "canceled"}


@dataclass
class ParsedQuestionItem:
    question_id: str
    section: str
    chosen: str
    correct: str
    status_hint: str = ""
    correct_marks: float | None = None
    incorrect_marks: float | None = None


class ResponseParseError(ValueError):
    """Raised when response sheet content or remote URL cannot be parsed safely."""


def _validate_public_hostname(hostname: str, port: int) -> None:
    if not hostname:
        raise ResponseParseError("URL is missing a valid hostname.")
    lower = hostname.lower()
    if lower in {"localhost", "localhost.localdomain"} or lower.endswith(".local"):
        raise ResponseParseError("Local or internal hostnames are not permitted.")

    try:
        addr_infos = socket.getaddrinfo(hostname, port, type=socket.SOCK_STREAM)
    except socket.gaierror as exc:
        raise ResponseParseError(f"Could not resolve URL hostname '{hostname}'.") from exc

    if not addr_infos:
        raise ResponseParseError(f"No network addresses resolved for '{hostname}'.")

    for info in addr_infos:
        raw_ip = info[4][0].split("%", 1)[0]
        ip_obj = ipaddress.ip_address(raw_ip)
        if (
            ip_obj.is_private
            or ip_obj.is_loopback
            or ip_obj.is_link_local
            or ip_obj.is_multicast
            or ip_obj.is_reserved
            or ip_obj.is_unspecified
            or not ip_obj.is_global
        ):
            raise ResponseParseError("URL resolves to a non-public IP address and was blocked for safety.")


def _validate_url(raw_url: str) -> urllib.parse.ParseResult:
    cleaned = raw_url.strip()
    parsed = urllib.parse.urlparse(cleaned)
    if parsed.scheme.lower() not in {"http", "https"}:
        raise ResponseParseError("Only http:// and https:// URLs are supported.")
    if parsed.username or parsed.password:
        raise ResponseParseError("URLs containing embedded credentials are not supported.")
    port = parsed.port or (443 if parsed.scheme.lower() == "https" else 80)
    _validate_public_hostname(parsed.hostname or "", port)
    return parsed


class _NoRedirectHandler(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):  # type: ignore[override]
        return None


def fetch_remote_text(url: str) -> tuple[str, str]:
    """Fetch HTML/CSV/JSON/TXT response sheet from a public URL with SSRF protection."""
    current_url = url.strip()
    opener = urllib.request.build_opener(_NoRedirectHandler())

    for _ in range(MAX_REDIRECT_HOPS + 1):
        _validate_url(current_url)
        req = urllib.request.Request(
            current_url,
            headers={
                "User-Agent": (
                    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
                    "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36"
                ),
                "Accept": "text/html,application/xhtml+xml,text/csv,application/json,text/plain;q=0.9,*/*;q=0.8",
            },
        )
        try:
            with opener.open(req, timeout=FETCH_TIMEOUT_SECONDS) as resp:
                content_type = (resp.headers.get("Content-Type") or "").lower()
                raw_bytes = resp.read(MAX_REMOTE_BYTES + 1)
                if len(raw_bytes) > MAX_REMOTE_BYTES:
                    raise ResponseParseError("Remote response sheet exceeds the 6 MB size limit.")
                if any(bad in content_type for bad in ("application/pdf", "image/", "audio/", "video/", "application/zip")):
                    raise ResponseParseError(
                        f"URL returned '{content_type}'. Save or export the sheet as HTML, CSV, JSON, or text."
                    )
                charset = resp.headers.get_content_charset() or "utf-8"
                text = raw_bytes.decode(charset, errors="replace")
                return text, content_type
        except urllib.error.HTTPError as exc:
            if exc.code in {301, 302, 303, 307, 308}:
                location = exc.headers.get("Location")
                if not location:
                    raise ResponseParseError(f"URL returned redirect ({exc.code}) without Location header.") from exc
                current_url = urllib.parse.urljoin(current_url, location)
                continue
            raise ResponseParseError(
                f"Unable to fetch URL (HTTP {exc.code}). If the portal requires login or blocks bots, save the page as .html and drag-and-drop the file."
            ) from exc
        except urllib.error.URLError as exc:
            raise ResponseParseError(f"Could not connect to URL: {exc.reason}") from exc

    raise ResponseParseError("Too many redirects while fetching URL.")


def _clean_text(value: Any) -> str:
    if value is None:
        return ""
    return re.sub(r"\s+", " ", str(value)).strip()


def _normalize_qid(raw: str, fallback_idx: int) -> str:
    cleaned = _clean_text(raw)
    if not cleaned:
        return f"Q{fallback_idx}"
    m = re.search(r"(\d{1,12})$", cleaned)
    if re.fullmatch(r"(?:q(?:uestion)?\s*[-#:.]?\s*)?\d+", cleaned, flags=re.IGNORECASE) and m:
        return f"Q{int(m.group(1))}"
    return cleaned


def _normalize_answer_token(raw: str, strip_option_text: bool = True) -> str:
    cleaned = _clean_text(raw)
    if not cleaned:
        return ""
    low = cleaned.lower()
    if low in _UNATTEMPTED_TOKENS or "not answered" in low or "not attempted" in low:
        return ""
    if low in _DROPPED_TOKENS or "dropped" in low or "bonus" in low:
        return "DROP"

    # Strip leading "Option " or "Choice "
    stripped = re.sub(r"^(?:option|opt|choice|ans(?:wer)?)\s*[:.-]?\s*", "", cleaned, flags=re.IGNORECASE).strip()
    if not stripped:
        return ""

    # Multiple-select style ("1, 3" or "A,C")
    if "," in stripped and all(
        re.fullmatch(r"[A-Za-z0-9]{1,3}", part.strip()) for part in stripped.split(",") if part.strip()
    ):
        parts = sorted({part.strip().upper() for part in stripped.split(",") if part.strip()})
        return ",".join(parts)

    # Leading numbered/lettered option text like "2. Photosynthesis..." or "(B) Value"
    if strip_option_text:
        m = re.match(r"^\(?([A-Da-d1-9])\)?[.)\]:\s]+(.+)$", stripped)
        if m:
            return m.group(1).upper()

    # Pure bracketed option "(B)" -> "B"
    m_single = re.fullmatch(r"\(?([A-Za-z0-9])\)?\.?", stripped)
    if m_single:
        return m_single.group(1).upper()

    # Numeric answer normalization (e.g., "42.0" == "42")
    try:
        num = float(stripped)
        if abs(num - round(num)) < 1e-6:
            return str(int(round(num)))
        return f"{num:.4f}".rstrip("0").rstrip(".")
    except ValueError:
        pass

    return stripped.upper()


def _answers_match(chosen: str, correct: str) -> bool:
    if not chosen or not correct:
        return False
    if chosen == correct:
        return True
    # Allow equivalent numeric representations
    try:
        return abs(float(chosen) - float(correct)) < 1e-4
    except ValueError:
        return False


class _StructuredHtmlExtractor(HTMLParser):
    """Extracts Digialm/NTA HTML text tokens while marking rightAns / correct-tick elements."""

    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.lines: list[str] = []
        self._buf: list[str] = []
        self._skip_depth = 0
        self._right_depth = 0
        self._section_depth = 0
        self._block_tags = {
            "div", "p", "tr", "li", "h1", "h2", "h3", "h4", "h5", "h6", "section", "header", "br", "hr",
        }

    def _flush(self) -> None:
        text = _clean_text("".join(self._buf))
        self._buf.clear()
        if text:
            self.lines.append(text)

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        low_tag = tag.lower()
        if low_tag in {"script", "style", "noscript", "svg"}:
            self._skip_depth += 1
            return
        if self._skip_depth > 0:
            return

        attr_map = {k.lower(): (v or "") for k, v in attrs}
        cls = attr_map.get("class", "").lower()

        if low_tag in self._block_tags or low_tag == "td":
            self._flush()

        is_right = "rightans" in cls or "correctans" in cls
        if is_right:
            self._right_depth += 1
            self._buf.append("__RIGHT_ANS__ ")

        if "section-lbl" in cls or "sectiontitle" in cls:
            self._section_depth += 1
            self._buf.append("__SECTION__ ")

        if low_tag == "img":
            src = (attr_map.get("src", "") + " " + attr_map.get("alt", "")).lower()
            if any(tok in src for tok in ("right", "tick", "correct")):
                self._buf.append("__RIGHT_ANS__ ")

    def handle_endtag(self, tag: str) -> None:
        low_tag = tag.lower()
        if low_tag in {"script", "style", "noscript", "svg"}:
            if self._skip_depth > 0:
                self._skip_depth -= 1
            return
        if self._skip_depth > 0:
            return
        if low_tag in self._block_tags or low_tag == "td":
            self._flush()
        if self._right_depth > 0 and low_tag in {"td", "div", "span", "p", "li"}:
            self._right_depth -= 1
        if self._section_depth > 0 and low_tag in {"div", "span", "h1", "h2", "h3", "p"}:
            self._section_depth -= 1

    def handle_data(self, data: str) -> None:
        if self._skip_depth == 0:
            self._buf.append(data)


def _extract_html_lines(html_text: str) -> list[str]:
    parser = _StructuredHtmlExtractor()
    parser.feed(html_text)
    parser.close()
    parser._flush()
    return parser.lines


def _extract_json_questions(payload: Any) -> list[ParsedQuestionItem]:
    if isinstance(payload, dict):
        for key in ("questions", "responses", "items", "answers", "data"):
            if key in payload and isinstance(payload[key], (list, dict)):
                return _extract_json_questions(payload[key])
        # Key-value dict {"Q1": "A", "Q2": "B"} or {"1": {"chosen": "A", "correct": "B"}}
        items: list[ParsedQuestionItem] = []
        for idx, (k, v) in enumerate(payload.items(), start=1):
            if isinstance(v, dict):
                chosen = _clean_text(
                    v.get("chosen")
                    or v.get("your_answer")
                    or v.get("given")
                    or v.get("selected")
                    or v.get("response")
                    or ""
                )
                correct = _clean_text(
                    v.get("correct")
                    or v.get("answer")
                    or v.get("key")
                    or v.get("correct_answer")
                    or v.get("correct_option")
                    or ""
                )
                section = _clean_text(v.get("section") or v.get("subject") or v.get("part") or "")
                items.append(
                    ParsedQuestionItem(
                        question_id=_normalize_qid(k, idx),
                        section=section,
                        chosen=chosen,
                        correct=correct,
                        correct_marks=_to_opt_float(v.get("correct_marks") or v.get("marks")),
                        incorrect_marks=_to_opt_float(v.get("incorrect_marks") or v.get("negative_marks")),
                    )
                )
            elif isinstance(v, (str, int, float)) and len(str(v)) <= 32:
                items.append(
                    ParsedQuestionItem(
                        question_id=_normalize_qid(str(k), idx),
                        section="",
                        chosen="",
                        correct=_clean_text(v),
                    )
                )
        return items

    if isinstance(payload, list):
        items = []
        for idx, row in enumerate(payload, start=1):
            if not isinstance(row, dict):
                continue
            qid = _clean_text(
                row.get("question_id")
                or row.get("qid")
                or row.get("q_no")
                or row.get("qno")
                or row.get("id")
                or idx
            )
            chosen = _clean_text(
                row.get("chosen")
                or row.get("chosen_option")
                or row.get("your_answer")
                or row.get("given")
                or row.get("given_answer")
                or row.get("selected")
                or row.get("response")
                or ""
            )
            correct = _clean_text(
                row.get("correct")
                or row.get("correct_option")
                or row.get("correct_answer")
                or row.get("answer")
                or row.get("key")
                or ""
            )
            section = _clean_text(
                row.get("section") or row.get("subject") or row.get("part") or ""
            )
            if not chosen and not correct:
                continue
            items.append(
                ParsedQuestionItem(
                    question_id=_normalize_qid(qid, idx),
                    section=section,
                    chosen=chosen,
                    correct=correct,
                    status_hint=_clean_text(row.get("status") or ""),
                    correct_marks=_to_opt_float(row.get("correct_marks") or row.get("marks")),
                    incorrect_marks=_to_opt_float(row.get("incorrect_marks") or row.get("negative_marks")),
                )
            )
        return items

    return []


def _to_opt_float(val: Any) -> float | None:
    if val is None or val == "":
        return None
    try:
        return float(val)
    except (TypeError, ValueError):
        return None


def _pick_col(headers: dict[str, str], candidates: tuple[str, ...]) -> str | None:
    for cand in candidates:
        if cand in headers:
            return headers[cand]
    for norm_key, orig_key in headers.items():
        if any(cand in norm_key for cand in candidates):
            return orig_key
    return None


def _extract_csv_questions(text: str) -> list[ParsedQuestionItem]:
    lines = [ln for ln in text.splitlines() if ln.strip() and not ln.strip().startswith("#")]
    if len(lines) < 2:
        return []
    sample = "\n".join(lines[:10])
    delimiter = "\t" if sample.count("\t") > sample.count(",") else ","
    if delimiter not in lines[0]:
        return []

    reader = csv.DictReader(io.StringIO("\n".join(lines)), delimiter=delimiter)
    if not reader.fieldnames:
        return []

    headers = {re.sub(r"[^a-z0-9]+", "_", col.strip().lower()).strip("_"): col for col in reader.fieldnames if col}
    qid_col = _pick_col(headers, ("question_id", "qid", "q_no", "qno", "question_no", "question", "id"))
    sec_col = _pick_col(headers, ("section", "subject", "part", "topic", "paper"))
    chosen_col = _pick_col(headers, ("chosen_option", "chosen", "your_answer", "given_answer", "given", "selected", "response", "marked"))
    correct_col = _pick_col(headers, ("correct_option", "correct_answer", "correct", "official_key", "answer_key", "key", "answer"))
    status_col = _pick_col(headers, ("status", "result", "verdict"))
    pos_col = _pick_col(headers, ("correct_marks", "positive_marks", "marks", "max_marks"))
    neg_col = _pick_col(headers, ("incorrect_marks", "negative_marks", "penalty"))

    if not chosen_col and not correct_col:
        return []

    items: list[ParsedQuestionItem] = []
    for idx, row in enumerate(reader, start=1):
        chosen = _clean_text(row.get(chosen_col, "")) if chosen_col else ""
        correct = _clean_text(row.get(correct_col, "")) if correct_col else ""
        section = _clean_text(row.get(sec_col, "")) if sec_col else ""
        qid_raw = _clean_text(row.get(qid_col, "")) if qid_col else str(idx)
        status_hint = _clean_text(row.get(status_col, "")) if status_col else ""
        if not qid_raw and not chosen and not correct:
            continue
        items.append(
            ParsedQuestionItem(
                question_id=_normalize_qid(qid_raw, idx),
                section=section,
                chosen=chosen,
                correct=correct,
                status_hint=status_hint,
                correct_marks=_to_opt_float(row.get(pos_col)) if pos_col else None,
                incorrect_marks=_to_opt_float(row.get(neg_col)) if neg_col else None,
            )
        )
    return items


def _extract_lines_questions(lines: list[str]) -> list[ParsedQuestionItem]:
    """Parse Digialm/NTA block lines or plain text Q&A lines into ParsedQuestionItems."""
    items: list[ParsedQuestionItem] = []
    current_section = ""
    pending: ParsedQuestionItem | None = None

    def flush_pending() -> None:
        nonlocal pending
        if pending is not None and (pending.chosen or pending.correct or pending.status_hint):
            items.append(pending)
        pending = None

    # First check structured line-by-line format e.g. "Q1 [Physics]: Chosen A, Correct B" or "Physics | Q1 | A | B"
    inline_hits: list[ParsedQuestionItem] = []
    for idx, line in enumerate(lines, start=1):
        clean = line.strip()
        if not clean:
            continue

        sec_hdr = re.match(r"^(?:__SECTION__\s*)?(?:Section|Part|Subject)\s*[:\-]\s*(.+)$", clean, flags=re.IGNORECASE)
        if sec_hdr and "chosen" not in clean.lower() and "correct" not in clean.lower():
            current_section = _clean_text(sec_hdr.group(1))
            continue

        # Pipe separated: "Physics | Q1 | Chosen: 2 | Correct: 2" or "Physics | Q1 | A | B"
        if "|" in clean and clean.count("|") >= 2:
            parts = [_clean_text(p) for p in clean.split("|")]
            if len(parts) >= 3:
                sec_part, q_part, c_part = parts[0], parts[1], parts[2]
                k_part = parts[3] if len(parts) >= 4 else ""
                if re.search(r"(?:^q|\d)", q_part, flags=re.IGNORECASE):
                    c_val = re.sub(r"^(?:chosen|given|your|selected|marked)\s*[:=\-]?\s*", "", c_part, flags=re.IGNORECASE)
                    k_val = re.sub(r"^(?:correct|key|answer|ans)\s*[:=\-]?\s*", "", k_part, flags=re.IGNORECASE)
                    inline_hits.append(
                        ParsedQuestionItem(
                            question_id=_normalize_qid(q_part, idx),
                            section=sec_part or current_section,
                            chosen=c_val,
                            correct=k_val,
                        )
                    )
                    continue

        # Inline pattern: "Q1 (Physics): Chosen 2, Correct 1" or "Q1. Chosen: A | Correct: B"
        m_inline = re.match(
            r"^(?:Q(?:uestion)?\s*[-#.]?\s*)?(\d+|[A-Za-z0-9_-]{3,20})\s*(?:[\[(]([^\]\)]+)[\])])?\s*[:.\-]?\s*"
            r"(?:Chosen|Given|Your|Selected|Marked|Response)\s*[:=\-]?\s*([^\s,;]+)\s*[,;|]?\s*"
            r"(?:Correct|Key|Official|Ans(?:wer)?)\s*[:=\-]?\s*([^\s,;]+)?",
            clean,
            flags=re.IGNORECASE,
        )
        if m_inline:
            inline_hits.append(
                ParsedQuestionItem(
                    question_id=_normalize_qid(m_inline.group(1), idx),
                    section=_clean_text(m_inline.group(2) or current_section),
                    chosen=_clean_text(m_inline.group(3)),
                    correct=_clean_text(m_inline.group(4) or ""),
                )
            )

    if len(inline_hits) >= 2:
        return inline_hits

    # Next: Digialm / NTA HTML multi-line block extraction
    current_section = ""
    q_counter = 0
    for idx, raw_line in enumerate(lines):
        clean = raw_line.strip()
        if not clean:
            continue

        if clean.startswith("__SECTION__"):
            sec_txt = _clean_text(clean.replace("__SECTION__", "", 1))
            sec_txt = re.sub(r"^(?:Section|Part|Subject)\s*[:\-]\s*", "", sec_txt, flags=re.IGNORECASE)
            if sec_txt:
                current_section = sec_txt
            continue

        m_sec = re.match(r"^(?:Section|Part)\s*[:\-]\s*(.+)$", clean, flags=re.IGNORECASE)
        if m_sec and len(m_sec.group(1)) <= 64:
            current_section = _clean_text(m_sec.group(1))
            continue

        # Detect start of a new question block ("Q.1", "Q. 12", "Question ID : 123456")
        m_qno = re.match(r"^Q\.?\s*(\d{1,4})\b(?:\s|$)", clean)
        m_qid = re.match(r"^Question\s*ID\s*[:\-]?\s*([A-Za-z0-9_-]{2,24})", clean, flags=re.IGNORECASE)
        if m_qno:
            flush_pending()
            q_counter += 1
            pending = ParsedQuestionItem(
                question_id=f"Q{int(m_qno.group(1))}",
                section=current_section,
                chosen="",
                correct="",
            )
            continue

        if m_qid:
            qid_val = _normalize_qid(m_qid.group(1), q_counter + 1)
            if pending is not None and not pending.chosen and not pending.correct:
                # Attach official Question ID to current Q.<num> block
                pending.question_id = qid_val
            else:
                flush_pending()
                q_counter += 1
                pending = ParsedQuestionItem(
                    question_id=qid_val,
                    section=current_section,
                    chosen="",
                    correct="",
                )
            continue

        if pending is None:
            continue

        if "__RIGHT_ANS__" in clean:
            ans_txt = _clean_text(clean.replace("__RIGHT_ANS__", "", 1))
            if ans_txt:
                pending.correct = ans_txt
            continue

        # Pair-style table lines: label in current line, value either inline or on the next line
        next_line = lines[idx + 1].strip() if idx + 1 < len(lines) else ""
        if re.match(r"^Chosen\s*Option\s*[:\-]?$", clean, flags=re.IGNORECASE):
            if next_line and not next_line.startswith("__"):
                pending.chosen = next_line
            continue
        m_chosen = re.match(r"^(?:Chosen\s*Option|Given\s*Answer|Selected\s*Option|Your\s*Answer)\s*[:\-]\s*(.+)$", clean, flags=re.IGNORECASE)
        if m_chosen:
            pending.chosen = _clean_text(m_chosen.group(1))
            continue

        if re.match(r"^Given\s*Answer\s*[:\-]?$", clean, flags=re.IGNORECASE):
            if next_line and not next_line.startswith("__"):
                pending.chosen = next_line
            continue

        m_corr = re.match(r"^(?:Correct\s*Option|Correct\s*Answer|Right\s*Answer|Official\s*Answer)\s*[:\-]\s*(.+)$", clean, flags=re.IGNORECASE)
        if m_corr:
            pending.correct = _clean_text(m_corr.group(1))
            continue

        m_status = re.match(r"^Status\s*[:\-]\s*(.+)$", clean, flags=re.IGNORECASE)
        if m_status:
            pending.status_hint = _clean_text(m_status.group(1))
            continue

    flush_pending()
    if items:
        return items

    # Last fallback: key-only or "Q1: A" lines (useful when pasting answer keys or quick response lists)
    fallback_items: list[ParsedQuestionItem] = []
    for idx, line in enumerate(lines, start=1):
        clean = line.strip()
        m_pair = re.match(
            r"^(?:Q(?:uestion)?\s*[-#.]?\s*)?(\d+|[A-Za-z0-9_-]{3,20})(?:\s*[:=\-,]\s*|\s+)([A-Da-d0-9.,\-]+|DROP|BONUS|--)$",
            clean,
            flags=re.IGNORECASE,
        )
        if m_pair:
            fallback_items.append(
                ParsedQuestionItem(
                    question_id=_normalize_qid(m_pair.group(1), idx),
                    section="",
                    chosen="",
                    correct=_clean_text(m_pair.group(2)),
                )
            )
    return fallback_items


def _looks_like_csv_header(first_line: str) -> bool:
    if not first_line or any(ch in first_line for ch in (":", "|", "=", "[", "]")):
        return False
    sep = "\t" if "\t" in first_line else ","
    if sep not in first_line:
        return False
    cells = [c.strip().strip('"').strip("'") for c in first_line.split(sep)]
    return len(cells) >= 2 and all(0 < len(c) <= 32 for c in cells)


def parse_raw_payload(text: str, filename: str | None = None, content_type: str = "") -> tuple[list[ParsedQuestionItem], str, str]:
    """Detect format (json/csv/html/text) and extract raw parsed question items."""
    stripped = text.lstrip()
    fname = (filename or "").lower()
    non_empty_lines = [ln for ln in text.splitlines() if ln.strip() and not ln.strip().startswith("#")]
    first_line = non_empty_lines[0] if non_empty_lines else ""

    # Reject obvious binary PDF header
    if stripped.startswith("%PDF-"):
        raise ResponseParseError(
            "PDF binary upload detected. Export/save the response sheet page as HTML, CSV, JSON, or TXT and drop it here."
        )

    # 1. JSON
    if fname.endswith(".json") or "json" in content_type or (stripped.startswith("{") or stripped.startswith("[")):
        try:
            data = json.loads(text)
            items = _extract_json_questions(data)
            if items:
                return items, "json", ""
        except json.JSONDecodeError:
            if fname.endswith(".json"):
                raise ResponseParseError("Uploaded .json file is not valid JSON.")

    # 2. CSV / TSV (only when explicit CSV/TSV or header row actually resembles table columns)
    if fname.endswith((".csv", ".tsv")) or "csv" in content_type or _looks_like_csv_header(first_line):
        items = _extract_csv_questions(text)
        if items:
            return items, "csv", ""

    # 3. HTML (Digialm / NTA / web export)
    if fname.endswith((".html", ".htm")) or "html" in content_type or re.search(r"<html|<table|<div|<body", stripped[:1200], flags=re.IGNORECASE):
        lines = _extract_html_lines(text)
        items = _extract_lines_questions(lines)
        plain_meta = " ".join(lines[:40])
        if items:
            return items, "html", plain_meta
        raise ResponseParseError(
            "Found HTML content, but could not locate question/option blocks (`Question ID`, `Chosen Option`, `Correct Option`, or answer table)."
        )

    # 4. Plain text
    lines = text.splitlines()
    items = _extract_lines_questions(lines)
    if items:
        return items, "text", " ".join(lines[:20])

    raise ResponseParseError(
        "Could not parse question/answer entries. Supported inputs: official HTML response sheet, CSV/JSON table, or `Section | Q1 | Chosen | Correct` text."
    )


def _merge_answer_key(
    responses: list[ParsedQuestionItem],
    key_items: list[ParsedQuestionItem],
) -> list[ParsedQuestionItem]:
    key_by_qid: dict[str, ParsedQuestionItem] = {}
    for idx, k in enumerate(key_items, start=1):
        ans = k.correct or k.chosen
        if ans:
            key_by_qid[_normalize_qid(k.question_id, idx).lower()] = ParsedQuestionItem(
                question_id=_normalize_qid(k.question_id, idx),
                section=k.section,
                chosen="",
                correct=ans,
                correct_marks=k.correct_marks,
                incorrect_marks=k.incorrect_marks,
            )

    merged: list[ParsedQuestionItem] = []
    for idx, item in enumerate(responses, start=1):
        qid_norm = _normalize_qid(item.question_id, idx)
        # If responses only came in with `correct` populated (single-file key list without chosen), treat as `chosen` when merging!
        chosen_val = item.chosen
        correct_val = item.correct
        k_match = key_by_qid.get(qid_norm.lower())
        if k_match is not None:
            if not chosen_val and correct_val:
                chosen_val = correct_val
            correct_val = k_match.correct
            section = item.section or k_match.section
            pos = item.correct_marks if item.correct_marks is not None else k_match.correct_marks
            neg = item.incorrect_marks if item.incorrect_marks is not None else k_match.incorrect_marks
        else:
            section = item.section
            pos = item.correct_marks
            neg = item.incorrect_marks
        merged.append(
            ParsedQuestionItem(
                question_id=qid_norm,
                section=section,
                chosen=chosen_val,
                correct=correct_val,
                status_hint=item.status_hint,
                correct_marks=pos,
                incorrect_marks=neg,
            )
        )
    return merged


def _tokenize(text: str) -> set[str]:
    raw_tokens = re.findall(r"[a-z0-9]+", text.lower())
    out: set[str] = set()
    for tok in raw_tokens:
        if len(tok) <= 1 and tok not in {"1", "2", "3", "4"}:
            continue
        out.add(_ROMAN_MAP.get(tok, tok))
    return out


def _subject_aliases(subj: SubjectConfig) -> set[str]:
    tokens = _tokenize(subj.label) | _tokenize(subj.id)
    # Generate compact initials (e.g. "General Aptitude" -> "ga", "Legal Reasoning" -> "lr")
    words = [w for w in re.findall(r"[a-zA-Z]+", subj.label) if w.lower() not in {"and", "of", "the"}]
    if len(words) >= 2:
        tokens.add("".join(w[0].lower() for w in words))
    return tokens


def _match_subject_id(section_label: str, subjects: list[SubjectConfig]) -> str | None:
    if not section_label.strip():
        return None
    sec_norm = re.sub(r"[^a-z0-9]+", " ", section_label.lower()).strip()
    sec_tokens = _tokenize(section_label)

    best_id: str | None = None
    best_score = 0.0
    for subj in subjects:
        subj_id_norm = subj.id.replace("_", " ").lower()
        subj_lbl_norm = re.sub(r"[^a-z0-9]+", " ", subj.label.lower()).strip()

        if sec_norm == subj_id_norm or sec_norm == subj_lbl_norm:
            return subj.id
        if subj_id_norm in sec_norm or sec_norm in subj_lbl_norm:
            score = 10.0 + len(sec_norm) / max(len(subj_lbl_norm), 1)
        else:
            aliases = _subject_aliases(subj)
            overlap = sec_tokens & aliases
            if not overlap:
                continue
            score = float(len(overlap)) + (0.5 if any(len(t) >= 4 for t in overlap) else 0.0)
        if score > best_score:
            best_score = score
            best_id = subj.id

    return best_id


def _assign_sections(
    items: list[ParsedQuestionItem],
    cfg: ExamBlueprintConfig,
) -> list[tuple[ParsedQuestionItem, str]]:
    subjects = cfg.subjects
    mapped: list[tuple[ParsedQuestionItem, str | None]] = [
        (item, _match_subject_id(item.section, subjects)) for item in items
    ]
    matched_count = sum(1 for _, sid in mapped if sid is not None)

    if matched_count == len(items):
        return [(item, sid or subjects[0].id) for item, sid in mapped]

    # Sequential weight-based bucketing for any items without a matching section header
    unmatched_indices = [idx for idx, (_, sid) in enumerate(mapped) if sid is None]
    n_unmatched = len(unmatched_indices)

    assigned_buckets: dict[int, str] = {}
    cursor = 0
    for s_idx, subj in enumerate(subjects):
        if s_idx == len(subjects) - 1:
            count = n_unmatched - cursor
        else:
            count = int(round(n_unmatched * subj.weight))
            count = max(0, min(count, n_unmatched - cursor))
        for k in range(cursor, cursor + count):
            assigned_buckets[unmatched_indices[k]] = subj.id
        cursor += count

    return [
        (item, sid if sid is not None else assigned_buckets.get(idx, subjects[0].id))
        for idx, (item, sid) in enumerate(mapped)
    ]


def _detect_shift_id(meta_text: str, cfg: ExamBlueprintConfig, requested_shift_id: str | None) -> tuple[str, bool]:
    shifts_by_id = {s.id: s for s in cfg.shifts}
    if requested_shift_id and requested_shift_id in shifts_by_id:
        return requested_shift_id, False

    if meta_text.strip():
        meta_tokens = _tokenize(meta_text)
        best_id: str | None = None
        best_overlap = 0
        for shift in cfg.shifts:
            overlap = len(meta_tokens & (_tokenize(shift.label) | _tokenize(shift.id)))
            if overlap > best_overlap:
                best_overlap = overlap
                best_id = shift.id
        if best_id and best_overlap >= 2:
            return best_id, True

    default_shift = min(cfg.shifts, key=lambda s: abs(s.difficulty_index))
    return default_shift.id, False


def evaluate_response_sheet(
    cfg: ExamBlueprintConfig,
    *,
    response_text: str | None = None,
    response_url: str | None = None,
    answer_key_text: str | None = None,
    answer_key_url: str | None = None,
    filename: str | None = None,
    shift_id: str | None = None,
    category_id: str | None = None,
) -> dict[str, Any]:
    """Parse response sheet + optional answer key, grade per subject, and prepare PredictRequest payload."""
    raw_resp = (response_text or "").strip()
    resp_ct = ""
    source_kind = "text_or_file"

    if not raw_resp and response_url and response_url.strip():
        raw_resp, resp_ct = fetch_remote_text(response_url.strip())
        source_kind = "url"

    if not raw_resp:
        raise ResponseParseError(
            "Provide a response sheet file (HTML, CSV, JSON, TXT), pasted text, or an official response sheet URL."
        )

    parsed_items, detected_format, meta_text = parse_raw_payload(
        raw_resp, filename=filename, content_type=resp_ct
    )

    # Merge optional separate answer key (text or URL)
    raw_key = (answer_key_text or "").strip()
    key_ct = ""
    if not raw_key and answer_key_url and answer_key_url.strip():
        raw_key, key_ct = fetch_remote_text(answer_key_url.strip())

    if raw_key:
        key_items, _, _ = parse_raw_payload(raw_key, content_type=key_ct)
        parsed_items = _merge_answer_key(parsed_items, key_items)

    # Grade questions per subject
    paired = _assign_sections(parsed_items, cfg)
    section_stats: dict[str, dict[str, Any]] = {
        s.id: {
            "subject_id": s.id,
            "label": s.label,
            "total_questions": 0,
            "attempted": 0,
            "correct": 0,
            "incorrect": 0,
            "unattempted": 0,
            "dropped": 0,
            "positive_marks": 0.0,
            "negative_marks_deducted": 0.0,
            "net_marks": 0.0,
            "clamped_marks": 0.0,
            "accuracy_pct": 0.0,
        }
        for s in cfg.subjects
    }

    default_pos = float(cfg.scoring.correct_marks)
    default_neg = float(cfg.scoring.incorrect_marks)  # <= 0
    evaluated_rows: list[dict[str, Any]] = []
    gradable_count = 0

    for item, sid in paired:
        stats = section_stats[sid]
        stats["total_questions"] += 1

        chosen_tok = _normalize_answer_token(item.chosen, strip_option_text=True)
        correct_tok = _normalize_answer_token(item.correct, strip_option_text=True)

        pos_val = item.correct_marks if item.correct_marks is not None and item.correct_marks > 0 else default_pos
        neg_val = item.incorrect_marks if item.incorrect_marks is not None and item.incorrect_marks <= 0 else default_neg

        status_low = item.status_hint.lower()
        if status_low in {"correct", "right"} and not correct_tok:
            correct_tok = chosen_tok or "RIGHT"
            chosen_tok = correct_tok
        elif status_low in {"incorrect", "wrong"} and not correct_tok:
            correct_tok = "__KEY__"
            chosen_tok = chosen_tok or "__CHOSEN__"

        marks_delta = 0.0
        outcome: str
        if correct_tok == "DROP":
            outcome = "dropped"
            stats["dropped"] += 1
            stats["correct"] += 1
            stats["positive_marks"] += pos_val
            marks_delta = pos_val
            gradable_count += 1
        elif not chosen_tok:
            outcome = "unattempted"
            stats["unattempted"] += 1
        elif not correct_tok:
            # Answered question, but official correct key missing for this question
            outcome = "ungraded"
            stats["attempted"] += 1
        elif _answers_match(chosen_tok, correct_tok):
            outcome = "correct"
            stats["attempted"] += 1
            stats["correct"] += 1
            stats["positive_marks"] += pos_val
            marks_delta = pos_val
            gradable_count += 1
        else:
            outcome = "incorrect"
            stats["attempted"] += 1
            stats["incorrect"] += 1
            deduct = abs(neg_val)
            stats["negative_marks_deducted"] += deduct
            marks_delta = -deduct
            gradable_count += 1

        stats["net_marks"] += marks_delta
        evaluated_rows.append(
            {
                "question_id": item.question_id,
                "subject_id": sid,
                "chosen": chosen_tok or "--",
                "correct": correct_tok or "?",
                "outcome": outcome,
                "marks": round(marks_delta, 2),
            }
        )

    if gradable_count == 0:
        raise ResponseParseError(
            "Parsed your response sheet, but no official correct answers / answer key were found inside it. "
            "Enable 'Add Separate Answer Key' to supply the official key alongside your response sheet."
        )

    clamped_scores: dict[str, float] = {}
    subjects_by_id = {s.id: s for s in cfg.subjects}
    for sid, st in section_stats.items():
        spec = subjects_by_id[sid]
        net = float(st["net_marks"])
        clamped = min(float(spec.max_marks), max(float(spec.min_marks), net))
        st["positive_marks"] = round(st["positive_marks"], 2)
        st["negative_marks_deducted"] = round(st["negative_marks_deducted"], 2)
        st["net_marks"] = round(net, 2)
        st["clamped_marks"] = round(clamped, 2)
        denom = st["attempted"] + st["dropped"]
        st["accuracy_pct"] = round((st["correct"] / denom) * 100.0, 1) if denom > 0 else 0.0
        clamped_scores[sid] = st["clamped_marks"]

    resolved_shift_id, shift_auto_detected = _detect_shift_id(meta_text, cfg, shift_id)
    cats_by_id = {c.id: c for c in cfg.categories}
    resolved_category_id = category_id if category_id and category_id in cats_by_id else cfg.categories[0].id

    total_q = sum(st["total_questions"] for st in section_stats.values())
    total_att = sum(st["attempted"] for st in section_stats.values())
    total_corr = sum(st["correct"] for st in section_stats.values())
    total_inc = sum(st["incorrect"] for st in section_stats.values())
    total_unatt = sum(st["unattempted"] for st in section_stats.values())
    total_drop = sum(st["dropped"] for st in section_stats.values())
    total_pos = round(sum(st["positive_marks"] for st in section_stats.values()), 2)
    total_neg = round(sum(st["negative_marks_deducted"] for st in section_stats.values()), 2)
    total_net = round(sum(st["net_marks"] for st in section_stats.values()), 2)
    overall_denom = total_att + total_drop
    overall_accuracy = round((total_corr / overall_denom) * 100.0, 1) if overall_denom > 0 else 0.0

    return {
        "source_kind": source_kind,
        "detected_format": detected_format,
        "shift_auto_detected": shift_auto_detected,
        "resolved_shift_id": resolved_shift_id,
        "resolved_category_id": resolved_category_id,
        "clamped_subject_scores": clamped_scores,
        "response_analysis": {
            "exam_id": cfg.exam_id,
            "detected_format": detected_format,
            "shift_auto_detected": shift_auto_detected,
            "resolved_shift_id": resolved_shift_id,
            "total_questions": total_q,
            "attempted": total_att,
            "correct": total_corr,
            "incorrect": total_inc,
            "unattempted": total_unatt,
            "dropped": total_drop,
            "overall_accuracy_pct": overall_accuracy,
            "positive_marks": total_pos,
            "negative_marks_deducted": total_neg,
            "raw_net_marks": total_net,
            "section_breakdown": list(section_stats.values()),
            "question_preview": evaluated_rows[:30],
        },
    }

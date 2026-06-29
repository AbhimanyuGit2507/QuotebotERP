from .schemas import MatchRequest, ItemMatchResult, MatchCandidate
from .schemas import (
    EmailIntelligenceBillDetection,
    EmailIntelligenceClassificationItem,
    EmailIntelligenceClassificationRequest,
    EmailIntelligenceClassificationResponse,
    EmailIntelligenceExtractionItem,
    EmailIntelligenceExtractionRequest,
    EmailIntelligenceExtractionResponse,
)
from rapidfuzz import fuzz
from text_unidecode import unidecode
from typing import List, Optional
import re
import uuid
import logging

logger = logging.getLogger(__name__)
SERVICE_VERSION = "email-intelligence-v1"

# Lazy-load semantic transformer
_semantic_encoder = None

def get_semantic_encoder():
    """Lazy-load sentence transformer model on first use."""
    global _semantic_encoder
    if _semantic_encoder is None:
        try:
            from sentence_transformers import SentenceTransformer
            logger.info("Loading sentence transformer model...")
            _semantic_encoder = SentenceTransformer('all-MiniLM-L6-v2')
            logger.info("Sentence transformer loaded successfully")
        except Exception as e:
            logger.error(f"Failed to load semantic encoder: {e}")
            _semantic_encoder = False  # Mark as unavailable
    return _semantic_encoder if _semantic_encoder is not False else None


def normalize_text(s: str) -> str:
    s = s or ""
    s = unidecode(s)
    s = s.lower().strip()
    s = re.sub(r"[^a-z0-9 ]+", " ", s)
    s = re.sub(r"\s+", " ", s)
    # naive plural stripping
    if s.endswith('s') and len(s) > 3:
        s = s[:-1]
    return s


def tokens(s: str):
    return set((s or "").split())


def score_pair(a: str, b: str) -> float:
    # Combine token sort and partial ratio for robustness
    s1 = fuzz.token_sort_ratio(a, b)
    s2 = fuzz.partial_ratio(a, b)
    return float(max(s1, s2)) / 100.0


def compute_semantic_similarity(input_text: str, candidate_text: str) -> float:
    """Compute semantic similarity using sentence transformers."""
    try:
        encoder = get_semantic_encoder()
        if not encoder:
            return 0.0
        
        embeddings = encoder.encode([input_text, candidate_text])
        from sklearn.metrics.pairwise import cosine_similarity
        similarity = cosine_similarity([embeddings[0]], [embeddings[1]])[0][0]
        return float(similarity)
    except Exception as e:
        logger.error(f"Error computing semantic similarity: {e}")
        return 0.0


def blend_scores(fuzzy_score: float, semantic_score: float, semantic_weight: float) -> float:
    """Blend fuzzy and semantic scores."""
    fuzzy_weight = 1.0 - semantic_weight
    return (fuzzy_score * fuzzy_weight) + (semantic_score * semantic_weight)


def run_matching(request: MatchRequest) -> List[ItemMatchResult]:
    # thresholds (could be per-tenant later)
    auto_accept_threshold = 0.92
    suggestion_threshold = 0.80

    candidates = request.candidates or []
    normalized_candidates = [
        {
            "id": c.id,
            "text": c.text,
            "norm": normalize_text(c.text),
            "aliases": [normalize_text(a) for a in (c.metadata or {}).get('aliases', [])] if c.metadata else [],
            "metadata": c.metadata,
        }
        for c in candidates
    ]

    out: List[ItemMatchResult] = []
    for itm in request.items:
        in_norm = normalize_text(itm.text)
        in_tokens = tokens(in_norm)
        candidates_scores = []

        # prefilter: require at least one token overlap or alias match
        for c in normalized_candidates:
            candidate_tokens = tokens(c['norm'])
            alias_tokens = set()
            for a in c.get('aliases', []) or []:
                alias_tokens |= tokens(a)

            overlap = bool(in_tokens & candidate_tokens) or bool(in_tokens & alias_tokens)
            if not overlap and len(candidates) > 50:
                # for large catalogs, skip non-overlapping candidates
                continue

            fuzzy_score = score_pair(in_norm, c['norm']) if c['norm'] else 0.0
            # boost if alias matches exactly
            if any(in_norm == a for a in c.get('aliases', []) or []):
                fuzzy_score = max(fuzzy_score, 0.95)

            # Compute semantic score if enabled
            if request.semantic_reranker_enabled:
                semantic_score = compute_semantic_similarity(itm.text, c.get('text', ''))
                final_score = blend_scores(
                    fuzzy_score,
                    semantic_score,
                    request.semantic_weight or 0.5
                )
            else:
                final_score = fuzzy_score

            candidates_scores.append({
                'candidate_id': c.get('id'),
                'product_name': c.get('text'),
                'confidence': final_score,
                'metadata': c.get('metadata'),
            })

        candidates_scores_sorted = sorted(candidates_scores, key=lambda x: x['confidence'], reverse=True)
        top_k = request.top_k or 3
        suggestions = [MatchCandidate(candidate_id=s.get('candidate_id'), product_name=s.get('product_name'), confidence=s.get('confidence'), metadata=s.get('metadata')) for s in candidates_scores_sorted[:top_k]]

        best = suggestions[0] if suggestions else None
        best_conf = best.confidence if best else 0.0

        if best_conf >= auto_accept_threshold:
            decision = 'auto_accept'
        elif best_conf >= suggestion_threshold:
            decision = 'manual_review'
        else:
            decision = 'unresolved'

        out.append(
            ItemMatchResult(
                input_id=itm.id,
                input_text=itm.text,
                confidence=best_conf,
                decision=decision,
                suggestions=suggestions,
                best_match=best,
            ),
        )

    # wrap as top-level response structure is assembled by the caller
    return out


def _normalize_email_text(subject: str, body: str) -> str:
    return f"{subject or ''}\n{body or ''}".lower()


def _detect_bill(subject: str, body: str) -> Optional[EmailIntelligenceBillDetection]:
    text = _normalize_email_text(subject, body)
    has_invoice_keywords = bool(
        re.search(r"\binvoice\b|\bbill\b|\bamount due\b|\bdue date\b|\binv[:#]", text)
    )
    has_amount = bool(
        re.search(
            r"(?:amount\s*(?:due|:)?\s*[₹$€£]?\s?\d+[\d,.]*)|(?:total[:\s]*[₹$€£]?\s?\d+[\d,.]*)",
            text,
        )
    )
    if not has_invoice_keywords and not has_amount:
        return None

    invoice_match = re.search(
        r"\b(inv(?:oice)?\s*(?:no\.?|number|#)?\s*[:#]?\s*([a-z0-9\-/]{4,}))\b",
        text,
    )
    amount_match = re.search(
        r"(?:amount (?:due|:)?\s*[₹$€£]?\s?([0-9,.]+))|(?:total[:\s]*[₹$€£]?\s?([0-9,.]+))",
        text,
    )
    amount_str = amount_match.group(1) or amount_match.group(2) if amount_match else None
    amount = float(amount_str.replace(",", "")) if amount_str else None
    score = 0.2
    if has_invoice_keywords:
        score += 0.4
    if has_amount:
        score += 0.25
    if invoice_match:
        score += 0.15

    return EmailIntelligenceBillDetection(
        type="invoice",
        confidence=min(score, 1.0),
        invoice_number=invoice_match.group(2) if invoice_match else None,
        amount=amount,
        raw={
            "has_invoice_keywords": has_invoice_keywords,
            "has_amount": has_amount,
            "invoice_match": invoice_match.group(0) if invoice_match else None,
            "amount_match": amount_match.group(0) if amount_match else None,
        },
    )


def _detect_followup_type(subject: str, body: str) -> str:
    text = _normalize_email_text(subject, body)
    if re.search(r"(spec|datasheet|technical|compatib|grade|standard|warranty|certif|test report|material)", text):
        return "technical"
    if re.search(r"(discount|reduce|best price|negot|counter offer|revise quote|too high|lower rate)", text):
        return "negotiation"
    if re.search(r"(delivery|lead time|dispatch|shipment|shipping|eta|timeline|schedule|when can you deliver)", text):
        return "delivery"
    return "general"


def _extract_items(text: str) -> List[EmailIntelligenceExtractionItem]:
    lines = [line.strip() for line in (text or "").splitlines() if line.strip()]
    unit_pattern = r"(pc|pcs|piece|pieces|unit|units|kg|g|ltr|l|box|boxes)"
    patterns = [
        re.compile(rf"^(.+?)\s*[\-–:]\s*(\d+(?:\.\d+)?)\s*{unit_pattern}$", re.I),
        re.compile(rf"^(.+?)\s*\((\d+(?:\.\d+)?)\s*{unit_pattern}\)$", re.I),
        re.compile(rf"^(\d+(?:\.\d+)?)\s*{unit_pattern}\s+(.+)$", re.I),
        re.compile(rf"^(.+?)\s+(\d+){unit_pattern}$", re.I),
        re.compile(rf"^(.+?)\s*[\-–:]\s*(\d+(?:\.\d+)?)$", re.I),
    ]

    found: List[EmailIntelligenceExtractionItem] = []
    for line in lines:
        normalized_line = re.sub(r"^\s*(?:\d+[.)]|[-*])\s+", "", line)
        for index, pattern in enumerate(patterns):
            match = pattern.match(normalized_line)
            if not match:
                continue

            groups = [group.strip() if group else "" for group in match.groups()]
            product_name = ""
            qty = 0.0
            unit = "unit"

            if index == 2:
                qty = float(groups[0])
                unit = groups[1].lower()
                product_name = groups[2]
            elif index == 3:
                product_name = groups[0]
                qty = float(groups[1])
                unit = groups[2].lower()
            elif index == 4:
                product_name = groups[0]
                qty = float(groups[1])
            else:
                product_name = groups[0]
                qty = float(groups[1])
                unit = groups[2].lower()

            if product_name and qty > 0:
                found.append(
                    EmailIntelligenceExtractionItem(
                        product_name=product_name,
                        quantity=qty,
                        unit=unit,
                        notes="Recovered by FastAPI heuristic extractor",
                    )
                )
                break

    dedup = {}
    for item in found:
        key = f"{normalize_text(item.product_name)}::{item.quantity}::{item.unit or ''}"
        if key not in dedup:
            dedup[key] = item

    return list(dedup.values())


def classify_email_batch(request: EmailIntelligenceClassificationRequest) -> EmailIntelligenceClassificationResponse:
    items: List[EmailIntelligenceClassificationItem] = []

    for message in request.messages or []:
        text = _normalize_email_text(message.subject, message.body)
        bill_detection = _detect_bill(message.subject, message.body)
        is_po = bool(
            re.search(
                r"(please find attached po|purchase\s*order|order\s*confirmed|kindly process attached purchase order|we confirm order|po\s*number)",
                text,
            )
            or any(re.search(r"(\bpo\b|purchase[_\s-]*order|order\.pdf|po\.pdf)", att or "", re.I) for att in (message.attachments or []))
        )
        has_rfq_intent = bool(
            re.search(r"(request\s+for\s+quote|rfq|quotation\s+request|proforma|price\s+quote|best\s+price|kindly\s+quote|please\s+quote|need\s+quote|rate\s+for|pricing\s+for)", text)
        )
        has_followup_markers = bool(
            re.search(r"\b(re:|fw:|fwd:|follow[- ]?up|following up|any update|quote status|please confirm)\b", text)
        )
        route = "other"
        confidence = 0.35
        reason = "No strong automation signal detected"
        classification = "UNKNOWN"
        followup_type = None

        if is_po:
            route = "po"
            confidence = 0.95
            reason = "PO intent detected from body or attachment signals"
            classification = "PO"
        elif bill_detection:
            route = "bill"
            confidence = bill_detection.confidence
            reason = "Bill/invoice indicators detected"
        elif has_rfq_intent:
            route = "rfq"
            confidence = 0.92
            reason = "RFQ intent detected from email text"
            classification = "RFQ"
        elif has_followup_markers or message.conversation_quotation_id:
            route = "followup"
            confidence = 0.84
            reason = "Followup intent detected from thread or quote reference"
            classification = "FOLLOWUP"
            followup_type = _detect_followup_type(message.subject, message.body)

        items.append(
            EmailIntelligenceClassificationItem(
                message_id=message.id,
                route=route,
                confidence=confidence,
                reason=reason,
                classification=classification,
                followup_type=followup_type,
                bill_detection=bill_detection,
                should_extract=route in {"rfq", "po"},
                service_version=SERVICE_VERSION,
            )
        )

    return EmailIntelligenceClassificationResponse(
        batch_id=request.batch_id or str(uuid.uuid4()),
        service_version=SERVICE_VERSION,
        items=items,
    )


def extract_email(request: EmailIntelligenceExtractionRequest) -> EmailIntelligenceExtractionResponse:
    items = _extract_items(f"{request.subject or ''}\n{request.body or ''}")
    is_rfq = request.route == "rfq"
    is_po = request.route == "po"

    if request.route == "po" and not items:
        items = _extract_items(f"PO\n{request.subject or ''}\n{request.body or ''}")

    confidence = "high" if items else "low"
    reason = "Structured line items extracted" if items else "No item lines detected"

    return EmailIntelligenceExtractionResponse(
        batch_id=str(uuid.uuid4()),
        message_id=request.message_id,
        route=request.route,
        is_rfq=is_rfq,
        is_po=is_po,
        confidence=confidence,
        reason=reason,
        items=items,
        service_version=SERVICE_VERSION,
    )


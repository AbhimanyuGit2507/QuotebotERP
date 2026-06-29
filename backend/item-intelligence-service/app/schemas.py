from pydantic import BaseModel
from typing import List, Optional

class InputItem(BaseModel):
    id: Optional[str] = None
    text: str
    quantity: Optional[float] = None

class Candidate(BaseModel):
    id: Optional[str] = None
    text: str
    metadata: Optional[dict] = None

class MatchRequest(BaseModel):
    tenant_id: Optional[str] = None
    items: List[InputItem]
    candidates: Optional[List[Candidate]] = None
    top_k: Optional[int] = 3
    semantic_reranker_enabled: Optional[bool] = False
    semantic_weight: Optional[float] = 0.5

class MatchCandidate(BaseModel):
    candidate_id: Optional[str] = None
    product_name: str
    confidence: float
    metadata: Optional[dict] = None


class ItemMatchResult(BaseModel):
    input_id: Optional[str] = None
    input_text: str
    confidence: float
    decision: str
    suggestions: List[MatchCandidate]
    best_match: Optional[MatchCandidate] = None


class MatchResponse(BaseModel):
    run_id: str
    mode: str
    suggestion_threshold: float
    auto_accept_threshold: float
    items: List[ItemMatchResult]

class FeedbackRequest(BaseModel):
    tenant_id: Optional[str] = None
    input_id: Optional[str] = None
    chosen_candidate_id: Optional[str] = None
    accepted: bool
    comment: Optional[str] = None


class EmailIntelligenceMessage(BaseModel):
    id: str
    tenant_id: Optional[str] = None
    conversation_id: Optional[str] = None
    thread_id: Optional[str] = None
    subject: str
    body: str
    attachments: Optional[List[str]] = None
    direction: Optional[str] = None
    conversation_quotation_id: Optional[str] = None


class EmailIntelligenceBillDetection(BaseModel):
    type: str
    confidence: float
    invoice_number: Optional[str] = None
    amount: Optional[float] = None
    currency: Optional[str] = None
    due_date: Optional[str] = None
    raw: dict


class EmailIntelligenceClassificationItem(BaseModel):
    message_id: str
    route: str
    confidence: float
    reason: str
    classification: str
    followup_type: Optional[str] = None
    bill_detection: Optional[EmailIntelligenceBillDetection] = None
    should_extract: bool = False
    service_version: str


class EmailIntelligenceClassificationRequest(BaseModel):
    tenant_id: Optional[str] = None
    batch_id: Optional[str] = None
    messages: List[EmailIntelligenceMessage]


class EmailIntelligenceClassificationResponse(BaseModel):
    batch_id: str
    service_version: str
    items: List[EmailIntelligenceClassificationItem]


class EmailIntelligenceExtractionRequest(BaseModel):
    tenant_id: Optional[str] = None
    message_id: str
    route: str
    subject: str
    body: str


class EmailIntelligenceExtractionItem(BaseModel):
    product_name: str
    quantity: float
    unit: Optional[str] = None
    notes: Optional[str] = None


class EmailIntelligenceExtractionResponse(BaseModel):
    batch_id: str
    message_id: str
    route: str
    is_rfq: bool
    is_po: bool
    confidence: str
    reason: str
    items: List[EmailIntelligenceExtractionItem]
    service_version: str

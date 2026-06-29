export type ItemIntelligenceInputItem = {
  product_name: string;
  quantity?: number;
  unit?: string;
};

export type ItemIntelligenceSuggestion = {
  product_name: string;
  candidate_id?: string; // aligns with sidecar candidate_id
  product_id?: string;
  confidence: number;
  metadata?: any;
  reason?: string;
};

export type ItemIntelligenceDecision =
  | 'auto_accept'
  | 'manual_review'
  | 'unresolved';

export type ItemIntelligenceMatchItemResult = {
  input_text: string;
  best_match?: ItemIntelligenceSuggestion;
  suggestions: ItemIntelligenceSuggestion[];
  confidence: number;
  decision: ItemIntelligenceDecision;
  reason?: string;
};

export type ItemIntelligenceMatchRequest = {
  tenant_id: string;
  item_id?: string;
  extracted_items: ItemIntelligenceInputItem[];
  mode?: 'manual' | 'auto';
};

export type ItemIntelligenceMatchResponse = {
  run_id: string;
  mode: 'manual' | 'auto';
  suggestion_threshold: number;
  auto_accept_threshold: number;
  items: ItemIntelligenceMatchItemResult[];
};

export type ItemIntelligenceFeedbackRequest = {
  run_id: string;
  selected_product_id?: string;
  reviewer_id?: string;
  action: 'accept' | 'reject' | 'edit';
  notes?: string;
};

export type ItemIntelligenceFeedbackResponse = {
  status: 'stored';
  run_id: string;
  action: 'accept' | 'reject' | 'edit';
  alias_update_suggested: boolean;
};

export type EmailIntelligenceRoute =
  | 'rfq'
  | 'po'
  | 'followup'
  | 'bill'
  | 'other';

export type EmailIntelligenceMessage = {
  id: string;
  tenant_id?: string;
  conversation_id?: string;
  thread_id?: string;
  subject: string;
  body: string;
  attachments?: string[];
  direction?: 'inbound' | 'outbound';
  conversation_quotation_id?: string | null;
};

export type EmailIntelligenceBillDetection = {
  type: string;
  confidence: number;
  invoice_number?: string | null;
  amount?: number | null;
  currency?: string | null;
  due_date?: string | null;
  raw: Record<string, unknown>;
};

export type EmailIntelligenceClassificationItem = {
  message_id: string;
  route: EmailIntelligenceRoute;
  confidence: number;
  reason: string;
  classification: 'RFQ' | 'PO' | 'FOLLOWUP' | 'UNKNOWN';
  followup_type?: 'technical' | 'negotiation' | 'delivery' | 'general' | null;
  bill_detection?: EmailIntelligenceBillDetection | null;
  should_extract: boolean;
  service_version: string;
};

export type EmailIntelligenceClassificationRequest = {
  tenant_id?: string;
  batch_id?: string;
  messages: EmailIntelligenceMessage[];
};

export type EmailIntelligenceClassificationResponse = {
  batch_id: string;
  service_version: string;
  items: EmailIntelligenceClassificationItem[];
};

export type EmailIntelligenceExtractionRequest = {
  tenant_id?: string;
  message_id: string;
  route: 'rfq' | 'po';
  subject: string;
  body: string;
};

export type EmailIntelligenceExtractionItem = {
  product_name: string;
  quantity: number;
  unit?: string | null;
  notes?: string | null;
};

export type EmailIntelligenceExtractionResponse = {
  batch_id: string;
  message_id: string;
  route: 'rfq' | 'po';
  is_rfq: boolean;
  is_po: boolean;
  confidence: 'high' | 'medium' | 'low';
  reason: string;
  items: EmailIntelligenceExtractionItem[];
  service_version: string;
};

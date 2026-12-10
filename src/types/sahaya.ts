export type LanguageCode =
  | 'en'
  | 'te'
  | 'hi'
  | 'ta'
  | 'kn'
  | 'ml'
  | 'bn'
  | 'mr'
  | 'gu'
  | 'pa'
  | 'or'
  | 'ur';

export interface LanguageOption {
  code: LanguageCode;
  name: string;
  nativeName: string;
  scriptDirection?: 'ltr' | 'rtl';
}

export const SUPPORTED_LANGUAGES: LanguageOption[] = [
  { code: 'en', name: 'English', nativeName: 'English', scriptDirection: 'ltr' },
  { code: 'te', name: 'Telugu', nativeName: 'తెలుగు', scriptDirection: 'ltr' },
  { code: 'hi', name: 'Hindi', nativeName: 'हिन्दी', scriptDirection: 'ltr' },
  { code: 'ta', name: 'Tamil', nativeName: 'தமிழ்', scriptDirection: 'ltr' },
  { code: 'kn', name: 'Kannada', nativeName: 'ಕನ್ನಡ', scriptDirection: 'ltr' },
  { code: 'ml', name: 'Malayalam', nativeName: 'മലയാളം', scriptDirection: 'ltr' },
  { code: 'bn', name: 'Bengali', nativeName: 'বাংলা', scriptDirection: 'ltr' },
  { code: 'mr', name: 'Marathi', nativeName: 'मराठी', scriptDirection: 'ltr' },
  { code: 'gu', name: 'Gujarati', nativeName: 'ગુજરાતી', scriptDirection: 'ltr' },
  { code: 'pa', name: 'Punjabi', nativeName: 'ਪੰਜਾਬੀ', scriptDirection: 'ltr' },
  { code: 'or', name: 'Odia', nativeName: 'ଓଡ଼ିଆ', scriptDirection: 'ltr' },
  { code: 'ur', name: 'Urdu', nativeName: 'اردو', scriptDirection: 'rtl' },
];

export type NeedCategory =
  | 'Water & Sanitation'
  | 'Medical Aid'
  | 'Food & Rations'
  | 'Shelter & Bedding'
  | 'Power & Communications'
  | 'Rescue & Evacuation';

export type EvidenceStatus =
  | 'User reported'
  | 'Supporting information provided'
  | 'Awaiting verification'
  | 'Human verified'
  | 'Conflicting information';

export type CasePriority = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';

export type CaseStatus =
  | 'REPORTED'
  | 'UNDER REVIEW'
  | 'VERIFIED'
  | 'PRIORITISED'
  | 'RESOURCE MATCHED'
  | 'ACTION PROPOSED'
  | 'APPROVED'
  | 'IN PROGRESS'
  | 'PARTIALLY RESOLVED'
  | 'RESOLVED'
  | 'REJECTED'
  | 'CANCELLED'
  | 'SUSPENDED'
  | 'AWAITING INFORMATION';

export const CASE_PRIMARY_LIFECYCLE: CaseStatus[] = [
  'REPORTED',
  'UNDER REVIEW',
  'VERIFIED',
  'PRIORITISED',
  'RESOURCE MATCHED',
  'ACTION PROPOSED',
  'APPROVED',
  'IN PROGRESS',
  'PARTIALLY RESOLVED',
  'RESOLVED',
];

export interface SupplyRequirement {
  itemName: string;
  unit: string;
  requestedQty: number;
  fulfilledQty: number;
}

export interface ShortageItem {
  itemName: string;
  unit: string;
  shortageQty: number;
}

export interface CaseLocation {
  district: string;
  state: string;
  landmark?: string;
  lat?: number;
  lng?: number;
}

export interface WeatherConsideration {
  condition: string;
  riskLevel: 'LOW' | 'MODERATE' | 'HIGH' | 'UNKNOWN';
  sourceLabel: string;
  advisory: string;
  checkedAt: string;
}

export interface RecipientConfirmation {
  confirmed: boolean;
  confirmedBy?: string;
  notes?: string;
  confirmedAt?: string;
}

export interface CaseAIAnalysis {
  lastRunAt?: string;
  signalSummary?: string;
  missingInformation?: string[];
  verificationChecklist?: string[];
  fairnessRationale?: string;
  recommendedPriority?: CasePriority;
  recommendedActionPlan?: string;
  accountabilityAudit?: string;
  matchedWarehouses?: Array<{
    warehouseId: string;
    warehouseName: string;
    itemName: string;
    availableToCommit: number;
    unit: string;
  }>;
}

export interface SahayaCase {
  id: string;
  caseCode: string;
  title: string;
  communityName: string;
  location: CaseLocation;
  category: NeedCategory;
  reportedSituation: string;
  peopleAffected: number;
  vulnerableCount?: number;
  evidenceStatus: EvidenceStatus;
  evidenceNotes?: string;
  requiredSupplies: SupplyRequirement[];
  remainingShortages: ShortageItem[];
  priority: CasePriority;
  status: CaseStatus;
  aiAnalysis?: CaseAIAnalysis;
  weatherConsiderations?: WeatherConsideration;
  assignedCoordinatorId?: string;
  assignedCoordinatorName?: string;
  approvedActionPlan?: string;
  recipientConfirmation?: RecipientConfirmation;
  finalOutcome?: string;
  nextPendingStep?: string;
  nextResponsibleRole?: string;
  reporterUid: string;
  reporterName?: string;
  isPublicVisible: boolean;
  isSimulated: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CaseTimelineEvent {
  id: string;
  caseId: string;
  actorUid: string;
  actorName: string;
  actorRole: string;
  actionType: string;
  fromStatus?: string;
  toStatus?: string;
  summary: string;
  evidenceNote?: string;
  executionId?: string;
  createdAt?: unknown;
}

export type AgentName =
  | 'SIGNAL_SCOUT'
  | 'TRUST_VERIFICATION'
  | 'WEATHER_ROUTE'
  | 'RESOURCE_SCOUT'
  | 'FAIRNESS_PRIORITY'
  | 'RELIEF_COORDINATOR'
  | 'PROOF_ACCOUNTABILITY';

export interface AgentExecutionRecord {
  id?: string;
  executionId: string;
  caseId: string;
  agentName: AgentName;
  status: 'COMPLETED' | 'FAILED' | 'RETRYING';
  triggeredByUid: string;
  inputSummary?: string;
  outputSummary: string;
  confidenceNote?: string;
  humanApprovalRequired: boolean;
  structuredData?: Record<string, unknown>;
  createdAt?: unknown;
}

export interface WarehouseItem {
  sku: string;
  itemName: string;
  category: NeedCategory;
  unit: string;
  availableQty: number;
  reservedQty: number;
}

export interface Warehouse {
  id: string;
  warehouseCode: string;
  name: string;
  city: string;
  state: string;
  lat?: number;
  lng?: number;
  managerName?: string;
  items: WarehouseItem[];
  isPublicAssistancePoint: boolean;
  updatedAt?: unknown;
}

export type ReliefOrderDispatchStatus =
  | 'DRAFT'
  | 'PENDING_REVIEW'
  | 'APPROVED'
  | 'REJECTED'
  | 'DISPATCHED'
  | 'IN_TRANSIT'
  | 'DELAYED'
  | 'DELIVERED'
  | 'CANCELLED';

export interface OrderSupplyLine {
  itemName: string;
  unit: string;
  quantity: number;
}

export interface ReliefOrder {
  id: string;
  orderCode: string;
  caseId: string;
  caseCode: string;
  sourceWarehouseId: string;
  sourceWarehouseName: string;
  destination: string;
  requestedSupplies: OrderSupplyLine[];
  approvedQuantities: OrderSupplyLine[];
  assignedCoordinatorId?: string;
  assignedCoordinatorName?: string;
  dispatchStatus: ReliefOrderDispatchStatus;
  deliveryStatus: string;
  responsibleUserUid: string;
  responsibleUserName?: string;
  cancellationReason?: string;
  completionEvidence?: string;
  isPublicVisible: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Campaign {
  id: string;
  campaignCode: string;
  title: string;
  description?: string;
  linkedCaseId?: string;
  linkedCaseCode?: string;
  category: string;
  location: string;
  targetAmountInr: number;
  raisedAmountInr: number;
  status: 'VERIFIED' | 'COMPLETED' | 'PAUSED';
  imagePath?: string;
  isPublic: boolean;
  updatedAt?: unknown;
}

export interface Contribution {
  id: string;
  contributionCode: string;
  campaignId: string;
  caseId?: string;
  donorUid: string;
  donorDisplayName?: string;
  amountInr: number;
  paymentMode: 'DEMO_QR_UPI';
  demoReferenceId: string;
  status: 'DEMO_VERIFIED';
  createdAt?: unknown;
}

export interface VolunteerOpportunity {
  id: string;
  title: string;
  location: string;
  linkedCaseId?: string;
  skillsNeeded: string;
  slotsTotal: number;
  slotsFilled: number;
  status: 'OPEN' | 'FILLED' | 'CLOSED';
  isPublic: boolean;
  updatedAt?: unknown;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  role: 'community' | 'coordinator' | 'admin';
  preferredLanguage: LanguageCode;
  district?: string;
}

export type RoleSlug =
  | "customer"
  | "patient"
  | "doctor"
  | "pharmacist"
  | "admin"
  | "super_admin";

export type ProfessionalStatus =
  | "pending"
  | "under_review"
  | "clarification_required"
  | "approved"
  | "rejected"
  | "suspended";

export type AccountStatus = "active" | "suspended" | "pending_verification";

export interface BaseEntity {
  id: string;
  createdAt: string;
  updatedAt: string;
  archivedAt?: string | null;
  _version: number;
}

export interface User extends BaseEntity {
  email: string;
  mobile: string;
  fullName: string;
  passwordHash: string;
  roles: RoleSlug[];
  primaryRole: RoleSlug;
  status: AccountStatus;
  emailVerified: boolean;
  mobileVerified: boolean;
  avatarUrl?: string | null;
  lastLoginAt?: string | null;
  failedLoginAttempts: number;
  lockedUntil?: string | null;
  resetTokenHash?: string | null;
  resetTokenExpiresAt?: string | null;
  isDemoAccount: boolean;
}

export type PublicUser = Omit<
  User,
  "passwordHash" | "resetTokenHash" | "resetTokenExpiresAt"
>;

export interface Role extends BaseEntity {
  slug: RoleSlug;
  name: string;
  description: string;
  permissions: string[];
  homeRoute: string;
  isSystem: boolean;
}

export interface Permission extends BaseEntity {
  key: string;
  module: string;
  description: string;
}

export interface Session extends BaseEntity {
  userId: string;
  tokenHash: string;
  expiresAt: string;
  rememberMe: boolean;
  userAgent?: string;
  ipAddress?: string;
  revokedAt?: string | null;
  lastActiveAt: string;
}

export interface CustomerProfile extends BaseEntity {
  userId: string;
  defaultAddressId?: string | null;
  savedSearches: string[];
  recentlyViewedProductIds: string[];
  marketingOptIn: boolean;
}

export interface EmergencyContact {
  name: string;
  relationship: string;
  phone: string;
}

export interface AllergyRecord {
  substance: string;
  severity: "mild" | "moderate" | "severe";
  reaction: string;
  recordedAt: string;
}

export interface MedicationEntry {
  medicineName: string;
  referenceId?: string | null;
  dosage: string;
  frequency: string;
  reminderTimes: string[];
  active: boolean;
  source: "clinician" | "patient";
  notes?: string;
}

export interface PatientProfile extends BaseEntity {
  userId: string;
  dateOfBirth?: string | null;
  gender?: "female" | "male" | "other" | "prefer_not_to_say" | null;
  bloodGroup?: string | null;
  heightCm?: number | null;
  weightKg?: number | null;
  allergies: AllergyRecord[];
  chronicConditions: string[];
  currentMedications: MedicationEntry[];
  emergencyContacts: EmergencyContact[];
  consentSettings: {
    shareRecordsWithAssignedDoctors: boolean;
    shareWithPharmacyForFulfilment: boolean;
    allowExternalAiExtraction: boolean;
    updatedAt: string;
  };
}

export interface AvailabilitySlot {
  dayOfWeek: number; // 0 = Sun ... 6 = Sat
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  breakStart?: string;
  breakEnd?: string;
  slotDurationMinutes: number;
}

export interface DoctorProfile extends BaseEntity {
  userId: string;
  fullName: string;
  qualification: string;
  specialization: string;
  experienceYears: number;
  registrationNumber: string;
  medicalCouncil: string;
  hospitalOrClinic: string;
  city: string;
  consultationFeePaise: number;
  languages: string[];
  biography: string;
  supportingDocumentIds: string[];
  verificationStatus: ProfessionalStatus;
  verificationNotes?: string;
  verifiedBy?: string | null;
  verifiedAt?: string | null;
  availability: AvailabilitySlot[];
  leaveDates: string[]; // YYYY-MM-DD
  favoriteReferenceIds: string[];
  acceptingAppointments: boolean;
}

export interface PharmacistProfile extends BaseEntity {
  userId: string;
  fullName: string;
  qualification: string;
  registrationNumber: string;
  registrationCouncil: string;
  experienceYears: number;
  supportingDocumentIds: string[];
  verificationStatus: ProfessionalStatus;
  verificationNotes?: string;
  verifiedBy?: string | null;
  verifiedAt?: string | null;
}

export interface AdminProfile extends BaseEntity {
  userId: string;
  department: string;
  employeeCode: string;
  assignedBy: string;
  notes?: string;
}

export interface FieldProvenance {
  sourceName: string;
  sourceUrl?: string | null;
  market?: "IN" | "US" | "GLOBAL";
  retrievedAt: string;
  confidence: number; // 0..1
}

export type PrescriptionClass =
  | "OTC"
  | "Rx"
  | "Schedule H"
  | "Schedule H1"
  | "Unknown";

export interface MedicineReference extends BaseEntity {
  canonicalName: string;
  brandName: string;
  genericName: string;
  manufacturer: string;
  marketingCompany?: string;
  activeIngredients: string[];
  saltComposition: string;
  strength: string;
  dosageForm: string;
  packageSize: string;
  categorySlug: string;
  barcode?: string | null;
  rxNormCui?: string | null;
  ndcCodes: string[];
  description: string;
  approvedUses: string[];
  safetyInformation: string[];
  sideEffects: string[];
  contraindications: string[];
  warnings: string[];
  storageInstructions: string;
  prescriptionClass: PrescriptionClass;
  imageUrl?: string | null;
  imageAttribution?: string | null;
  marketPriority: "IN" | "US" | "GLOBAL";
  isVerifiedReference: boolean;
  isDemoData: boolean;
  fieldProvenance: Record<string, FieldProvenance>;
  missingFields: string[];
  conflicts: Array<{
    field: string;
    values: Array<{ source: string; value: string }>;
  }>;
  lastRetrievedAt: string;
  searchKeywords: string[];
}

export interface ProductImage extends BaseEntity {
  referenceId: string;
  productId?: string | null;
  storagePath: string;
  publicUrl: string;
  mimeType: string;
  sizeBytes: number;
  width?: number;
  height?: number;
  sourceName: string;
  sourceUrl?: string | null;
  attribution: string;
  verifiedMatch: boolean;
  isPrimary: boolean;
}

export interface Category extends BaseEntity {
  slug: string;
  name: string;
  description: string;
  displayOrder: number;
  parentSlug?: string | null;
}

export interface Manufacturer extends BaseEntity {
  name: string;
  country: string;
  website?: string | null;
  description?: string;
}

export interface Supplier extends BaseEntity {
  name: string;
  contactPerson: string;
  email: string;
  phone: string;
  city: string;
  gstNumber?: string;
  drugLicenseNumber?: string;
  status: "active" | "inactive";
}

export interface MedicineProduct extends BaseEntity {
  referenceId: string;
  sku: string;
  slug: string;
  displayName: string;
  categorySlug: string;
  manufacturerName: string;
  supplierId?: string | null;
  mrpPaise: number;
  sellingPricePaise: number;
  purchasePricePaise: number;
  gstPercent: number;
  stockQuantity: number;
  reservedQuantity: number;
  lowStockThreshold: number;
  prescriptionRequired: boolean;
  prescriptionClass: PrescriptionClass;
  publicationStatus: "draft" | "pending_review" | "published" | "unpublished";
  featured: boolean;
  imageUrl?: string | null;
  shortDescription: string;
  packageSize: string;
  dosageForm: string;
  strength: string;
  saltComposition: string;
  isDemoProduct: boolean;
}

export interface InventoryBatch extends BaseEntity {
  productId: string;
  batchNumber: string;
  supplierId?: string | null;
  manufacturedDate?: string | null;
  expiryDate: string; // YYYY-MM-DD
  quantityReceived: number;
  quantityAvailable: number;
  quantityReserved: number;
  purchasePricePaise: number;
  mrpPaise: number;
  status: "active" | "quarantined" | "expired" | "depleted";
}

export interface StockMovement extends BaseEntity {
  productId: string;
  batchId?: string | null;
  type:
    | "purchase_in"
    | "order_reserve"
    | "order_release"
    | "order_deduct"
    | "return_in"
    | "adjustment"
    | "expired_writeoff";
  quantityDelta: number;
  previousQuantity: number;
  newQuantity: number;
  reason: string;
  referenceType?: "order" | "purchase" | "manual" | "prescription" | "import";
  referenceId?: string | null;
  performedBy: string;
}

export interface Appointment extends BaseEntity {
  appointmentCode: string;
  patientId: string; // userId
  patientName: string;
  doctorId: string; // userId of doctor
  doctorProfileId: string;
  doctorName: string;
  specialization: string;
  date: string; // YYYY-MM-DD (Asia/Kolkata)
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  consultationType: "in_person" | "demo_online";
  reason: string;
  status:
    | "scheduled"
    | "confirmed"
    | "in_progress"
    | "completed"
    | "cancelled"
    | "rescheduled";
  feePaise: number;
  followUpOfId?: string | null;
  cancellationReason?: string;
}

export interface Consultation extends BaseEntity {
  appointmentId: string;
  doctorId: string;
  patientId: string;
  chiefComplaint: string;
  clinicalNotes: string;
  observations: string;
  vitals?: {
    bloodPressure?: string;
    pulseBpm?: number;
    temperatureC?: number;
    spo2Percent?: number;
  };
  followUpDate?: string | null;
  followUpInstructions?: string;
  prescriptionId?: string | null;
  status: "draft" | "completed";
}

export interface MedicalRecord extends BaseEntity {
  patientId: string;
  uploadedBy: string;
  title: string;
  category: "lab_report" | "scan" | "prescription" | "discharge_summary" | "other";
  documentStoragePath: string;
  originalFileName: string;
  mimeType: string;
  sizeBytes: number;
  recordDate: string;
  notes?: string;
  sharedWithDoctorIds: string[];
}

export interface PrescribedMedicine {
  referenceId?: string | null;
  medicineName: string;
  saltComposition: string;
  strength: string;
  dosageForm: string;
  manufacturer?: string;
  imageUrl?: string | null;
  dosage: string;
  frequency: string;
  duration: string;
  instructions: string;
  quantity?: number;
}

export interface Prescription extends BaseEntity {
  prescriptionCode: string;
  source: "digital" | "uploaded";
  consultationId?: string | null;
  appointmentId?: string | null;
  doctorId?: string | null;
  doctorName: string;
  doctorRegistrationNumber?: string;
  patientId: string;
  patientName: string;
  issuedDate: string;
  validUntil: string;
  status:
    | "draft"
    | "issued"
    | "pending_review"
    | "under_review"
    | "clarification_required"
    | "approved"
    | "rejected"
    | "dispensed";
  medicines: PrescribedMedicine[];
  generalAdvice?: string;
  followUpDate?: string | null;
  documentStoragePath?: string | null;
  originalFileName?: string | null;
  mimeType?: string | null;
  verificationHash: string;
  extractedData?: Record<string, unknown> | null;
  locked: boolean; // Issued prescriptions cannot be silently mutated
}

export interface PrescriptionReview extends BaseEntity {
  prescriptionId: string;
  orderId?: string | null;
  pharmacistId: string;
  pharmacistName: string;
  decision: "approved" | "rejected" | "clarification_required";
  reason: string;
  reviewNotes: string;
  matchedProducts: Array<{
    medicineName: string;
    productId?: string | null;
    batchId?: string | null;
    expiryDate?: string | null;
    availableQuantity: number;
    status: "matched" | "unavailable" | "expired_risk" | "substitution_blocked";
  }>;
  reviewedAt: string;
}

export interface CartItem {
  productId: string;
  quantity: number;
  addedAt: string;
}

export interface Cart extends BaseEntity {
  userId: string;
  items: CartItem[];
  couponCode?: string | null;
  prescriptionId?: string | null;
}

export interface Wishlist extends BaseEntity {
  userId: string;
  productIds: string[];
}

export interface Address extends BaseEntity {
  userId: string;
  label: string;
  recipientName: string;
  phone: string;
  line1: string;
  line2?: string;
  city: string;
  state: string;
  pincode: string;
  isDefault: boolean;
}

export interface OrderItem {
  productId: string;
  referenceId: string;
  sku: string;
  name: string;
  strength: string;
  dosageForm: string;
  imageUrl?: string | null;
  quantity: number;
  unitPricePaise: number;
  mrpPaise: number;
  gstPercent: number;
  lineTotalPaise: number;
  prescriptionRequired: boolean;
  batchNumber?: string | null;
  batchId?: string | null;
}

export type OrderStatus =
  | "pending_payment"
  | "awaiting_rx_review"
  | "confirmed"
  | "packing"
  | "ready_for_dispatch"
  | "out_for_delivery"
  | "delivered"
  | "cancelled"
  | "refund_requested"
  | "refunded";

export interface Order extends BaseEntity {
  orderNumber: string;
  idempotencyKey?: string | null;
  userId: string;
  userRole: RoleSlug;
  items: OrderItem[];
  addressSnapshot: Omit<Address, keyof BaseEntity | "userId" | "isDefault">;
  subtotalPaise: number;
  discountPaise: number;
  taxPaise: number;
  deliveryFeePaise: number;
  totalPaise: number;
  couponCode?: string | null;
  prescriptionRequired: boolean;
  prescriptionId?: string | null;
  prescriptionStatus?: "not_required" | "pending_review" | "approved" | "rejected";
  status: OrderStatus;
  paymentId?: string | null;
  paymentStatus: "pending" | "paid_demo" | "refunded_demo";
  statusHistory: Array<{
    status: OrderStatus;
    note: string;
    timestamp: string;
    actorId: string;
  }>;
  cancellationReason?: string;
  invoiceNumber?: string;
  isDemoOrder: true;
}

export interface Payment extends BaseEntity {
  orderId: string;
  orderNumber: string;
  userId: string;
  amountPaise: number;
  currency: "INR";
  method: "demo_upi" | "demo_card" | "demo_netbanking" | "demo_cod";
  status: "initiated" | "succeeded_demo" | "failed_demo" | "refunded_demo";
  referenceCode: string;
  idempotencyKey?: string | null;
  notes: string;
}

export interface Notification extends BaseEntity {
  userId: string;
  type:
    | "auth"
    | "approval"
    | "appointment"
    | "prescription"
    | "order"
    | "inventory"
    | "import"
    | "security"
    | "system"
    | "availability";
  title: string;
  message: string;
  link?: string | null;
  read: boolean;
  readAt?: string | null;
  priority: "low" | "normal" | "high" | "urgent";
}

export interface SupportTicket extends BaseEntity {
  ticketNumber: string;
  userId: string;
  userName: string;
  userRole: RoleSlug;
  subject: string;
  category: "order" | "prescription" | "medicine_request" | "appointment" | "technical" | "other";
  message: string;
  status: "open" | "in_progress" | "resolved" | "closed";
  priority: "normal" | "high";
  responses: Array<{
    id: string;
    senderId: string;
    senderName: string;
    senderRole: RoleSlug;
    body: string;
    createdAt: string;
  }>;
}

export interface IntelligenceCacheEntry extends BaseEntity {
  cacheKey: string;
  query: string;
  normalizedQuery: string;
  provider: string;
  payload: unknown;
  expiresAt: string;
  hitCount: number;
  status: "ok" | "partial" | "error";
}

export interface ImportJob extends BaseEntity {
  jobCode: string;
  createdBy: string;
  sourceType: "csv" | "json" | "names";
  totalItems: number;
  processedItems: number;
  succeededItems: number;
  failedItems: number;
  duplicateItems: number;
  status: "queued" | "running" | "completed" | "cancelled" | "failed";
  items: Array<{
    inputName: string;
    status: "pending" | "matched" | "duplicate" | "failed";
    referenceId?: string | null;
    matchedName?: string | null;
    message?: string;
  }>;
  completedAt?: string | null;
}

export interface AuditEvent extends BaseEntity {
  actorId?: string | null;
  actorName?: string | null;
  actorRole?: RoleSlug | "system" | "anonymous";
  action: string;
  resourceType: string;
  resourceId?: string | null;
  outcome: "success" | "failure" | "denied";
  ipAddress?: string;
  details: Record<string, unknown>;
}

export interface IntegrationConfig {
  id: string;
  name: string;
  category: "ai" | "medicine_provider" | "image_provider" | "ocr" | "barcode" | "oauth" | "email" | "sms";
  enabled: boolean;
  priority: number;
  timeoutMs: number;
  modelName?: string;
  endpointUrl?: string;
  encryptedSecret?: string | null;
  hasSecret: boolean;
  lastTestedAt?: string | null;
  lastTestStatus?: "ok" | "error" | "untested";
  lastError?: string | null;
  requestCount: number;
  failureCount: number;
}

export interface ApplicationSettings extends BaseEntity {
  key: string;
  platformName: string;
  demoMode: boolean;
  maintenanceMode: boolean;
  allowPublicRegistration: boolean;
  enableExternalProviders: boolean;
  defaultTimezone: string;
  defaultCurrency: "INR";
  deliveryFeePaise: number;
  freeDeliveryThresholdPaise: number;
  featureFlags: {
    mediscanEnabled: boolean;
    assistantEnabled: boolean;
    prescriptionUploadEnabled: boolean;
    demoOnlineConsultationsEnabled: boolean;
    medicineComparisonEnabled: boolean;
    autoImageRetrievalEnabled: boolean;
  };
  integrations: IntegrationConfig[];
  coupons: Array<{
    code: string;
    description: string;
    discountPercent: number;
    maxDiscountPaise: number;
    minOrderPaise: number;
    active: boolean;
  }>;
}

export interface IntelligenceSearchResult {
  reference: MedicineReference;
  matchScore: number; // 0..100
  matchReason: string;
  isAmbiguous: boolean;
  commercialProduct?: MedicineProduct | null;
  inStock: boolean;
  sourcesConsulted: string[];
}

export interface IntelligenceResponse {
  query: string;
  normalizedQuery: string;
  results: IntelligenceSearchResult[];
  providerStatus: Array<{
    provider: string;
    status: "ok" | "skipped" | "offline" | "error" | "cache";
    latencyMs: number;
    message?: string;
  }>;
  cached: boolean;
  retrievedAt: string;
  disclaimer: string;
}

export interface ApiResponse<T = unknown> {
  ok: boolean;
  data?: T;
  error?: {
    code: string;
    message: string;
    details?: unknown;
  };
}

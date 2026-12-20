import type {
  Address,
  AdminProfile,
  ApplicationSettings,
  Appointment,
  AuditEvent,
  Cart,
  Category,
  Consultation,
  CustomerProfile,
  DoctorProfile,
  ImportJob,
  IntelligenceCacheEntry,
  InventoryBatch,
  Manufacturer,
  MedicalRecord,
  MedicineProduct,
  MedicineReference,
  Notification,
  Order,
  PatientProfile,
  Payment,
  Permission,
  PharmacistProfile,
  Prescription,
  PrescriptionReview,
  ProductImage,
  Role,
  Session,
  StockMovement,
  Supplier,
  SupportTicket,
  User,
  Wishlist,
} from "@/types/domain";
import { FileRepository } from "@/server/storage/file-repository";

export const repos = {
  users: new FileRepository<User>({
    collection: "users",
    uniqueFields: ["email"],
  }),
  roles: new FileRepository<Role>({
    collection: "roles",
    uniqueFields: ["slug"],
  }),
  permissions: new FileRepository<Permission>({
    collection: "permissions",
    uniqueFields: ["key"],
  }),
  sessions: new FileRepository<Session>({
    collection: "sessions",
    uniqueFields: ["tokenHash"],
  }),
  customers: new FileRepository<CustomerProfile>({
    collection: "customers",
    uniqueFields: ["userId"],
  }),
  patients: new FileRepository<PatientProfile>({
    collection: "patients",
    uniqueFields: ["userId"],
  }),
  doctors: new FileRepository<DoctorProfile>({
    collection: "doctors",
    uniqueFields: ["userId"],
  }),
  pharmacists: new FileRepository<PharmacistProfile>({
    collection: "pharmacists",
    uniqueFields: ["userId"],
  }),
  administrators: new FileRepository<AdminProfile>({
    collection: "administrators",
    uniqueFields: ["userId"],
  }),
  medicineReferences: new FileRepository<MedicineReference>({
    collection: "medicine_references",
  }),
  medicineProducts: new FileRepository<MedicineProduct>({
    collection: "medicine_products",
    uniqueFields: ["sku", "slug"],
  }),
  productImages: new FileRepository<ProductImage>({
    collection: "product_images",
  }),
  categories: new FileRepository<Category>({
    collection: "categories",
    uniqueFields: ["slug"],
  }),
  manufacturers: new FileRepository<Manufacturer>({
    collection: "manufacturers",
    uniqueFields: ["name"],
  }),
  suppliers: new FileRepository<Supplier>({
    collection: "suppliers",
  }),
  inventoryBatches: new FileRepository<InventoryBatch>({
    collection: "inventory_batches",
  }),
  stockMovements: new FileRepository<StockMovement>({
    collection: "stock_movements",
  }),
  appointments: new FileRepository<Appointment>({
    collection: "appointments",
    uniqueFields: ["appointmentCode"],
  }),
  consultations: new FileRepository<Consultation>({
    collection: "consultations",
    uniqueFields: ["appointmentId"],
  }),
  medicalRecords: new FileRepository<MedicalRecord>({
    collection: "medical_records",
  }),
  prescriptions: new FileRepository<Prescription>({
    collection: "prescriptions",
    uniqueFields: ["prescriptionCode"],
  }),
  prescriptionReviews: new FileRepository<PrescriptionReview>({
    collection: "prescription_reviews",
  }),
  carts: new FileRepository<Cart>({
    collection: "carts",
    uniqueFields: ["userId"],
  }),
  wishlists: new FileRepository<Wishlist>({
    collection: "wishlists",
    uniqueFields: ["userId"],
  }),
  orders: new FileRepository<Order>({
    collection: "orders",
    uniqueFields: ["orderNumber"],
  }),
  payments: new FileRepository<Payment>({
    collection: "payments",
  }),
  addresses: new FileRepository<Address>({
    collection: "addresses",
  }),
  notifications: new FileRepository<Notification>({
    collection: "notifications",
  }),
  supportTickets: new FileRepository<SupportTicket>({
    collection: "support_tickets",
    uniqueFields: ["ticketNumber"],
  }),
  intelligenceCache: new FileRepository<IntelligenceCacheEntry>({
    collection: "intelligence_cache",
    uniqueFields: ["cacheKey"],
  }),
  importJobs: new FileRepository<ImportJob>({
    collection: "import_jobs",
    uniqueFields: ["jobCode"],
  }),
  auditEvents: new FileRepository<AuditEvent>({
    collection: "audit_events",
  }),
  settings: new FileRepository<ApplicationSettings>({
    collection: "application_settings",
    uniqueFields: ["key"],
  }),
} as const;

export type RepositoryMap = typeof repos;

export function invalidateAllRepositoryCaches(): void {
  for (const repo of Object.values(repos)) {
    repo.invalidateCache();
  }
}

export async function validateAllRepositories(): Promise<
  Array<{ collection: string; valid: boolean; recordCount: number; errors: string[] }>
> {
  const results = [];
  for (const repo of Object.values(repos)) {
    results.push(await repo.validateIntegrity());
  }
  return results;
}

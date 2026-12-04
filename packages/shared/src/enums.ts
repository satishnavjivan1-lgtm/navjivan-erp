export const USER_ROLES = [
  'SUPER_ADMIN',
  'COMMITTEE_ADMIN',
  'RESIDENT',
  'SECURITY_GUARD',
] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const RESIDENT_TYPES = ['OWNER', 'TENANT', 'FAMILY_MEMBER'] as const;
export type ResidentType = (typeof RESIDENT_TYPES)[number];

export const COMMITTEE_ROLES = [
  'CHAIRMAN',
  'SECRETARY',
  'TREASURER',
  'MEMBER',
] as const;
export type CommitteeRole = (typeof COMMITTEE_ROLES)[number];

export const VISITOR_TYPES = ['GUEST', 'DELIVERY', 'CAB', 'SERVICE'] as const;
export type VisitorType = (typeof VISITOR_TYPES)[number];

export const GATE_PASS_STATUSES = [
  'ACTIVE',
  'USED',
  'EXPIRED',
  'CANCELLED',
] as const;
export type GatePassStatus = (typeof GATE_PASS_STATUSES)[number];

export const VISITOR_LOG_STATUSES = [
  'PENDING_APPROVAL',
  'APPROVED',
  'DENIED',
  'LEAVE_AT_GATE',
  'CHECKED_IN',
  'CHECKED_OUT',
] as const;
export type VisitorLogStatus = (typeof VISITOR_LOG_STATUSES)[number];

export const DAILY_HELP_CATEGORIES = [
  'COOK',
  'MAID',
  'NANNY',
  'STAFF',
  'MILKMAN',
  'DRIVER',
  'CAR_CLEANER',
] as const;
export type DailyHelpCategory = (typeof DAILY_HELP_CATEGORIES)[number];

export const INVOICE_STATUSES = ['DUE', 'PARTIAL', 'PAID', 'OVERDUE'] as const;
export type InvoiceStatus = (typeof INVOICE_STATUSES)[number];

export const LEDGER_DIRECTIONS = ['DEBIT', 'CREDIT'] as const;
export type LedgerDirection = (typeof LEDGER_DIRECTIONS)[number];

export const PAYMENT_PROOF_STATUSES = [
  'PENDING',
  'APPROVED',
  'REJECTED',
] as const;
export type PaymentProofStatus = (typeof PAYMENT_PROOF_STATUSES)[number];

export const CONTACT_CATEGORIES = [
  'EMERGENCY',
  'SECURITY',
  'HOUSEKEEPING',
  'CAR_CLEANING',
  'MAINTENANCE',
] as const;
export type ContactCategory = (typeof CONTACT_CATEGORIES)[number];

export const POST_CATEGORIES = [
  'FORUM',
  'NOTICE',
  'MARKETPLACE',
  'PROPERTIES',
  'POLL',
] as const;
export type PostCategory = (typeof POST_CATEGORIES)[number];

export const TICKET_STATUSES = [
  'OPEN',
  'IN_PROGRESS',
  'RESOLVED',
  'CLOSED',
] as const;
export type TicketStatus = (typeof TICKET_STATUSES)[number];

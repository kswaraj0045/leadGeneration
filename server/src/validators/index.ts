import { z } from 'zod';

export const registerSchema = z.object({
  email: z.string().email('Valid work email is required'),
  password: z.string().min(8, 'Password must be at least 8 characters long'),
  fullName: z.string().min(2, 'Full name is required'),
  organizationName: z.string().min(2, 'Organization name is required'),
  country: z.string().optional().default('India'),
});

export const loginSchema = z.object({
  email: z.string().email('Valid email is required'),
  password: z.string().min(1, 'Password is required'),
});

export const companyQuerySchema = z.object({
  q: z.string().optional(),
  name: z.string().optional(),
  industry: z.string().optional(),
  category: z.string().optional(),
  companyType: z.string().optional(),
  country: z.string().optional(),
  service: z.string().optional(),
  product: z.string().optional(),
  certification: z.string().optional(),
  verificationStatus: z.enum(['UNVERIFIED', 'CLAIMED', 'VERIFIED']).optional(),
  excludeExisting: z
    .union([z.boolean(), z.string()])
    .optional()
    .transform((v) => v === true || v === 'true'),
  page: z.coerce.number().int().positive().optional().default(1),
  limit: z.coerce.number().int().positive().max(100).optional().default(12),
  sortBy: z.enum(['name', 'yearEstablished', 'createdAt']).optional().default('createdAt'),
  sortOrder: z.enum(['asc', 'desc']).optional().default('desc'),
});

export const matchingQuerySchema = z.object({
  targetServices: z.array(z.string()).optional().default([]),
  targetProducts: z.array(z.string()).optional().default([]),
  targetCapabilities: z.array(z.string()).optional().default([]),
  preferredCountries: z.array(z.string()).optional().default([]),
  preferredIndustries: z.array(z.string()).optional().default([]),
  requiredCertifications: z.array(z.string()).optional().default([]),
  excludeExisting: z.boolean().optional().default(false),
  customWeights: z
    .object({
      capabilities: z.number().min(0).max(1).optional(),
      products: z.number().min(0).max(1).optional(),
      industry: z.number().min(0).max(1).optional(),
      location: z.number().min(0).max(1).optional(),
      certifications: z.number().min(0).max(1).optional(),
    })
    .optional(),
});

export const saveCompanySchema = z.object({
  companyId: z.string().min(1, 'Company ID is required'),
  status: z
    .enum(['IDENTIFIED', 'EVALUATING', 'CONTACTED', 'APPROVED', 'DISQUALIFIED', 'PARTNER', 'SUPPLIER', 'ARCHIVED'])
    .optional()
    .default('EVALUATING'),
  notes: z.string().optional(),
  tags: z.string().optional(),
});

export const updateSavedCompanySchema = z.object({
  status: z
    .enum(['IDENTIFIED', 'EVALUATING', 'CONTACTED', 'APPROVED', 'DISQUALIFIED', 'PARTNER', 'SUPPLIER', 'ARCHIVED'])
    .optional(),
  notes: z.string().optional(),
  tags: z.string().optional(),
});

export const updateProfileSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name must be at least 2 characters').max(120),
  bookingLink: z.string().trim().url('Valid calendar/booking URL required').optional().or(z.literal('')),
});

export const updatePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required'),
  newPassword: z.string().min(8, 'New password must be at least 8 characters long').max(128),
});

export const upgradeRequestSchema = z.object({
  requestedPlanCode: z.enum(['PRO', 'ENTERPRISE']),
  notes: z.string().max(1000).optional(),
});

export const reviewUpgradeRequestSchema = z.object({
  status: z.enum(['APPROVED', 'REJECTED']),
  notes: z.string().max(1000).optional(),
});

export const contactQuerySchema = z.object({
  q: z.string().optional(),
  companyId: z.string().optional(),
  jobTitle: z.string().optional(),
  seniority: z.enum(['C_LEVEL', 'VP', 'DIRECTOR', 'MANAGER', 'ENGINEER']).optional(),
  department: z.string().optional(),
  verifiedEmailOnly: z
    .union([z.boolean(), z.string()])
    .optional()
    .transform((v) => v === true || v === 'true'),
  country: z.string().optional(),
  page: z.coerce.number().int().positive().optional().default(1),
  limit: z.coerce.number().int().positive().max(100).optional().default(12),
});

export const assignLeadSchema = z.object({
  ownerUserId: z.string().nullable(),
});

export const leadActivitySchema = z.object({
  activityType: z
    .enum(['NOTE_ADDED', 'STAGE_CHANGED', 'CONTACT_REVEALED', 'OUTREACH_DRAFTED', 'CRM_PUSHED'])
    .optional()
    .default('NOTE_ADDED'),
  description: z.string().trim().min(1, 'Description is required').max(1000),
});

export const savedSearchSchema = z.object({
  name: z.string().min(1, 'Name is required'),
  queryParams: z.record(z.any()),
  alertFrequency: z.enum(['NONE', 'DAILY', 'WEEKLY']).optional().default('NONE'),
});

export const verifyCompanySchema = z.object({
  status: z.enum(['UNVERIFIED', 'CLAIMED', 'VERIFIED']),
  notes: z.string().optional(),
});

export const companyCreateUpdateSchema = z.object({
  name: z.string().min(2, 'Company name is required'),
  description: z.string().min(10, 'Detailed description is required'),
  categoryId: z.string().min(1, 'Valid category is required'),
  companyType: z.string().min(2, 'Company type is required'),
  hqCity: z.string().min(2, 'City is required'),
  hqState: z.string().min(2, 'State or province is required'),
  hqCountry: z.string().min(2, 'Country is required'),
  website: z.string().url().optional().or(z.literal('')),
  contactEmail: z.string().email().optional().or(z.literal('')),
  contactPhone: z.string().optional().or(z.literal('')),
  employeeCountRange: z.string().optional(),
  yearEstablished: z.number().int().optional(),
  revenueRange: z.string().optional(),
  verificationStatus: z.enum(['UNVERIFIED', 'CLAIMED', 'VERIFIED']).optional(),
  verificationNotes: z.string().optional(),
  dataSource: z.string().optional(),
  isDemonstration: z.boolean().optional(),
  products: z.array(z.object({ name: z.string(), category: z.string().optional(), description: z.string().optional(), partNumberOrSpec: z.string().optional() })).optional(),
  services: z.array(z.object({ name: z.string(), category: z.string().optional(), description: z.string().optional(), capabilityLevel: z.string().optional() })).optional(),
  capabilities: z.array(z.object({ capabilityType: z.string(), name: z.string(), specifications: z.string().optional() })).optional(),
  certifications: z.array(z.object({ name: z.string(), issuingBody: z.string().optional(), validUntil: z.string().optional() })).optional(),
  industriesServed: z.array(z.string()).optional(),
  supplyNeeds: z.array(z.object({ needType: z.string(), description: z.string() })).optional(),
});

export const createOpportunitySchema = z.object({
  title: z.string().trim().min(5, 'Title must be at least 5 characters').max(200),
  summary: z.string().trim().min(10, 'Summary must be at least 10 characters').max(3000),
  vertical: z.string().trim().min(2, 'Vertical is required').max(120),
  buyerType: z.string().trim().max(120).optional().default('OEM / System Integrator'),
  targetGeometry: z.string().trim().min(2, 'Technical specifications required').max(500),
  requiredServices: z.array(z.string().trim().min(1)).optional().default([]),
  requiredProducts: z.array(z.string().trim().min(1)).optional().default([]),
  certificationsRequired: z.array(z.string().trim().min(1)).optional().default([]),
  preferredCountries: z.array(z.string().trim().min(1)).optional().default([]),
  volumeRequirement: z.string().trim().min(2, 'Volume requirement is required').max(200),
  budgetRange: z.string().trim().max(120).optional(),
  deadline: z.string().optional(),
});

export const createProposalSchema = z.object({
  message: z.string().trim().min(10, 'Proposal message must be at least 10 characters').max(3000),
  estimatedLeadTime: z.string().trim().max(120).optional(),
  quotedUnitPrice: z.string().trim().max(120).optional(),
  companyId: z.string().optional(),
});

export const updateOpportunityStatusSchema = z.object({
  status: z.enum(['OPEN', 'REVIEWING', 'SOURCED', 'CLOSED']),
});

export const updateProposalStatusSchema = z.object({
  status: z.enum(['SUBMITTED', 'SHORTLISTED', 'ACCEPTED', 'DECLINED']),
});

export const createTeamInviteSchema = z.object({
  email: z.string().trim().email('Valid email is required').toLowerCase(),
  role: z.enum(['COMPANY_ADMIN', 'COMPANY_USER']).optional().default('COMPANY_USER'),
});

export const acceptInviteSchema = z.object({
  token: z.string().min(8, 'Invite token is required'),
  fullName: z.string().trim().min(2).max(120).optional(),
  password: z.string().min(8).max(128).optional(),
});

export const claimCompanySchema = z.object({
  workEmail: z.string().trim().email('Valid corporate email is required').toLowerCase(),
  roleAtCompany: z.string().trim().min(2, 'Your role at the company is required').max(120),
  evidenceNotes: z.string().trim().max(1000).optional(),
});

export const verifyClaimEmailSchema = z.object({
  token: z.string().min(6, 'Verification token is required'),
});

export const reviewClaimSchema = z.object({
  status: z.enum(['APPROVED', 'REJECTED']),
  reviewNotes: z.string().trim().max(1000).optional(),
});

export const grantCreditsSchema = z.object({
  organizationId: z.string().min(1),
  amount: z.coerce.number().int().min(1).max(10000),
  creditType: z.enum(['REVEAL', 'GENERAL']).optional().default('REVEAL'),
  notes: z.string().trim().max(500).optional(),
});

export const createWebhookSchema = z.object({
  url: z.string().url('Valid HTTPS or HTTP webhook URL is required'),
  description: z.string().trim().max(250).optional(),
  events: z
    .array(z.enum(['lead.saved', 'contact.revealed', 'rfq.matched', 'crm.pushed']))
    .min(1, 'Select at least one webhook event'),
});

export const createApiKeySchema = z.object({
  name: z.string().trim().min(2, 'Key name is required').max(80),
  scopes: z
    .array(z.string().min(1))
    .optional()
    .default(['companies:read', 'contacts:read', 'matching:run', 'analytics:read']),
});

export const connectCrmSchema = z.object({
  accessToken: z.string().trim().min(6, 'HubSpot access token or OAuth code is required'),
  refreshToken: z.string().trim().optional(),
  portalId: z.string().trim().max(80).optional(),
  fieldMapping: z.record(z.string()).optional(),
});

export const crmMappingSchema = z.object({
  fieldMapping: z.record(z.string()),
});

export const pushCrmSchema = z.object({
  companyId: z.string().min(1, 'Company ID is required'),
});

export const optOutSchema = z.object({
  workEmail: z.string().trim().email('Valid email address is required').toLowerCase(),
  reason: z.string().trim().max(500).optional(),
});

export const parsePromptSchema = z.object({
  prompt: z.string().trim().min(5, 'Describe your sourcing requirement or paste spec text (min 5 characters)').max(5000),
});

export const draftOutreachSchema = z.object({
  valueProposition: z.string().trim().max(1000).optional(),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email('Valid email is required').toLowerCase(),
});

export const resetPasswordSchema = z.object({
  token: z.string().min(8, 'Reset token is required'),
  newPassword: z.string().min(8, 'New password must be at least 8 characters long').max(128),
});

export const verifyEmailSchema = z.object({
  token: z.string().min(8, 'Verification token is required'),
});

export const icpProfileSchema = z.object({
  name: z.string().trim().min(2, 'ICP name is required').max(120),
  isActive: z.boolean().optional().default(true),
  targetIndustries: z.array(z.string().trim()).optional().default([]),
  targetCategories: z.array(z.string().trim()).optional().default([]),
  targetCountries: z.array(z.string().trim()).optional().default([]),
  employeeRanges: z.array(z.string().trim()).optional().default([]),
  requiredCapabilities: z.array(z.string().trim()).optional().default([]),
  requiredCertifications: z.array(z.string().trim()).optional().default([]),
  targetSeniorities: z.array(z.string().trim()).optional().default([]),
  targetDepartments: z.array(z.string().trim()).optional().default([]),
});

export const exclusionImportSchema = z.object({
  domainsText: z.string().optional(),
  companyId: z.string().optional(),
  companyName: z.string().optional(),
  reason: z.string().trim().max(300).optional(),
});

export const enrichListSchema = z.object({
  csvContent: z.string().min(3, 'CSV content is required'),
  autoRevealTopContact: z.boolean().optional().default(false),
});

export const sequenceStepInputSchema = z.object({
  stepOrder: z.coerce.number().int().min(1).max(20),
  delayDays: z.coerce.number().int().min(0).max(90).default(0),
  subjectTemplate: z.string().trim().min(3).max(300),
  bodyTemplate: z.string().trim().min(10).max(5000),
});

export const sequenceCreateSchema = z.object({
  name: z.string().trim().min(2).max(160),
  description: z.string().trim().max(500).optional(),
  isActive: z.boolean().optional().default(true),
  steps: z.array(sequenceStepInputSchema).min(1, 'At least one step is required'),
});

export const enrollContactSchema = z.object({
  contactId: z.string().min(1),
});

export const reportOutdatedSchema = z.object({
  reason: z.enum(['EMAIL_BOUNCED', 'LEFT_COMPANY', 'WRONG_TITLE', 'INCORRECT_PHONE']),
  notes: z.string().trim().max(500).optional(),
});

export const createShortlistSchema = z.object({
  title: z.string().trim().min(2).max(160),
  notes: z.string().trim().max(1000).optional(),
  companyIds: z.array(z.string().min(1)).min(1, 'Select at least one company'),
  expiresInDays: z.coerce.number().int().min(1).max(365).optional(),
});

export const opportunityMessageSchema = z.object({
  body: z.string().trim().min(2, 'Message body is required').max(3000),
});

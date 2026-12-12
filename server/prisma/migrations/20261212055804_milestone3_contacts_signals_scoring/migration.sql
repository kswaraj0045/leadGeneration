-- DropIndex
DROP INDEX "company_name_trgm_idx";

-- DropIndex
DROP INDEX "capability_name_trgm_idx";

-- DropIndex
DROP INDEX "product_name_trgm_idx";

-- DropIndex
DROP INDEX "service_name_trgm_idx";

-- AlterTable
ALTER TABLE "MonthlyUsage" ADD COLUMN     "revealsUsed" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "SavedCompany" ADD COLUMN     "leadScore" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "ownerUserId" TEXT;

-- AlterTable
ALTER TABLE "SubscriptionPlan" ADD COLUMN     "maxMonthlyReveals" INTEGER NOT NULL DEFAULT 10;

-- CreateTable
CREATE TABLE "Contact" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "fullName" TEXT NOT NULL,
    "jobTitle" TEXT NOT NULL,
    "department" TEXT NOT NULL,
    "seniority" TEXT NOT NULL,
    "workEmail" TEXT,
    "emailStatus" TEXT NOT NULL DEFAULT 'UNVERIFIED',
    "directPhone" TEXT,
    "linkedinUrl" TEXT,
    "lastVerifiedAt" TIMESTAMP(3),
    "dataSource" TEXT NOT NULL DEFAULT 'Public Corporate Profile',
    "isSuppressed" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Contact_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ContactReveal" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "contactId" TEXT NOT NULL,
    "creditsCharged" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ContactReveal_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "IntentSignal" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "signalType" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "sourceUrl" TEXT,
    "signalDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "strengthScore" INTEGER NOT NULL DEFAULT 50,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "IntentSignal_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LeadActivity" (
    "id" TEXT NOT NULL,
    "savedCompanyId" TEXT NOT NULL,
    "userId" TEXT,
    "activityType" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LeadActivity_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Contact_companyId_idx" ON "Contact"("companyId");

-- CreateIndex
CREATE INDEX "Contact_seniority_idx" ON "Contact"("seniority");

-- CreateIndex
CREATE INDEX "Contact_department_idx" ON "Contact"("department");

-- CreateIndex
CREATE INDEX "Contact_emailStatus_idx" ON "Contact"("emailStatus");

-- CreateIndex
CREATE INDEX "Contact_isSuppressed_idx" ON "Contact"("isSuppressed");

-- CreateIndex
CREATE INDEX "ContactReveal_organizationId_idx" ON "ContactReveal"("organizationId");

-- CreateIndex
CREATE INDEX "ContactReveal_contactId_idx" ON "ContactReveal"("contactId");

-- CreateIndex
CREATE UNIQUE INDEX "ContactReveal_organizationId_contactId_key" ON "ContactReveal"("organizationId", "contactId");

-- CreateIndex
CREATE INDEX "IntentSignal_companyId_idx" ON "IntentSignal"("companyId");

-- CreateIndex
CREATE INDEX "IntentSignal_signalType_idx" ON "IntentSignal"("signalType");

-- CreateIndex
CREATE INDEX "IntentSignal_signalDate_idx" ON "IntentSignal"("signalDate");

-- CreateIndex
CREATE INDEX "LeadActivity_savedCompanyId_idx" ON "LeadActivity"("savedCompanyId");

-- CreateIndex
CREATE INDEX "LeadActivity_createdAt_idx" ON "LeadActivity"("createdAt");

-- CreateIndex
CREATE INDEX "SavedCompany_ownerUserId_idx" ON "SavedCompany"("ownerUserId");

-- AddForeignKey
ALTER TABLE "SavedCompany" ADD CONSTRAINT "SavedCompany_ownerUserId_fkey" FOREIGN KEY ("ownerUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Contact" ADD CONSTRAINT "Contact_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ContactReveal" ADD CONSTRAINT "ContactReveal_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ContactReveal" ADD CONSTRAINT "ContactReveal_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ContactReveal" ADD CONSTRAINT "ContactReveal_contactId_fkey" FOREIGN KEY ("contactId") REFERENCES "Contact"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "IntentSignal" ADD CONSTRAINT "IntentSignal_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LeadActivity" ADD CONSTRAINT "LeadActivity_savedCompanyId_fkey" FOREIGN KEY ("savedCompanyId") REFERENCES "SavedCompany"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LeadActivity" ADD CONSTRAINT "LeadActivity_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

import prisma from '../lib/prisma.js';
import { config } from '../config/index.js';
import { EmailService } from './emailService.js';
import { parseJsonObject, toJsonString } from '../lib/json.js';

export const B2B_SEQUENCE_TEMPLATES = [
  {
    id: 'vendor-qualification',
    name: 'Vendor Qualification & Audit Inquiry',
    description: 'Two-step procurement outreach to qualify capabilities, certifications, and capacity.',
    steps: [
      {
        stepOrder: 1,
        delayDays: 0,
        subjectTemplate: 'Supplier Qualification Inquiry: {{companyName}} ({{capability}})',
        bodyTemplate:
          'Hi {{firstName}},\n\nOur sourcing engineering team is qualifying partners with {{capability}} capabilities and reviewed {{companyName}}\'s profile on VIASET.\n\nCould you share current production lead times and QA documentation? You can also book a quick slot here: {{bookingLink}}',
      },
      {
        stepOrder: 2,
        delayDays: 4,
        subjectTemplate: 'Follow-up: Technical qualification for {{companyName}}',
        bodyTemplate:
          'Hi {{firstName}},\n\nFollowing up on our vendor qualification request for {{companyName}}. Let us know the right technical contact if someone else handles new OEM RFQs.\n\nSchedule directly: {{bookingLink}}',
      },
    ],
  },
  {
    id: 'component-sales-pitch',
    name: 'Component Sales & Design-In Pitch',
    description: 'Executive outreach for semiconductor/component sales teams targeting OEMs.',
    steps: [
      {
        stepOrder: 1,
        delayDays: 0,
        subjectTemplate: 'Supply continuity & pricing for {{companyName}}',
        bodyTemplate:
          'Hi {{firstName}},\n\nWe noticed {{companyName}}\'s recent growth in {{capability}} and wanted to introduce direct factory pricing and guaranteed allocation for upcoming BOM cycles.\n\nHappy to share samples or compare lead times: {{bookingLink}}',
      },
      {
        stepOrder: 2,
        delayDays: 5,
        subjectTemplate: 'Quick sample & datasheet check — {{companyName}}',
        bodyTemplate:
          'Hi {{firstName}},\n\nChecking back in case your hardware or procurement team is benchmarking secondary sources for Q3/Q4 builds.',
      },
    ],
  },
  {
    id: 'capacity-inquiry',
    name: 'Foundry / EMS Capacity Reservation',
    description: 'Fast capacity check for wafer fab, OSAT packaging, or turnkey SMT lines.',
    steps: [
      {
        stepOrder: 1,
        delayDays: 0,
        subjectTemplate: 'Q3/Q4 Manufacturing Capacity Availability — {{companyName}}',
        bodyTemplate:
          'Hi {{firstName}},\n\nWe are evaluating {{companyName}} for an upcoming program requiring {{capability}}. Are you currently accepting new pilot/production allocations?\n\nBook a 15-min review: {{bookingLink}}',
      },
    ],
  },
];

function renderTemplate(template: string, vars: Record<string, string>): string {
  return template
    .replace(/\{\{\s*firstName\s*\}\}/gi, vars.firstName || 'there')
    .replace(/\{\{\s*companyName\s*\}\}/gi, vars.companyName || 'your team')
    .replace(/\{\{\s*capability\s*\}\}/gi, vars.capability || 'electronics manufacturing')
    .replace(/\{\{\s*bookingLink\s*\}\}/gi, vars.bookingLink || config.clientUrl);
}

export class SequenceService {
  static async listSequences(organizationId: string) {
    const sequences = await prisma.outreachSequence.findMany({
      where: { organizationId },
      orderBy: { createdAt: 'desc' },
      include: {
        steps: { orderBy: { stepOrder: 'asc' } },
        enrollments: {
          include: {
            contact: {
              select: {
                id: true,
                fullName: true,
                jobTitle: true,
                workEmail: true,
                company: { select: { id: true, name: true } },
              },
            },
            events: { orderBy: { createdAt: 'desc' } },
          },
          orderBy: { updatedAt: 'desc' },
        },
      },
    });

    return sequences.map((seq) => ({
      ...seq,
      enrollments: seq.enrollments.map((en) => ({
        ...en,
        events: en.events.map((ev) => ({
          ...ev,
          metadata: ev.metadata ? parseJsonObject(ev.metadata) : null,
        })),
      })),
    }));
  }

  static async createSequence(
    organizationId: string,
    userId: string,
    data: {
      name: string;
      description?: string;
      isActive?: boolean;
      steps: { stepOrder: number; delayDays: number; subjectTemplate: string; bodyTemplate: string }[];
    }
  ) {
    const sortedSteps = [...data.steps].sort((a, b) => a.stepOrder - b.stepOrder);
    return prisma.outreachSequence.create({
      data: {
        organizationId,
        createdByUserId: userId,
        name: data.name,
        description: data.description || null,
        isActive: data.isActive ?? true,
        steps: {
          create: sortedSteps.map((s, idx) => ({
            stepOrder: idx + 1,
            delayDays: s.delayDays,
            subjectTemplate: s.subjectTemplate,
            bodyTemplate: s.bodyTemplate,
          })),
        },
      },
      include: {
        steps: { orderBy: { stepOrder: 'asc' } },
      },
    });
  }

  static async enrollContact(sequenceId: string, contactId: string, organizationId: string, userId: string) {
    const [sequence, contact, revealed] = await Promise.all([
      prisma.outreachSequence.findUnique({
        where: { id: sequenceId },
        include: { steps: { orderBy: { stepOrder: 'asc' } } },
      }),
      prisma.contact.findUnique({
        where: { id: contactId },
        include: { company: true },
      }),
      prisma.contactReveal.findUnique({
        where: { organizationId_contactId: { organizationId, contactId } },
      }),
    ]);

    if (!sequence || sequence.organizationId !== organizationId) {
      throw Object.assign(new Error('Sequence not found.'), { statusCode: 404 });
    }
    if (!contact || contact.isSuppressed) {
      throw Object.assign(new Error('Contact unavailable or opted out.'), { statusCode: 404 });
    }
    if (!revealed) {
      throw Object.assign(new Error('Reveal this contact before enrolling into an outreach sequence.'), {
        statusCode: 400,
      });
    }
    if (!contact.workEmail) {
      throw Object.assign(new Error('Contact has no work email address.'), { statusCode: 400 });
    }

    const firstStep = sequence.steps[0];
    const initialNextSend = firstStep
      ? new Date(Date.now() + firstStep.delayDays * 86400000)
      : new Date();

    const enrollment = await prisma.sequenceEnrollment.upsert({
      where: { sequenceId_contactId: { sequenceId, contactId } },
      update: {
        status: 'ACTIVE',
        currentStep: 0,
        nextSendAt: initialNextSend,
      },
      create: {
        sequenceId,
        organizationId,
        contactId,
        enrolledByUserId: userId,
        status: 'ACTIVE',
        currentStep: 0,
        nextSendAt: initialNextSend,
      },
    });

    // If Step 1 has delayDays === 0, dispatch immediately
    if (firstStep && firstStep.delayDays === 0) {
      await this.processEnrollmentStep(enrollment.id);
    }

    return prisma.sequenceEnrollment.findUnique({
      where: { id: enrollment.id },
      include: {
        contact: { select: { id: true, fullName: true, workEmail: true } },
        events: { orderBy: { createdAt: 'desc' } },
      },
    });
  }

  static async processEnrollmentStep(enrollmentId: string): Promise<boolean> {
    const enrollment = await prisma.sequenceEnrollment.findUnique({
      where: { id: enrollmentId },
      include: {
        sequence: { include: { steps: { orderBy: { stepOrder: 'asc' } } } },
        contact: {
          include: {
            company: {
              include: { capabilities: { take: 2 }, services: { take: 2 } },
            },
          },
        },
      },
    });

    if (!enrollment || enrollment.status !== 'ACTIVE' || !enrollment.sequence.isActive) {
      return false;
    }
    if (enrollment.contact.isSuppressed || !enrollment.contact.workEmail) {
      await prisma.sequenceEnrollment.update({
        where: { id: enrollment.id },
        data: { status: 'PAUSED' },
      });
      return false;
    }

    const nextStepIndex = enrollment.currentStep; // 0-based index of step to send next
    const step = enrollment.sequence.steps[nextStepIndex];
    if (!step) {
      await prisma.sequenceEnrollment.update({
        where: { id: enrollment.id },
        data: { status: 'COMPLETED' },
      });
      return false;
    }

    const sender = enrollment.enrolledByUserId
      ? await prisma.user.findUnique({
          where: { id: enrollment.enrolledByUserId },
          select: { bookingLink: true, fullName: true },
        })
      : null;

    const firstName = enrollment.contact.fullName.split(' ')[0];
    const capability =
      enrollment.contact.company.capabilities[0]?.name ||
      enrollment.contact.company.services[0]?.name ||
      enrollment.contact.company.companyType;

    const vars = {
      firstName,
      companyName: enrollment.contact.company.name,
      capability,
      bookingLink: sender?.bookingLink || `${config.clientUrl}/app/opportunities`,
    };

    const subject = renderTemplate(step.subjectTemplate, vars);
    const body = renderTemplate(step.bodyTemplate, vars);
    const pixelUrl = `${config.clientUrl.replace(':5173', `:${config.port}`)}/api/v1/sequences/track/open/${enrollment.id}`;
    const html = `${body.replace(/\n/g, '<br/>')}<img src="${pixelUrl}" width="1" height="1" alt="" />`;

    await EmailService.send({
      to: enrollment.contact.workEmail,
      subject,
      text: body,
      html,
    });

    const followingStep = enrollment.sequence.steps[nextStepIndex + 1];
    const nextStatus = followingStep ? 'ACTIVE' : 'COMPLETED';
    const nextSendAt = followingStep
      ? new Date(Date.now() + Math.max(1, followingStep.delayDays) * 86400000)
      : enrollment.nextSendAt;

    await prisma.$transaction([
      prisma.outreachEvent.create({
        data: {
          enrollmentId: enrollment.id,
          stepOrder: step.stepOrder,
          eventType: 'SENT',
          metadata: toJsonString({ subject, to: enrollment.contact.workEmail }, '{}'),
        },
      }),
      prisma.sequenceEnrollment.update({
        where: { id: enrollment.id },
        data: {
          currentStep: nextStepIndex + 1,
          lastSentAt: new Date(),
          nextSendAt,
          status: nextStatus,
        },
      }),
    ]);

    return true;
  }

  static async processDueSequenceSteps(): Promise<number> {
    const due = await prisma.sequenceEnrollment.findMany({
      where: {
        status: 'ACTIVE',
        nextSendAt: { lte: new Date() },
      },
      take: 50,
      select: { id: true },
    });

    let count = 0;
    for (const item of due) {
      const sent = await this.processEnrollmentStep(item.id);
      if (sent) count++;
    }
    return count;
  }

  static async recordEvent(
    enrollmentId: string,
    eventType: 'OPENED' | 'CLICKED' | 'REPLIED' | 'BOUNCED',
    metadata?: Record<string, any>
  ) {
    const enrollment = await prisma.sequenceEnrollment.findUnique({
      where: { id: enrollmentId },
      include: { contact: { include: { company: true } } },
    });
    if (!enrollment) {
      throw Object.assign(new Error('Enrollment not found.'), { statusCode: 404 });
    }

    await prisma.$transaction(async (tx) => {
      await tx.outreachEvent.create({
        data: {
          enrollmentId: enrollment.id,
          stepOrder: Math.max(1, enrollment.currentStep),
          eventType,
          metadata: toJsonString(metadata || {}, '{}'),
        },
      });

      if (eventType === 'REPLIED') {
        await tx.sequenceEnrollment.update({
          where: { id: enrollment.id },
          data: { status: 'REPLIED', repliedAt: new Date() },
        });

        // Auto-update SavedCompany pipeline stage to CONTACTED and log LeadActivity
        const existingSaved = await tx.savedCompany.findUnique({
          where: {
            organizationId_companyId: {
              organizationId: enrollment.organizationId,
              companyId: enrollment.contact.companyId,
            },
          },
        });

        let savedId = existingSaved?.id;
        if (existingSaved) {
          if (existingSaved.status === 'IDENTIFIED' || existingSaved.status === 'EVALUATING') {
            await tx.savedCompany.update({
              where: { id: existingSaved.id },
              data: { status: 'CONTACTED' },
            });
          }
        } else if (enrollment.enrolledByUserId) {
          const createdSaved = await tx.savedCompany.create({
            data: {
              organizationId: enrollment.organizationId,
              userId: enrollment.enrolledByUserId,
              ownerUserId: enrollment.enrolledByUserId,
              companyId: enrollment.contact.companyId,
              status: 'CONTACTED',
              leadScore: 75,
              notes: `Auto-saved after ${enrollment.contact.fullName} replied to outreach sequence.`,
            },
          });
          savedId = createdSaved.id;
        }

        if (savedId) {
          await tx.leadActivity.create({
            data: {
              savedCompanyId: savedId,
              userId: enrollment.enrolledByUserId,
              activityType: 'STAGE_CHANGED',
              description: `Prospect ${enrollment.contact.fullName} replied to outreach sequence — sequence auto-stopped and stage set to CONTACTED.`,
            },
          });
        }
      } else if (eventType === 'BOUNCED') {
        await tx.sequenceEnrollment.update({
          where: { id: enrollment.id },
          data: { status: 'BOUNCED' },
        });
      }
    });

    return prisma.sequenceEnrollment.findUnique({
      where: { id: enrollmentId },
      include: { events: { orderBy: { createdAt: 'desc' } } },
    });
  }
}

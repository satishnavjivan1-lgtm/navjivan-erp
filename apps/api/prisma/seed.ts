import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { hashPassword } from '../src/lib/password';

const prisma = new PrismaClient();

const BLOCK_CONFIG: Array<{ name: string; floors: number; flatsPerFloor: number }> = [
  { name: 'A', floors: 10, flatsPerFloor: 4 },
  { name: 'B', floors: 10, flatsPerFloor: 4 },
  { name: 'C', floors: 10, flatsPerFloor: 10 },
  { name: 'D', floors: 10, flatsPerFloor: 6 },
];

function buildFlatNumbers(): Array<{
  wingName: string;
  flatNumber: string;
  floor: number;
}> {
  const result: Array<{ wingName: string; flatNumber: string; floor: number }> =
    [];
  for (const block of BLOCK_CONFIG) {
    for (let floor = 1; floor <= block.floors; floor++) {
      for (let unit = 1; unit <= block.flatsPerFloor; unit++) {
        const code = floor * 100 + unit;
        result.push({
          wingName: block.name,
          flatNumber: `${block.name}-${code}`,
          floor,
        });
      }
    }
  }
  return result;
}

async function cleanupOldFlatsAndWings(
  societyId: string,
  validFlatNumbers: Set<string>,
) {
  const existingFlats = await prisma.flat.findMany({
    where: { societyId },
    select: { id: true, flatNumber: true },
  });

  const obsoleteFlatIds = existingFlats
    .filter((f) => !validFlatNumbers.has(f.flatNumber))
    .map((f) => f.id);

  if (obsoleteFlatIds.length > 0) {
    await prisma.visitorLog.deleteMany({
      where: { flatId: { in: obsoleteFlatIds } },
    });
    await prisma.gatePass.deleteMany({
      where: { flatId: { in: obsoleteFlatIds } },
    });
    await prisma.sosAlert.deleteMany({
      where: { flatId: { in: obsoleteFlatIds } },
    });
    await prisma.offlinePaymentProof.deleteMany({
      where: { flatId: { in: obsoleteFlatIds } },
    });
    await prisma.paymentTransaction.deleteMany({
      where: { flatId: { in: obsoleteFlatIds } },
    });
    await prisma.ledgerEntry.deleteMany({
      where: { flatId: { in: obsoleteFlatIds } },
    });
    await prisma.maintenanceInvoice.deleteMany({
      where: { flatId: { in: obsoleteFlatIds } },
    });
    await prisma.helpdeskTicket.deleteMany({
      where: { flatId: { in: obsoleteFlatIds } },
    });
    await prisma.amenityBooking.deleteMany({
      where: { flatId: { in: obsoleteFlatIds } },
    });
    await prisma.forumPost.deleteMany({
      where: { flatId: { in: obsoleteFlatIds } },
    });
    await prisma.propertyListing.deleteMany({
      where: { flatId: { in: obsoleteFlatIds } },
    });
    await prisma.flat.deleteMany({
      where: { id: { in: obsoleteFlatIds } },
    });
  }

  await prisma.wing.deleteMany({
    where: {
      societyId,
      name: { notIn: BLOCK_CONFIG.map((b) => b.name) },
    },
  });
}

async function seedFlatBilling(
  societyId: string,
  flatId: string,
  prefix: string,
) {
  await prisma.maintenanceInvoice.upsert({
    where: { invoiceNumber: `INV/2026/${prefix}01` },
    update: { flatId },
    create: {
      societyId,
      flatId,
      invoiceNumber: `INV/2026/${prefix}01`,
      title: 'Colour Bill',
      billingPeriod: 'Dec 2026',
      dueDate: new Date('2026-12-08T00:00:00Z'),
      totalPaise: 200000,
      paidPaise: 0,
      status: 'DUE',
      lineItems: {
        create: [
          { label: 'Exterior Building Painting Charge', amountPaise: 200000 },
        ],
      },
    },
  });

  await prisma.maintenanceInvoice.upsert({
    where: { invoiceNumber: `INV/2026/${prefix}02` },
    update: { flatId },
    create: {
      societyId,
      flatId,
      invoiceNumber: `INV/2026/${prefix}02`,
      title: 'DECEMBER 26 MAINTENANCE',
      billingPeriod: 'Dec 2026',
      dueDate: new Date('2026-12-15T00:00:00Z'),
      totalPaise: 95000,
      paidPaise: 0,
      status: 'DUE',
      lineItems: {
        create: [
          { label: 'Monthly Maintenance Charge', amountPaise: 150000 },
          { label: 'Solar Credit Adjustment', amountPaise: -55000 },
        ],
      },
    },
  });

  const existingLedgerCount = await prisma.ledgerEntry.count({
    where: { flatId },
  });
  if (existingLedgerCount === 0) {
    await prisma.ledgerEntry.createMany({
      data: [
        {
          societyId,
          flatId,
          entryDate: new Date('2026-09-14T10:00:00Z'),
          title: 'Payment Successful.',
          refNumber: `INV/${prefix}13`,
          direction: 'CREDIT',
          entryType: 'PAYMENT',
          amountPaise: 150000,
          balanceAfterPaise: 0,
        },
        {
          societyId,
          flatId,
          entryDate: new Date('2026-10-01T10:00:00Z'),
          title: 'Solar Credit',
          refNumber: `INV/${prefix}83`,
          direction: 'CREDIT',
          entryType: 'SOLAR_CREDIT',
          amountPaise: 55000,
          balanceAfterPaise: -55000,
        },
        {
          societyId,
          flatId,
          entryDate: new Date('2026-10-01T10:05:00Z'),
          title: 'October 26 Maintenance Bill for the Period of October 2026',
          refNumber: `INV/${prefix}82`,
          direction: 'DEBIT',
          entryType: 'MAINTENANCE_BILL',
          amountPaise: 150000,
          balanceAfterPaise: 95000,
        },
        {
          societyId,
          flatId,
          entryDate: new Date('2026-10-13T10:00:00Z'),
          title: 'Payment Successful.',
          refNumber: `INV/${prefix}82`,
          direction: 'CREDIT',
          entryType: 'PAYMENT',
          amountPaise: 95000,
          balanceAfterPaise: 0,
        },
        {
          societyId,
          flatId,
          entryDate: new Date('2026-11-01T10:00:00Z'),
          title: 'Solar Credit',
          refNumber: `SOLAR/${prefix}/1126`,
          direction: 'CREDIT',
          entryType: 'SOLAR_CREDIT',
          amountPaise: 58000,
          balanceAfterPaise: -58000,
        },
        {
          societyId,
          flatId,
          entryDate: new Date('2026-11-01T10:05:00Z'),
          title: 'November 26 Maintenance Bill for the Period of November 2026',
          refNumber: `INV/${prefix}43`,
          direction: 'DEBIT',
          entryType: 'MAINTENANCE_BILL',
          amountPaise: 150000,
          balanceAfterPaise: 92000,
        },
      ],
    });
  }
}

async function main() {
  console.log('Seeding Navjivan ERP database (Blocks A, B, C, D — 10 floors)...');

  const society = await prisma.society.upsert({
    where: { code: 'NAVJIVAN-01' },
    update: {},
    create: {
      name: 'Navjivan Flats',
      code: 'NAVJIVAN-01',
      address: 'Navjivan Society Road, Ahmedabad',
      city: 'Ahmedabad',
      pincode: '380015',
      guardPhone: '+919876543210',
      emergencyPhone: '112',
    },
  });

  const plannedFlats = buildFlatNumbers();
  const validFlatNumbers = new Set(plannedFlats.map((f) => f.flatNumber));

  await cleanupOldFlatsAndWings(society.id, validFlatNumbers);

  const wingIdByName = new Map<string, string>();
  for (const block of BLOCK_CONFIG) {
    const wing = await prisma.wing.upsert({
      where: { societyId_name: { societyId: society.id, name: block.name } },
      update: {},
      create: { societyId: society.id, name: block.name },
    });
    wingIdByName.set(block.name, wing.id);
  }

  const existingValidFlats = await prisma.flat.findMany({
    where: { societyId: society.id },
    select: { id: true, flatNumber: true },
  });
  const existingSet = new Set(existingValidFlats.map((f) => f.flatNumber));

  const missingFlats = plannedFlats.filter(
    (f) => !existingSet.has(f.flatNumber),
  );
  if (missingFlats.length > 0) {
    await prisma.flat.createMany({
      data: missingFlats.map((f) => ({
        societyId: society.id,
        wingId: wingIdByName.get(f.wingName)!,
        flatNumber: f.flatNumber,
        floor: f.floor,
        areaSqFt: 1110,
        unitType: '2 BHK',
      })),
    });
  }

  const allFlats = await prisma.flat.findMany({
    where: { societyId: society.id },
    select: { id: true, flatNumber: true },
  });
  const flatByNo = new Map(allFlats.map((f) => [f.flatNumber, f.id]));

  const flatA101 = flatByNo.get('A-101')!;
  const flatB101 = flatByNo.get('B-101')!;
  const flatB102 = flatByNo.get('B-102')!;
  const flatC101 = flatByNo.get('C-101')!;
  const flatD101 = flatByNo.get('D-101')!;

  const chairman = await prisma.user.upsert({
    where: { phone: '9825000001' },
    update: {
      username: 'admin',
      passwordHash: hashPassword('Admin@123'),
    },
    create: {
      phone: '9825000001',
      username: 'admin',
      passwordHash: hashPassword('Admin@123'),
      name: 'Manish Chauhan',
      role: 'COMMITTEE_ADMIN',
      profileCompletion: 100,
    },
  });

  const treasurer = await prisma.user.upsert({
    where: { phone: '9825000002' },
    update: {
      username: 'treasurer',
      passwordHash: hashPassword('Admin@123'),
    },
    create: {
      phone: '9825000002',
      username: 'treasurer',
      passwordHash: hashPassword('Admin@123'),
      name: 'Hemendra Jani',
      role: 'COMMITTEE_ADMIN',
      profileCompletion: 100,
    },
  });

  // Resident 1: Kirit Panchal (A-101 primary, B-102 secondary)
  const resident1 = await prisma.user.upsert({
    where: { phone: '9825000202' },
    update: {
      name: 'Kirit Panchal',
      username: 'resident1',
      passwordHash: hashPassword('Resident@123'),
    },
    create: {
      phone: '9825000202',
      username: 'resident1',
      passwordHash: hashPassword('Resident@123'),
      name: 'Kirit Panchal',
      role: 'RESIDENT',
      profileCompletion: 100,
    },
  });

  // Resident 2: Rajesh Patel (C-101 primary, D-101 secondary)
  const resident2 = await prisma.user.upsert({
    where: { phone: '9825000203' },
    update: {
      name: 'Rajesh Patel',
      username: 'resident2',
      passwordHash: hashPassword('Resident@123'),
    },
    create: {
      phone: '9825000203',
      username: 'resident2',
      passwordHash: hashPassword('Resident@123'),
      name: 'Rajesh Patel',
      role: 'RESIDENT',
      profileCompletion: 100,
    },
  });

  const guard = await prisma.user.upsert({
    where: { phone: '9825000999' },
    update: {
      username: 'guard',
      passwordHash: hashPassword('Guard@123'),
    },
    create: {
      phone: '9825000999',
      username: 'guard',
      passwordHash: hashPassword('Guard@123'),
      name: 'Rameshbhai Guard',
      role: 'SECURITY_GUARD',
      profileCompletion: 100,
    },
  });

  const mappings: Array<{
    userId: string;
    flatId: string;
    residentType: string;
    committeeRole: string | null;
    isPrimary: boolean;
  }> = [
    {
      userId: chairman.id,
      flatId: flatA101,
      residentType: 'OWNER',
      committeeRole: 'CHAIRMAN',
      isPrimary: true,
    },
    {
      userId: treasurer.id,
      flatId: flatB101,
      residentType: 'OWNER',
      committeeRole: 'TREASURER',
      isPrimary: true,
    },
    {
      userId: resident1.id,
      flatId: flatA101,
      residentType: 'OWNER',
      committeeRole: null,
      isPrimary: true,
    },
    {
      userId: resident1.id,
      flatId: flatB102,
      residentType: 'OWNER',
      committeeRole: null,
      isPrimary: false,
    },
    {
      userId: resident2.id,
      flatId: flatC101,
      residentType: 'OWNER',
      committeeRole: null,
      isPrimary: true,
    },
    {
      userId: resident2.id,
      flatId: flatD101,
      residentType: 'OWNER',
      committeeRole: null,
      isPrimary: false,
    },
  ];

  for (const m of mappings) {
    await prisma.residentFlatMapping.upsert({
      where: { userId_flatId: { userId: m.userId, flatId: m.flatId } },
      update: {
        residentType: m.residentType,
        committeeRole: m.committeeRole,
        isPrimary: m.isPrimary,
      },
      create: m,
    });
  }

  await seedFlatBilling(society.id, flatA101, 'A101');
  await seedFlatBilling(society.id, flatC101, 'C101');

  // Society Contacts
  const contactsCount = await prisma.societyContact.count({
    where: { societyId: society.id },
  });
  if (contactsCount === 0) {
    await prisma.societyContact.createMany({
      data: [
        {
          societyId: society.id,
          category: 'EMERGENCY',
          name: 'Fire Station',
          phone: '101',
          roleTitle: 'Fire Emergency',
        },
        {
          societyId: society.id,
          category: 'SECURITY',
          name: 'Main Gate Security',
          phone: '9825000999',
          roleTitle: '24x7 Gate Guard',
        },
        {
          societyId: society.id,
          category: 'HOUSEKEEPING',
          name: 'Mina ben',
          phone: '9537947088',
          roleTitle: 'Housekeeping Staff',
        },
        {
          societyId: society.id,
          category: 'HOUSEKEEPING',
          name: 'Anjali ben',
          phone: '9986308696',
          roleTitle: 'Housekeeping Staff',
        },
        {
          societyId: society.id,
          category: 'HOUSEKEEPING',
          name: 'Sonal ben',
          phone: '7046428023',
          roleTitle: 'Housekeeping Staff',
        },
      ],
    });
  }

  // Daily Help sample entries
  const dailyHelpCount = await prisma.dailyHelp.count({
    where: { societyId: society.id },
  });
  if (dailyHelpCount === 0) {
    await prisma.dailyHelp.createMany({
      data: [
        {
          societyId: society.id,
          name: 'Amrita',
          category: 'COOK',
          experienceYears: 3,
          isVerified: true,
        },
        {
          societyId: society.id,
          name: 'Manish bhai',
          category: 'COOK',
          experienceYears: 4,
          isVerified: true,
        },
        {
          societyId: society.id,
          name: 'Rewna',
          category: 'MAID',
          experienceYears: 3,
          isVerified: true,
        },
        {
          societyId: society.id,
          name: 'Koja',
          category: 'MAID',
          experienceYears: 4,
          isVerified: true,
        },
      ],
    });
  }

  console.log(
    `Seed complete! Society: ${society.name}, Total Flats: ${allFlats.length} (Blocks A, B, C, D), Resident 1: ${resident1.phone} (A-101), Resident 2: ${resident2.phone} (C-101), Guard: ${guard.id}`,
  );
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

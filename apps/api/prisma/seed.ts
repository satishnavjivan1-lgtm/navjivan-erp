import 'dotenv/config';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding Navjivan ERP database...');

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

  const wingJ = await prisma.wing.upsert({
    where: { societyId_name: { societyId: society.id, name: 'J' } },
    update: {},
    create: { societyId: society.id, name: 'J' },
  });

  const wingO = await prisma.wing.upsert({
    where: { societyId_name: { societyId: society.id, name: 'O' } },
    update: {},
    create: { societyId: society.id, name: 'O' },
  });

  const flatJ202 = await prisma.flat.upsert({
    where: { societyId_flatNumber: { societyId: society.id, flatNumber: 'J-202' } },
    update: {},
    create: {
      societyId: society.id,
      wingId: wingJ.id,
      flatNumber: 'J-202',
      floor: 2,
      areaSqFt: 1110,
      unitType: '2 BHK',
    },
  });

  const flatO302 = await prisma.flat.upsert({
    where: { societyId_flatNumber: { societyId: society.id, flatNumber: 'O-302' } },
    update: {},
    create: {
      societyId: society.id,
      wingId: wingO.id,
      flatNumber: 'O-302',
      floor: 3,
      areaSqFt: 1110,
      unitType: '2 BHK',
    },
  });

  const chairman = await prisma.user.upsert({
    where: { phone: '9825000001' },
    update: {},
    create: {
      phone: '9825000001',
      name: 'Manish Chauhan',
      role: 'COMMITTEE_ADMIN',
      profileCompletion: 100,
    },
  });

  const treasurer = await prisma.user.upsert({
    where: { phone: '9825000002' },
    update: {},
    create: {
      phone: '9825000002',
      name: 'Hemendra Jani',
      role: 'COMMITTEE_ADMIN',
      profileCompletion: 100,
    },
  });

  const resident = await prisma.user.upsert({
    where: { phone: '9825000202' },
    update: {},
    create: {
      phone: '9825000202',
      name: 'Kirit Panchal',
      role: 'RESIDENT',
      profileCompletion: 100,
    },
  });

  const guard = await prisma.user.upsert({
    where: { phone: '9825000999' },
    update: {},
    create: {
      phone: '9825000999',
      name: 'Rameshbhai Guard',
      role: 'SECURITY_GUARD',
      profileCompletion: 100,
    },
  });

  await prisma.residentFlatMapping.upsert({
    where: { userId_flatId: { userId: chairman.id, flatId: flatJ202.id } },
    update: {},
    create: {
      userId: chairman.id,
      flatId: flatJ202.id,
      residentType: 'OWNER',
      committeeRole: 'CHAIRMAN',
      isPrimary: true,
    },
  });

  await prisma.residentFlatMapping.upsert({
    where: { userId_flatId: { userId: treasurer.id, flatId: flatO302.id } },
    update: {},
    create: {
      userId: treasurer.id,
      flatId: flatO302.id,
      residentType: 'OWNER',
      committeeRole: 'TREASURER',
      isPrimary: true,
    },
  });

  await prisma.residentFlatMapping.upsert({
    where: { userId_flatId: { userId: resident.id, flatId: flatJ202.id } },
    update: {},
    create: {
      userId: resident.id,
      flatId: flatJ202.id,
      residentType: 'OWNER',
      isPrimary: true,
    },
  });

  await prisma.residentFlatMapping.upsert({
    where: { userId_flatId: { userId: resident.id, flatId: flatO302.id } },
    update: {},
    create: {
      userId: resident.id,
      flatId: flatO302.id,
      residentType: 'OWNER',
      isPrimary: false,
    },
  });

  // Sample Invoices for J-202 totaling ₹2,950 (295000 paise)
  await prisma.maintenanceInvoice.upsert({
    where: { invoiceNumber: 'INV/2026/3601' },
    update: {},
    create: {
      societyId: society.id,
      flatId: flatJ202.id,
      invoiceNumber: 'INV/2026/3601',
      title: 'Colour Bill',
      billingPeriod: 'Dec 2026',
      dueDate: new Date('2026-12-08T00:00:00Z'),
      totalPaise: 200000,
      paidPaise: 0,
      status: 'DUE',
      lineItems: {
        create: [{ label: 'Exterior Building Painting Charge', amountPaise: 200000 }],
      },
    },
  });

  await prisma.maintenanceInvoice.upsert({
    where: { invoiceNumber: 'INV/2026/3602' },
    update: {},
    create: {
      societyId: society.id,
      flatId: flatJ202.id,
      invoiceNumber: 'INV/2026/3602',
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

  // Seed sample ledger entries if empty for J-202
  const existingLedgerCount = await prisma.ledgerEntry.count({
    where: { flatId: flatJ202.id },
  });
  if (existingLedgerCount === 0) {
    await prisma.ledgerEntry.createMany({
      data: [
        {
          societyId: society.id,
          flatId: flatJ202.id,
          entryDate: new Date('2026-09-14T10:00:00Z'),
          title: 'Payment Successful.',
          refNumber: 'INV/2613',
          direction: 'CREDIT',
          entryType: 'PAYMENT',
          amountPaise: 150000,
          balanceAfterPaise: 0,
        },
        {
          societyId: society.id,
          flatId: flatJ202.id,
          entryDate: new Date('2026-10-01T10:00:00Z'),
          title: 'Solar Credit',
          refNumber: 'INV/3083',
          direction: 'CREDIT',
          entryType: 'SOLAR_CREDIT',
          amountPaise: 55000,
          balanceAfterPaise: -55000,
        },
        {
          societyId: society.id,
          flatId: flatJ202.id,
          entryDate: new Date('2026-10-01T10:05:00Z'),
          title: 'October 26 Maintenance Bill for the Period of October 2026',
          refNumber: 'INV/3082',
          direction: 'DEBIT',
          entryType: 'MAINTENANCE_BILL',
          amountPaise: 150000,
          balanceAfterPaise: 95000,
        },
        {
          societyId: society.id,
          flatId: flatJ202.id,
          entryDate: new Date('2026-10-13T10:00:00Z'),
          title: 'Payment Successful.',
          refNumber: 'INV/3082',
          direction: 'CREDIT',
          entryType: 'PAYMENT',
          amountPaise: 95000,
          balanceAfterPaise: 0,
        },
        {
          societyId: society.id,
          flatId: flatJ202.id,
          entryDate: new Date('2026-11-01T10:00:00Z'),
          title: 'Solar Credit',
          refNumber: '0001243220261101093046',
          direction: 'CREDIT',
          entryType: 'SOLAR_CREDIT',
          amountPaise: 58000,
          balanceAfterPaise: -58000,
        },
        {
          societyId: society.id,
          flatId: flatJ202.id,
          entryDate: new Date('2026-11-01T10:05:00Z'),
          title: 'November 26 Maintenance Bill for the Period of November 2026',
          refNumber: 'INV/3543',
          direction: 'DEBIT',
          entryType: 'MAINTENANCE_BILL',
          amountPaise: 150000,
          balanceAfterPaise: 92000,
        },
      ],
    });
  }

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
    `Seed complete! Society: ${society.name}, Guard ID: ${guard.id}, Resident Phone: ${resident.phone}`,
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

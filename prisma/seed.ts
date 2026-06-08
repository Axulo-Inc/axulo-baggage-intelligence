import { PrismaClient } from '@prisma/client';
import { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3';

const adapter = new PrismaBetterSqlite3({ url: 'prisma/dev.db' });
const prisma = new PrismaClient({ adapter });

async function main() {
  // 1. Create Organizations
  const airlineOrg = await prisma.organization.upsert({
    where: { slug: 'axulo-air' },
    update: {},
    create: {
      name: 'Axulo Air',
      slug: 'axulo-air',
      type: 'AIRLINE',
    },
  });

  const airportOrg = await prisma.organization.upsert({
    where: { slug: 'lhr-ops' },
    update: {},
    create: {
      name: 'LHR Hub Operations',
      slug: 'lhr-ops',
      type: 'AIRPORT',
    },
  });

  // 2. Create Airports
  const lhr = await prisma.airport.upsert({
    where: { code: 'LHR' },
    update: { organizationId: airportOrg.id },
    create: {
      code: 'LHR',
      name: 'London Heathrow Airport',
      city: 'London',
      country: 'United Kingdom',
      timezone: 'Europe/London',
      organizationId: airportOrg.id,
    },
  });

  const jfk = await prisma.airport.upsert({
    where: { code: 'JFK' },
    update: {},
    create: {
      code: 'JFK',
      name: 'John F. Kennedy International Airport',
      city: 'New York',
      country: 'USA',
      timezone: 'America/New_York',
    },
  });

  const sfo = await prisma.airport.upsert({
    where: { code: 'SFO' },
    update: {},
    create: {
      code: 'SFO',
      name: 'San Francisco International Airport',
      city: 'San Francisco',
      country: 'USA',
      timezone: 'America/Los_Angeles',
    },
  });

  // 3. Create Users
  await prisma.user.upsert({
    where: { email: 'admin@axulo.com' },
    update: {},
    create: {
      email: 'admin@axulo.com',
      name: 'System Admin',
      role: 'ADMIN',
      organizationId: airlineOrg.id,
    },
  });

  await prisma.user.upsert({
    where: { email: 'ops@axuloair.com' },
    update: {},
    create: {
      email: 'ops@axuloair.com',
      name: 'Airline Ops',
      role: 'AIRLINE_OPS',
      organizationId: airlineOrg.id,
    },
  });

  await prisma.user.upsert({
    where: { email: 'manager@lhr.com' },
    update: {},
    create: {
      email: 'manager@lhr.com',
      name: 'LHR Airport Manager',
      role: 'AIRPORT_OPS',
      organizationId: airportOrg.id,
    },
  });

  // 4. Create multiple flights for Axulo Air
  const flightsData = [
    {
      flightNumber: 'AX101',
      originId: lhr.id,
      destinationId: jfk.id,
      departureOffset: 3600000, // 1 hour from now
      duration: 8 * 3600000,
    },
    {
      flightNumber: 'AX202',
      originId: jfk.id,
      destinationId: sfo.id,
      departureOffset: 2 * 3600000, // 2 hours from now
      duration: 6 * 3600000,
    },
    {
      flightNumber: 'AX303',
      originId: sfo.id,
      destinationId: lhr.id,
      departureOffset: 4 * 3600000, // 4 hours from now
      duration: 11 * 3600000,
    }
  ];

  // Clear existing data to avoid unique constraints/FK issues
  await prisma.aIPrediction.deleteMany({});
  await prisma.incident.deleteMany({});
  await prisma.trackingEvent.deleteMany({});
  await prisma.baggage.deleteMany({});
  await prisma.flight.deleteMany({});

  for (const f of flightsData) {
    const flight = await prisma.flight.create({
      data: {
        flightNumber: f.flightNumber,
        organizationId: airlineOrg.id,
        originId: f.originId,
        destinationId: f.destinationId,
        scheduledDeparture: new Date(Date.now() + f.departureOffset),
        scheduledArrival: new Date(Date.now() + f.departureOffset + f.duration),
        status: 'SCHEDULED',
      },
    });

    const bagBatch = [];
    for (let i = 0; i < 20; i++) {
      bagBatch.push({
        tagNumber: `AX-${f.flightNumber}-${1000 + i}`,
        flightId: flight.id,
        passengerName: `Passenger ${i}`,
        status: 'CHECKED_IN',
      });
    }
    
    // Create bags
    for (const bagData of bagBatch) {
      const bag = await prisma.baggage.create({
        data: bagData
      });

      // Create a sample incident for the first bag of the first flight
      if (f.flightNumber === 'AX101' && bagData.tagNumber.endsWith('1000')) {
        await prisma.incident.create({
          data: {
            baggageId: bag.id,
            organizationId: airlineOrg.id,
            airportId: lhr.id,
            type: 'DELAYED_BAGGAGE',
            status: 'OPEN',
            description: 'Bag not found in sorting area'
          }
        });
      }
    }
  }

  console.log('Seed data created successfully with Multi-tenant Organizations and Roles.');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

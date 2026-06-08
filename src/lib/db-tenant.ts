import { PrismaClient } from '@prisma/client';
import prisma from './prisma';

/**
 * TenantManager provides scoped access to the database.
 * Every query performed through this manager is automatically filtered by organizationId.
 */
export class TenantManager {
  private organizationId: string;

  constructor(organizationId: string) {
    this.organizationId = organizationId;
  }

  // Flights are scoped to organization (if airline) or location (if airport)
  // For now, let's assume Flights have an organizationId (we should add this to schema)
  
  async getFlights() {
    return prisma.flight.findMany({
      where: {
        organizationId: this.organizationId
      },
      include: {
        baggage: true,
        origin: true,
        destination: true
      }
    });
  }

  async getBaggage(baggageId: string) {
    return prisma.baggage.findFirst({
      where: {
        id: baggageId,
        flight: {
          organizationId: this.organizationId
        }
      },
      include: {
        flight: true,
        events: true,
        incidents: true
      }
    });
  }

  async getIncidents() {
    return prisma.incident.findMany({
      where: {
        organizationId: this.organizationId
      },
      include: {
        baggage: true,
        airport: true
      }
    });
  }

  async createIncident(data: { baggageId: string, airportId?: string, type: string, description: string }) {
    return prisma.incident.create({
      data: {
        ...data,
        organizationId: this.organizationId
      }
    });
  }
}

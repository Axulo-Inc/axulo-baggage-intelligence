import prisma from '../lib/prisma';
import { Flight, Baggage } from '@prisma/client';
import { AIService } from '../services/ai';

// Simulated time advancement: 1 minute per tick
// Tick rate: every 10 seconds
const TICK_RATE = 10000; 

export class SimulationEngine {
  private interval: NodeJS.Timeout | null = null;
  private ticksSinceLastAI = 0;
  private AI_INTERVAL_TICKS = 5; // Every 5 ticks (~50s / 5 sim mins)

  async start() {
    console.log('🚀 Starting Axulo Simulation Engine...');
    this.interval = setInterval(() => this.tick(), TICK_RATE);
  }

  stop() {
    if (this.interval) {
      clearInterval(this.interval);
      this.interval = null;
    }
  }

  private async tick() {
    console.log(`[${new Date().toISOString()}] Simulation Tick...`);
    
    try {
      // 1. Load active flights (not arrived/cancelled)
      const activeFlights = await prisma.flight.findMany({
        where: {
          status: {
            notIn: ['ARRIVED', 'CANCELLED']
          }
        },
        include: {
          baggage: true
        }
      });

      for (const flight of activeFlights) {
        await this.processFlight(flight);
      }

      // 2. Check for overall terminal congestion
      await this.detectBottlenecks();

      // 3. Detect Anomaly Patterns
      await this.detectAnomalies();

      // 4. AI Prediction Inference
      this.ticksSinceLastAI++;
      if (this.ticksSinceLastAI >= this.AI_INTERVAL_TICKS) {
        await this.runAIInference(activeFlights);
        this.ticksSinceLastAI = 0;
      }

    } catch (error) {
      console.error('Simulation tick failed:', error);
    }
  }

  private async processFlight(flight: Flight & { baggage: Baggage[] }) {
    const now = new Date();
    let newStatus: string = flight.status;

    // Flight Status Transitions
    if (flight.status === 'SCHEDULED' && now >= flight.scheduledDeparture) {
      newStatus = 'DEPARTED';
      console.log(`Flight ${flight.flightNumber} has DEPARTED`);
    } else if (flight.status === 'DEPARTED' && now >= (flight.actualArrival || flight.scheduledArrival)) {
      newStatus = 'ARRIVED';
      console.log(`Flight ${flight.flightNumber} has ARRIVED`);
    }

    if (newStatus !== flight.status) {
      await prisma.flight.update({
        where: { id: flight.id },
        data: { status: newStatus }
      });
    }

    // Baggage Status Transitions for this flight
    for (const bag of flight.baggage) {
      await this.processBaggage(bag, flight);
    }
  }

  private async processBaggage(bag: Baggage, flight: Flight) {
    let nextStatus: string = bag.status;
    let location = 'Terminal';

    // Simple probability-based transitions
    const rand = Math.random();

    // 1. Simulate potential induct failures (ANOMALY trigger)
    if (bag.status === 'SORTING' && rand < 0.05) {
      console.warn(`[ANOMALY] Bag ${bag.tagNumber} failed induct at Sorting Center`);
      await prisma.trackingEvent.create({
        data: {
          baggageId: bag.id,
          status: bag.status,
          location: 'Sorting Center',
          notes: 'Induct failure: RFID read error'
        }
      });
      return; // Skip transition this tick
    }

    switch (bag.status) {
      case 'CHECKED_IN':
        if (rand > 0.7) {
          nextStatus = 'SORTING';
          location = 'Sorting Center';
        }
        break;
      case 'SORTING':
        if (rand > 0.6) {
          nextStatus = 'LOADING';
          location = 'Baggage Cart';
        }
        break;
      case 'LOADING':
        if (flight.status === 'DEPARTED') {
          nextStatus = 'IN_TRANSIT';
          location = 'Aircraft Hold';
        }
        break;
      case 'IN_TRANSIT':
        if (flight.status === 'ARRIVED') {
          nextStatus = 'UNLOADING';
          location = 'Baggage Tug';
        }
        break;
      case 'UNLOADING':
        if (rand > 0.5) {
          nextStatus = 'CLAIM_READY';
          location = 'Carousel 4';
        }
        break;
      case 'CLAIM_READY':
        if (rand > 0.9) {
          nextStatus = 'PICKED_UP';
          location = 'Passenger';
        }
        break;
    }

    if (nextStatus !== bag.status) {
      console.log(`Bag ${bag.tagNumber} transitioned to ${nextStatus}`);
      await prisma.baggage.update({
        where: { id: bag.id },
        data: { 
          status: nextStatus,
        }
      });

      // Log tracking event
      await prisma.trackingEvent.create({
        data: {
          baggageId: bag.id,
          status: nextStatus,
          location: location,
          notes: `Simulated transition to ${nextStatus}`
        }
      });
    }
  }

  private async detectAnomalies() {
    console.log('🔍 Running Anomaly Detection...');

    // 1. Detect repeated induct failures
    // Bags that had > 1 'Induct failure' notes in the last 5 minutes
    const fiveMinsAgo = new Date(Date.now() - 5 * 60 * 1000);
    
    // We use findMany and then filter in JS for SQLite compatibility with groupBy + having + contains
    const recentEvents = await prisma.trackingEvent.findMany({
      where: {
        notes: { contains: 'Induct failure' },
        timestamp: { gte: fiveMinsAgo }
      }
    });

    const failureCounts: Record<string, number> = {};
    recentEvents.forEach(e => {
      failureCounts[e.baggageId] = (failureCounts[e.baggageId] || 0) + 1;
    });

    for (const [baggageId, count] of Object.entries(failureCounts)) {
      if (count >= 2) {
        const bag = await prisma.baggage.findUnique({
          where: { id: baggageId },
          include: { flight: true }
        });

        if (bag) {
          // Check if we already have an active anomaly for this bag to avoid spamming
          const existing = await prisma.aIPrediction.findFirst({
            where: {
              flightId: bag.flightId,
              predictionType: 'ANOMALY',
              insight: { contains: bag.tagNumber },
              timestamp: { gte: new Date(Date.now() - 2 * 60 * 1000) }
            }
          });

          if (!existing) {
            await prisma.aIPrediction.create({
              data: {
                flightId: bag.flightId,
                predictionType: 'ANOMALY',
                probability: 0.9,
                insight: `Repeated induct failure for bag ${bag.tagNumber} at Sorting Center. Potential RFID node drift.`,
                severity: 'HIGH'
              }
            });
          }
        }
      }
    }

    // 2. Detect unusual processing times
    // Bags stuck in 'SORTING' for more than 1 minute (for simulation speed)
    const stuckThreshold = new Date(Date.now() - 60 * 1000);
    const stuckBags = await prisma.baggage.findMany({
      where: {
        status: 'SORTING',
        updatedAt: { lte: stuckThreshold }
      },
      include: { flight: true }
    });

    for (const bag of stuckBags) {
       // Avoid duplicate alerts
       const existing = await prisma.aIPrediction.findFirst({
          where: {
            flightId: bag.flightId,
            predictionType: 'ANOMALY',
            insight: { contains: `Bag ${bag.tagNumber} has been in SORTING` },
            timestamp: { gte: new Date(Date.now() - 5 * 60 * 1000) }
          }
        });

       if (!existing) {
         await prisma.aIPrediction.create({
            data: {
              flightId: bag.flightId,
              predictionType: 'ANOMALY',
              probability: 0.7,
              insight: `Bag ${bag.tagNumber} has been in SORTING for over 1 minute. Possible conveyor jam or manual intervention required.`,
              severity: 'MEDIUM'
            }
          });
       }
    }
  }

  private async detectBottlenecks() {
    // Logic to detect if a lot of bags are stuck in 'SORTING'
    const sortingBagsCount = await prisma.baggage.count({
      where: { status: 'SORTING' }
    });

    if (sortingBagsCount > 5) {
      console.warn('⚠️ BOTTLENECK DETECTED: Sorting system congested');
      // Create an AI Prediction/Alert
      // This is a placeholder for actual AI logic
      const activeFlights = await prisma.flight.findMany({
        where: { status: 'SCHEDULED' },
        take: 1
      });

      if (activeFlights.length > 0) {
        await prisma.aIPrediction.create({
          data: {
            flightId: activeFlights[0].id,
            predictionType: 'CONGESTION_ALERT',
            probability: 0.85,
            insight: 'Sorting center is reaching capacity. High risk of loading delays for upcoming flights.',
            severity: 'MEDIUM'
          }
        });
      }
    }
  }

  private async runAIInference(activeFlights: any[]) {
    console.log('🤖 Running AI Prediction Inference...');

    // Aggregated data for AI
    const baggage = await prisma.baggage.findMany();
    const baggageCounts: Record<string, number> = {};
    baggage.forEach(b => {
      baggageCounts[b.status] = (baggageCounts[b.status] || 0) + 1;
    });

    const activeIncidents = await prisma.incident.count({
      where: { status: 'OPEN' }
    });

    const predictions = await AIService.generatePredictions({
      flights: activeFlights.map(f => ({ id: f.id, flightNumber: f.flightNumber, status: f.status })),
      baggageCounts,
      activeIncidents
    });

    // Save predictions to DB
    for (const pred of predictions) {
      await prisma.aIPrediction.create({
        data: {
          flightId: pred.flightId,
          predictionType: pred.predictionType,
          probability: pred.probability,
          insight: pred.insight,
          severity: pred.severity
        }
      });
    }
  }
}

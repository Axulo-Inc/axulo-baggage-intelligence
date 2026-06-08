import OpenAI from 'openai';
import prisma from '../lib/prisma';

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY || 'dummy-key',
});

export interface OperationalState {
  flights: any[];
  baggageCounts: Record<string, number>;
  activeIncidents: number;
}

export class AIService {
  static async generatePredictions(state: OperationalState) {
    if (!process.env.OPENAI_API_KEY || process.env.OPENAI_API_KEY === 'dummy-key') {
      console.warn('⚠️ OPENAI_API_KEY not found or dummy. Using Mock AI Predictions.');
      return this.generateMockPredictions(state);
    }

    try {
      const prompt = `
        You are Axulo AI, an enterprise-grade aviation operations intelligence engine.
        Analyze the current airport operational state and generate predictive insights for baggage handling.
        
        CURRENT STATE:
        - Active Flights: ${JSON.stringify(state.flights)}
        - Baggage Distribution: ${JSON.stringify(state.baggageCounts)}
        - Active Operational Incidents: ${state.activeIncidents}

        TASK:
        1. Identify flights at high risk of baggage-related delays.
        2. Detect potential terminal bottlenecks based on baggage counts in states like 'SORTING' or 'LOADING'.
        3. Provide actionable insights for ground handlers.

        OUTPUT FORMAT:
        Return a JSON object with a single key "predictions" containing an array of objects:
        {
          "predictions": [
            {
              "flightId": "string",
              "predictionType": "DELAY_PROBABILITY" | "CONGESTION_ALERT" | "RESOURCE_OPTIMIZATION",
              "probability": 0.0-1.0,
              "insight": "Clear, professional operational insight",
              "severity": "LOW" | "MEDIUM" | "HIGH" | "CRITICAL"
            }
          ]
        }
      `;

      const response = await openai.chat.completions.create({
        model: 'gpt-4o',
        messages: [
          { role: 'system', content: 'You are an aviation intelligence API that only returns valid JSON.' },
          { role: 'user', content: prompt }
        ],
        response_format: { type: 'json_object' },
      });

      const content = response.choices[0].message.content;
      if (!content) return [];
      
      const data = JSON.parse(content);
      return data.predictions || [];

    } catch (error) {
      console.error('AI Prediction failed:', error);
      return this.generateMockPredictions(state);
    }
  }

  private static generateMockPredictions(state: OperationalState) {
    const predictions = [];
    
    for (const flight of state.flights) {
      const sortingCount = state.baggageCounts['SORTING'] || 0;
      const loadingCount = state.baggageCounts['LOADING'] || 0;
      const checkedInCount = state.baggageCounts['CHECKED_IN'] || 0;

      // Logic for mock predictions
      if (sortingCount > 20) {
        predictions.push({
          flightId: flight.id,
          predictionType: 'CONGESTION_ALERT',
          probability: 0.88,
          insight: `Critical congestion in Sorting Center (Sector B). ${sortingCount} bags queued. High risk for flight ${flight.flightNumber}.`,
          severity: 'CRITICAL',
        });
      } else if (loadingCount > 15) {
        predictions.push({
          flightId: flight.id,
          predictionType: 'DELAY_PROBABILITY',
          probability: 0.65,
          insight: `Loading phase for ${flight.flightNumber} is progressing slower than baseline. Monitoring ground crew allocation.`,
          severity: 'MEDIUM',
        });
      } else if (checkedInCount > 50) {
        predictions.push({
          flightId: flight.id,
          predictionType: 'RESOURCE_OPTIMIZATION',
          probability: 0.45,
          insight: `High check-in volume for ${flight.flightNumber}. Recommend opening additional bag-drop counter in Terminal 5.`,
          severity: 'LOW',
        });
      }

      // Add a baseline prediction if nothing else triggered
      if (predictions.length === 0 && Math.random() > 0.7) {
        predictions.push({
          flightId: flight.id,
          predictionType: 'DELAY_PROBABILITY',
          probability: 0.12,
          insight: `Operational flow for ${flight.flightNumber} is nominal. No significant risks detected.`,
          severity: 'LOW',
        });
      }
    }

    return predictions;
  }
}

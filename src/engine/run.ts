import { SimulationEngine } from './simulation';

const engine = new SimulationEngine();

engine.start().then(() => {
  console.log('Simulation Engine is running. Press Ctrl+C to stop.');
}).catch((err) => {
  console.error('Failed to start Simulation Engine:', err);
});

// Handle graceful shutdown
process.on('SIGINT', () => {
  engine.stop();
  console.log('Simulation Engine stopped.');
  process.exit(0);
});

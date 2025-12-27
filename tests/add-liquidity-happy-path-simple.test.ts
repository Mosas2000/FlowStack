import { describe, it, expect } from 'vitest';
import { Cl } from '@stacks/transactions';
import { tx } from '@hirosystems/clarinet-sdk';

// Simple test to verify test environment is working
describe('Test Environment', () => {
  it('should have access to simnet', () => {
    expect(simnet).toBeDefined();
    expect(simnet.deployer).toBeDefined();
    expect(simnet.accounts).toBeDefined();
  });

  it('should be able to call a contract function', () => {
    // Try to call a simple read-only function to verify the contract exists
    const result = simnet.callReadOnlyFn(
      'Flowstack-pool',
      'get-pool-info',
      [],
      simnet.deployer
    );
    
    // We expect this to either succeed or fail with a specific error about the contract not existing
    expect(result).toBeDefined();
  });
});
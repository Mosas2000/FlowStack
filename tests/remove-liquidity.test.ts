import { describe, it, expect } from 'vitest';
import { Cl } from '@stacks/transactions';
import { tx } from '@hirosystems/clarinet-sdk';

describe('remove-liquidity', () => {
  it('User can add and remove liquidity', () => {
    const amountToAdd = 5;
    const userAddress = 'ST1SJ3DTE5DN7X54YDH5D64R3BCB6A2AG2ZQ8YPD5';
    
    // Add 5 STX liquidity
    const addLiquidityTx = simnet.callPublicFn(
      'Flowstack-pool',
      'add-liquidity',
      [Cl.uint(amountToAdd)],
      userAddress
    );
    
    expect(addLiquidityTx.result).toBeOk(Cl.tuple({
      'amount': Cl.uint(amountToAdd),
      'shares-minted': Cl.uint(amountToAdd),
      'new-total-shares': Cl.uint(amountToAdd)
    }));
    
    // Check user has 5 shares
    const userSharesBefore = simnet.callReadOnlyFn(
      'Flowstack-pool',
      'get-user-shares',
      [Cl.principal(userAddress)],
      simnet.deployer
    );
    expect(userSharesBefore.result).toBeOk(Cl.uint(amountToAdd));
    
    // Remove all 5 shares
    const removeLiquidityTx = simnet.callPublicFn(
      'Flowstack-pool',
      'remove-liquidity',
      [Cl.uint(amountToAdd)],
      userAddress
    );
    
    expect(removeLiquidityTx.result).toBeOk(Cl.tuple({
      'shares-burned': Cl.uint(amountToAdd),
      'amount-returned': Cl.uint(amountToAdd),
      'remaining-shares': Cl.uint(0)
    }));
    
    // Verify user gets STX back (shares go to zero)
    const userSharesAfter = simnet.callReadOnlyFn(
      'Flowstack-pool',
      'get-user-shares',
      [Cl.principal(userAddress)],
      simnet.deployer
    );
    expect(userSharesAfter.result).toBeOk(Cl.uint(0));
  });
});
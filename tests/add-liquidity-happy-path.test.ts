import { describe, it, expect } from 'vitest';
import { Cl } from '@stacks/transactions';
import { tx } from '@hirosystems/clarinet-sdk';

// Test suite for add-liquidity function - Happy Path Scenarios

// Helper function to add liquidity
const addLiquidity = (account: string, amount: number) => {
  return simnet.mineBlock([
    tx.callPublicFn(
      'Flowstack-pool',
      'add-liquidity',
      [Cl.uint(amount)],
      account
    )
  ]);
};

// Helper function to get pool info
const getPoolInfo = () => {
  return simnet.callReadOnlyFn(
    'Flowstack-pool',
    'get-pool-info',
    [],
    simnet.deployer
  );
};

// Helper function to get user shares
const getUserShares = (account: string) => {
  return simnet.callReadOnlyFn(
    'Flowstack-pool',
    'get-user-shares',
    [Cl.principal(account)],
    simnet.deployer
  );
};

// Helper function to get user info
const getUserInfo = (account: string) => {
  return simnet.callReadOnlyFn(
    'Flowstack-pool',
    'get-user-info',
    [Cl.principal(account)],
    simnet.deployer
  );
};

// Test Case 1: First user can add liquidity successfully
describe('add-liquidity: First user can add liquidity successfully', () => {
  it('should allow first user to add 1 STX and receive equal shares', () => {
    const amount = 1000000; // 1 STX in micro-STX
    
    // Add liquidity
    const block = addLiquidity('ST1SJ3DTE5DN7X54YDH5D64R3BCB6A2AG2ZQ8YPD5', amount);
    
    // Verify transaction was successful
    expect(block[0].result).toBeOk(Cl.tuple({
      'amount': Cl.uint(amount),
      'shares-minted': Cl.uint(amount), // First user gets shares equal to amount
      'new-total-shares': Cl.uint(amount)
    }));
    
    // Verify pool state
    const poolInfo = getPoolInfo();
    expect(poolInfo.result).toBeOk(Cl.tuple({
      'total-shares': Cl.uint(amount),
      'stx-reserve': Cl.uint(amount),
      'protocol-fees': Cl.uint(0),
      'total-txs': Cl.uint(1)
    }));
    
    // Verify user shares
    const userShares = getUserShares('ST1SJ3DTE5DN7X54YDH5D64R3BCB6A2AG2ZQ8YPD5');
    expect(userShares.result).toBeOk(Cl.uint(amount));
    
    // Verify user info
    const userInfo = getUserInfo('ST1SJ3DTE5DN7X54YDH5D64R3BCB6A2AG2ZQ8YPD5');
    expect(userInfo.result).toBeOk(Cl.tuple({
      'shares': Cl.uint(amount),
      'fees-earned': Cl.uint(0),
      'share-percentage': Cl.uint(10000) // 100% when only user
    }));
  });
});

// Test Case 2: Second user can add liquidity
describe('add-liquidity: Second user can add liquidity', () => {
  it('should allow second user to add liquidity and calculate shares proportionally', () => {
    const firstAmount = 1000000; // 1 STX
    const secondAmount = 2000000; // 2 STX
    
    // First user adds liquidity
    addLiquidity('ST1SJ3DTE5DN7X54YDH5D64R3BCB6A2AG2ZQ8YPD5', firstAmount);
    
    // Second user adds liquidity
    const block = addLiquidity('ST2CY5V39NHDPWSXMW9QDT3HC3GD6Q6XX4CFRK9AG', secondAmount);
    
    // Calculate expected shares for second user
    // shares = (amount * current_total_shares) / current_reserve
    // shares = (2000000 * 1000000) / 1000000 = 2000000
    const expectedSecondUserShares = secondAmount;
    const expectedTotalShares = firstAmount + expectedSecondUserShares;
    
    // Verify transaction was successful
    expect(block[0].result).toBeOk(Cl.tuple({
      'amount': Cl.uint(secondAmount),
      'shares-minted': Cl.uint(expectedSecondUserShares),
      'new-total-shares': Cl.uint(expectedTotalShares)
    }));
    
    // Verify pool state
    const poolInfo = getPoolInfo();
    expect(poolInfo.result).toBeOk(Cl.tuple({
      'total-shares': Cl.uint(expectedTotalShares),
      'stx-reserve': Cl.uint(firstAmount + secondAmount),
      'protocol-fees': Cl.uint(0),
      'total-txs': Cl.uint(2)
    }));
    
    // Verify first user shares (unchanged)
    const firstUserShares = getUserShares('ST1SJ3DTE5DN7X54YDH5D64R3BCB6A2AG2ZQ8YPD5');
    expect(firstUserShares.result).toBeOk(Cl.uint(firstAmount));
    
    // Verify second user shares
    const secondUserShares = getUserShares('ST2CY5V39NHDPWSXMW9QDT3HC3GD6Q6XX4CFRK9AG');
    expect(secondUserShares.result).toBeOk(Cl.uint(expectedSecondUserShares));
    
    // Verify first user info (should have 33.33% of shares)
    const firstUserInfo = getUserInfo('ST1SJ3DTE5DN7X54YDH5D64R3BCB6A2AG2ZQ8YPD5');
    const expectedFirstUserPercentage = Math.floor((firstAmount * 10000) / expectedTotalShares);
    expect(firstUserInfo.result).toBeOk(Cl.tuple({
      'shares': Cl.uint(firstAmount),
      'fees-earned': Cl.uint(0),
      'share-percentage': Cl.uint(expectedFirstUserPercentage)
    }));
    
    // Verify second user info (should have 66.67% of shares)
    const secondUserInfo = getUserInfo('ST2CY5V39NHDPWSXMW9QDT3HC3GD6Q6XX4CFRK9AG');
    const expectedSecondUserPercentage = Math.floor((expectedSecondUserShares * 10000) / expectedTotalShares);
    expect(secondUserInfo.result).toBeOk(Cl.tuple({
      'shares': Cl.uint(expectedSecondUserShares),
      'fees-earned': Cl.uint(0),
      'share-percentage': Cl.uint(expectedSecondUserPercentage)
    }));
  });
});

// Test Case 3: Multiple additions by same user
describe('add-liquidity: Multiple additions by same user', () => {
  it('should allow user to add liquidity multiple times and accumulate shares', () => {
    const firstAmount = 1000000; // 1 STX
    const secondAmount = 500000;  // 0.5 STX
    const thirdAmount = 1500000;  // 1.5 STX
    
    // First addition
    const firstBlock = addLiquidity('ST1SJ3DTE5DN7X54YDH5D64R3BCB6A2AG2ZQ8YPD5', firstAmount);
    expect(firstBlock[0].result).toBeOk(Cl.tuple({
      'amount': Cl.uint(firstAmount),
      'shares-minted': Cl.uint(firstAmount),
      'new-total-shares': Cl.uint(firstAmount)
    }));
    
    // Second addition
    const secondBlock = addLiquidity('ST1SJ3DTE5DN7X54YDH5D64R3BCB6A2AG2ZQ8YPD5', secondAmount);
    // For second addition: shares = (500000 * 1000000) / 1000000 = 500000
    const expectedSecondShares = secondAmount;
    const expectedTotalAfterSecond = firstAmount + expectedSecondShares;
    
    expect(secondBlock[0].result).toBeOk(Cl.tuple({
      'amount': Cl.uint(secondAmount),
      'shares-minted': Cl.uint(expectedSecondShares),
      'new-total-shares': Cl.uint(expectedTotalAfterSecond)
    }));
    
    // Third addition
    const thirdBlock = addLiquidity('ST1SJ3DTE5DN7X54YDH5D64R3BCB6A2AG2ZQ8YPD5', thirdAmount);
    // For third addition: shares = (1500000 * 1500000) / 1500000 = 1500000
    const expectedThirdShares = thirdAmount;
    const expectedTotalAfterThird = expectedTotalAfterSecond + expectedThirdShares;
    
    expect(thirdBlock[0].result).toBeOk(Cl.tuple({
      'amount': Cl.uint(thirdAmount),
      'shares-minted': Cl.uint(expectedThirdShares),
      'new-total-shares': Cl.uint(expectedTotalAfterThird)
    }));
    
    // Verify final pool state
    const poolInfo = getPoolInfo();
    const totalAmountAdded = firstAmount + secondAmount + thirdAmount;
    expect(poolInfo.result).toBeOk(Cl.tuple({
      'total-shares': Cl.uint(expectedTotalAfterThird),
      'stx-reserve': Cl.uint(totalAmountAdded),
      'protocol-fees': Cl.uint(0),
      'total-txs': Cl.uint(3)
    }));
    
    // Verify user has accumulated all shares
    const userShares = getUserShares('ST1SJ3DTE5DN7X54YDH5D64R3BCB6A2AG2ZQ8YPD5');
    expect(userShares.result).toBeOk(Cl.uint(expectedTotalAfterThird));
    
    // Verify user info (should have 100% of shares)
    const userInfo = getUserInfo('ST1SJ3DTE5DN7X54YDH5D64R3BCB6A2AG2ZQ8YPD5');
    expect(userInfo.result).toBeOk(Cl.tuple({
      'shares': Cl.uint(expectedTotalAfterThird),
      'fees-earned': Cl.uint(0),
      'share-percentage': Cl.uint(10000) // 100% when only user
    }));
  });
});

// Additional test: Verify proportional share calculation with different amounts
describe('add-liquidity: Proportional share calculation with multiple users', () => {
  it('should correctly calculate share percentages for multiple users', () => {
    const amount1 = 1000000;  // 1 STX
    const amount2 = 3000000;  // 3 STX
    const amount3 = 6000000;  // 6 STX
    
    // First user adds liquidity
    addLiquidity('ST1SJ3DTE5DN7X54YDH5D64R3BCB6A2AG2ZQ8YPD5', amount1);
    
    // Second user adds liquidity
    addLiquidity('ST2CY5V39NHDPWSXMW9QDT3HC3GD6Q6XX4CFRK9AG', amount2);
    
    // Third user adds liquidity
    addLiquidity('ST2JHG361ZXG51QTKY2NQCVBPPRRE2KZB1HR05NNC', amount3);
    
    // Expected shares:
    // User 1: 1000000 (1/10 of total)
    // User 2: 3000000 (3/10 of total)
    // User 3: 6000000 (6/10 of total)
    const totalShares = amount1 + amount2 + amount3;
    
    // Verify user 1 has 10% of shares
    const user1Info = getUserInfo('ST1SJ3DTE5DN7X54YDH5D64R3BCB6A2AG2ZQ8YPD5');
    expect(user1Info.result).toBeOk(Cl.tuple({
      'shares': Cl.uint(amount1),
      'fees-earned': Cl.uint(0),
      'share-percentage': Cl.uint(1000) // 10%
    }));
    
    // Verify user 2 has 30% of shares
    const user2Info = getUserInfo('ST2CY5V39NHDPWSXMW9QDT3HC3GD6Q6XX4CFRK9AG');
    expect(user2Info.result).toBeOk(Cl.tuple({
      'shares': Cl.uint(amount2),
      'fees-earned': Cl.uint(0),
      'share-percentage': Cl.uint(3000) // 30%
    }));
    
    // Verify user 3 has 60% of shares
    const user3Info = getUserInfo('ST2JHG361ZXG51QTKY2NQCVBPPRRE2KZB1HR05NNC');
    expect(user3Info.result).toBeOk(Cl.tuple({
      'shares': Cl.uint(amount3),
      'fees-earned': Cl.uint(0),
      'share-percentage': Cl.uint(6000) // 60%
    }));
    
    // Verify total pool state
    const poolInfo = getPoolInfo();
    expect(poolInfo.result).toBeOk(Cl.tuple({
      'total-shares': Cl.uint(totalShares),
      'stx-reserve': Cl.uint(totalShares),
      'protocol-fees': Cl.uint(0),
      'total-txs': Cl.uint(3)
    }));
  });
});
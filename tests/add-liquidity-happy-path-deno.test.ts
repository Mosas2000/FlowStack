import { Clarinet, Tx, Chain, Account, types } from 'https://deno.land/x/clarinet@v1.7.22/index.ts';
import { assertEquals } from 'https://deno.land/std@0.177.0/testing/asserts.ts';

// Test suite for add-liquidity function - Happy Path Scenarios

// Helper function to add liquidity
const addLiquidity = (chain: Chain, account: Account, amount: number) => {
  return chain.mineBlock([
    Tx.contractCall(
      'Flowstack-pool',
      'add-liquidity',
      [types.uint(amount)],
      account.address
    )
  ]);
};

// Helper function to get pool info
const getPoolInfo = (chain: Chain, deployer: Account) => {
  return chain.callReadOnlyFn(
    'Flowstack-pool',
    'get-pool-info',
    [],
    deployer.address
  );
};

// Helper function to get user shares
const getUserShares = (chain: Chain, deployer: Account, account: Account) => {
  return chain.callReadOnlyFn(
    'Flowstack-pool',
    'get-user-shares',
    [types.principal(account.address)],
    deployer.address
  );
};

// Helper function to get user info
const getUserInfo = (chain: Chain, deployer: Account, account: Account) => {
  return chain.callReadOnlyFn(
    'Flowstack-pool',
    'get-user-info',
    [types.principal(account.address)],
    deployer.address
  );
};

// Test Case 1: First user can add liquidity successfully
Clarinet.test({
  name: 'add-liquidity: First user can add liquidity successfully',
  async fn(chain: Chain, accounts: Map<string, Account>) {
    const deployer = accounts.get('deployer')!;
    const wallet1 = accounts.get('wallet_1')!;
    const amount = 1000000; // 1 STX in micro-STX
    
    // Add liquidity
    const block = addLiquidity(chain, wallet1, amount);
    
    // Verify transaction was successful
    block.receipts[0].result.expectOk().expectTuple({
      'amount': types.uint(amount),
      'shares-minted': types.uint(amount), // First user gets shares equal to amount
      'new-total-shares': types.uint(amount)
    });
    
    // Verify pool state
    const poolInfo = getPoolInfo(chain, deployer);
    poolInfo.expectOk().expectTuple({
      'total-shares': types.uint(amount),
      'stx-reserve': types.uint(amount),
      'protocol-fees': types.uint(0),
      'total-txs': types.uint(1)
    });
    
    // Verify user shares
    const userShares = getUserShares(chain, deployer, wallet1);
    userShares.expectOk().expectUint(amount);
    
    // Verify user info
    const userInfo = getUserInfo(chain, deployer, wallet1);
    userInfo.expectOk().expectTuple({
      'shares': types.uint(amount),
      'fees-earned': types.uint(0),
      'share-percentage': types.uint(10000) // 100% when only user
    });
  },
});

// Test Case 2: Second user can add liquidity
Clarinet.test({
  name: 'add-liquidity: Second user can add liquidity',
  async fn(chain: Chain, accounts: Map<string, Account>) {
    const deployer = accounts.get('deployer')!;
    const wallet1 = accounts.get('wallet_1')!;
    const wallet2 = accounts.get('wallet_2')!;
    const firstAmount = 1000000; // 1 STX
    const secondAmount = 2000000; // 2 STX
    
    // First user adds liquidity
    addLiquidity(chain, wallet1, firstAmount);
    
    // Second user adds liquidity
    const block = addLiquidity(chain, wallet2, secondAmount);
    
    // Calculate expected shares for second user
    // shares = (amount * current_total_shares) / current_reserve
    // shares = (2000000 * 1000000) / 1000000 = 2000000
    const expectedSecondUserShares = secondAmount;
    const expectedTotalShares = firstAmount + expectedSecondUserShares;
    
    // Verify transaction was successful
    block.receipts[0].result.expectOk().expectTuple({
      'amount': types.uint(secondAmount),
      'shares-minted': types.uint(expectedSecondUserShares),
      'new-total-shares': types.uint(expectedTotalShares)
    });
    
    // Verify pool state
    const poolInfo = getPoolInfo(chain, deployer);
    poolInfo.expectOk().expectTuple({
      'total-shares': types.uint(expectedTotalShares),
      'stx-reserve': types.uint(firstAmount + secondAmount),
      'protocol-fees': types.uint(0),
      'total-txs': types.uint(2)
    });
    
    // Verify first user shares (unchanged)
    const firstUserShares = getUserShares(chain, deployer, wallet1);
    firstUserShares.expectOk().expectUint(firstAmount);
    
    // Verify second user shares
    const secondUserShares = getUserShares(chain, deployer, wallet2);
    secondUserShares.expectOk().expectUint(expectedSecondUserShares);
    
    // Verify first user info (should have 33.33% of shares)
    const firstUserInfo = getUserInfo(chain, deployer, wallet1);
    const expectedFirstUserPercentage = Math.floor((firstAmount * 10000) / expectedTotalShares);
    firstUserInfo.expectOk().expectTuple({
      'shares': types.uint(firstAmount),
      'fees-earned': types.uint(0),
      'share-percentage': types.uint(expectedFirstUserPercentage)
    });
    
    // Verify second user info (should have 66.67% of shares)
    const secondUserInfo = getUserInfo(chain, deployer, wallet2);
    const expectedSecondUserPercentage = Math.floor((expectedSecondUserShares * 10000) / expectedTotalShares);
    secondUserInfo.expectOk().expectTuple({
      'shares': types.uint(expectedSecondUserShares),
      'fees-earned': types.uint(0),
      'share-percentage': types.uint(expectedSecondUserPercentage)
    });
  },
});

// Test Case 3: Multiple additions by same user
Clarinet.test({
  name: 'add-liquidity: Multiple additions by same user',
  async fn(chain: Chain, accounts: Map<string, Account>) {
    const deployer = accounts.get('deployer')!;
    const wallet1 = accounts.get('wallet_1')!;
    const firstAmount = 1000000; // 1 STX
    const secondAmount = 500000;  // 0.5 STX
    const thirdAmount = 1500000;  // 1.5 STX
    
    // First addition
    const firstBlock = addLiquidity(chain, wallet1, firstAmount);
    firstBlock.receipts[0].result.expectOk().expectTuple({
      'amount': types.uint(firstAmount),
      'shares-minted': types.uint(firstAmount),
      'new-total-shares': types.uint(firstAmount)
    });
    
    // Second addition
    const secondBlock = addLiquidity(chain, wallet1, secondAmount);
    // For second addition: shares = (500000 * 1000000) / 1000000 = 500000
    const expectedSecondShares = secondAmount;
    const expectedTotalAfterSecond = firstAmount + expectedSecondShares;
    
    secondBlock.receipts[0].result.expectOk().expectTuple({
      'amount': types.uint(secondAmount),
      'shares-minted': types.uint(expectedSecondShares),
      'new-total-shares': types.uint(expectedTotalAfterSecond)
    });
    
    // Third addition
    const thirdBlock = addLiquidity(chain, wallet1, thirdAmount);
    // For third addition: shares = (1500000 * 1500000) / 1500000 = 1500000
    const expectedThirdShares = thirdAmount;
    const expectedTotalAfterThird = expectedTotalAfterSecond + expectedThirdShares;
    
    thirdBlock.receipts[0].result.expectOk().expectTuple({
      'amount': types.uint(thirdAmount),
      'shares-minted': types.uint(expectedThirdShares),
      'new-total-shares': types.uint(expectedTotalAfterThird)
    });
    
    // Verify final pool state
    const poolInfo = getPoolInfo(chain, deployer);
    const totalAmountAdded = firstAmount + secondAmount + thirdAmount;
    poolInfo.expectOk().expectTuple({
      'total-shares': types.uint(expectedTotalAfterThird),
      'stx-reserve': types.uint(totalAmountAdded),
      'protocol-fees': types.uint(0),
      'total-txs': types.uint(3)
    });
    
    // Verify user has accumulated all shares
    const userShares = getUserShares(chain, deployer, wallet1);
    userShares.expectOk().expectUint(expectedTotalAfterThird);
    
    // Verify user info (should have 100% of shares)
    const userInfo = getUserInfo(chain, deployer, wallet1);
    userInfo.expectOk().expectTuple({
      'shares': types.uint(expectedTotalAfterThird),
      'fees-earned': types.uint(0),
      'share-percentage': types.uint(10000) // 100% when only user
    });
  },
});

// Additional test: Verify proportional share calculation with different amounts
Clarinet.test({
  name: 'add-liquidity: Proportional share calculation with multiple users',
  async fn(chain: Chain, accounts: Map<string, Account>) {
    const deployer = accounts.get('deployer')!;
    const wallet1 = accounts.get('wallet_1')!;
    const wallet2 = accounts.get('wallet_2')!;
    const wallet3 = accounts.get('wallet_3')!;
    const amount1 = 1000000;  // 1 STX
    const amount2 = 3000000;  // 3 STX
    const amount3 = 6000000;  // 6 STX
    
    // First user adds liquidity
    addLiquidity(chain, wallet1, amount1);
    
    // Second user adds liquidity
    addLiquidity(chain, wallet2, amount2);
    
    // Third user adds liquidity
    addLiquidity(chain, wallet3, amount3);
    
    // Expected shares:
    // User 1: 1000000 (1/10 of total)
    // User 2: 3000000 (3/10 of total)
    // User 3: 6000000 (6/10 of total)
    const totalShares = amount1 + amount2 + amount3;
    
    // Verify user 1 has 10% of shares
    const user1Info = getUserInfo(chain, deployer, wallet1);
    user1Info.expectOk().expectTuple({
      'shares': types.uint(amount1),
      'fees-earned': types.uint(0),
      'share-percentage': types.uint(1000) // 10%
    });
    
    // Verify user 2 has 30% of shares
    const user2Info = getUserInfo(chain, deployer, wallet2);
    user2Info.expectOk().expectTuple({
      'shares': types.uint(amount2),
      'fees-earned': types.uint(0),
      'share-percentage': types.uint(3000) // 30%
    });
    
    // Verify user 3 has 60% of shares
    const user3Info = getUserInfo(chain, deployer, wallet3);
    user3Info.expectOk().expectTuple({
      'shares': types.uint(amount3),
      'fees-earned': types.uint(0),
      'share-percentage': types.uint(6000) // 60%
    });
    
    // Verify total pool state
    const poolInfo = getPoolInfo(chain, deployer);
    poolInfo.expectOk().expectTuple({
      'total-shares': types.uint(totalShares),
      'stx-reserve': types.uint(totalShares),
      'protocol-fees': types.uint(0),
      'total-txs': types.uint(3)
    });
  },
});
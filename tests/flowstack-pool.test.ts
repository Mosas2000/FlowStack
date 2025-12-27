import { Clarinet, Tx, Chain, Account, types } from 'https://deno.land/x/clarinet@v1.7.22/index.ts';
import { assertEquals } from 'https://deno.land/std@0.177.0/testing/asserts.ts';

// Test suite for FlowStack Pool Contract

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

// Helper function to remove liquidity
const removeLiquidity = (chain: Chain, account: Account, shares: number) => {
  return chain.mineBlock([
    Tx.contractCall(
      'Flowstack-pool',
      'remove-liquidity',
      [types.uint(shares)],
      account.address
    )
  ]);
};

// Helper function to perform swap
const swap = (chain: Chain, account: Account, amountIn: number, minAmountOut: number) => {
  return chain.mineBlock([
    Tx.contractCall(
      'Flowstack-pool',
      'swap-exact-stx-for-stx',
      [types.uint(amountIn), types.uint(minAmountOut)],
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

// Helper function to get user info
const getUserInfo = (chain: Chain, deployer: Account, account: Account) => {
  return chain.callReadOnlyFn(
    'Flowstack-pool',
    'get-user-info',
    [types.principal(account.address)],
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

// Helper function to claim protocol fees
const claimProtocolFees = (chain: Chain, account: Account) => {
  return chain.mineBlock([
    Tx.contractCall(
      'Flowstack-pool',
      'claim-protocol-fees',
      [],
      account.address
    )
  ]);
};

// Tests for get-pool-info function
Clarinet.test({
  name: 'get-pool-info: returns correct initial state',
  async fn(chain: Chain, accounts: Map<string, Account>) {
    const deployer = accounts.get('deployer')!;
    
    const result = getPoolInfo(chain, deployer);
    
    result.expectOk().expectTuple({
      'total-shares': types.uint(0),
      'stx-reserve': types.uint(0),
      'protocol-fees': types.uint(0),
      'total-txs': types.uint(0)
    });
  },
});

Clarinet.test({
  name: 'get-pool-info: reflects state after adding liquidity',
  async fn(chain: Chain, accounts: Map<string, Account>) {
    const deployer = accounts.get('deployer')!;
    const wallet1 = accounts.get('wallet_1')!;
    const amount = 10000;
    
    addLiquidity(chain, wallet1, amount);
    
    const result = getPoolInfo(chain, deployer);
    
    result.expectOk().expectTuple({
      'total-shares': types.uint(amount),
      'stx-reserve': types.uint(amount),
      'protocol-fees': types.uint(0),
      'total-txs': types.uint(1)
    });
  },
});

// Tests for add-liquidity function
Clarinet.test({
  name: 'add-liquidity: works correctly for first provider',
  async fn(chain: Chain, accounts: Map<string, Account>) {
    const wallet1 = accounts.get('wallet_1')!;
    const amount = 10000;
    
    const block = addLiquidity(chain, wallet1, amount);
    
    block.receipts[0].result.expectOk().expectTuple({
      'amount': types.uint(amount),
      'shares-minted': types.uint(amount),
      'new-total-shares': types.uint(amount)
    });
  },
});

Clarinet.test({
  name: 'add-liquidity: fails with zero amount',
  async fn(chain: Chain, accounts: Map<string, Account>) {
    const wallet1 = accounts.get('wallet_1')!;
    
    const block = addLiquidity(chain, wallet1, 0);
    
    block.receipts[0].result.expectErr().expectUint(104); // err-zero-amount
  },
});

// Tests for remove-liquidity function
Clarinet.test({
  name: 'remove-liquidity: works correctly',
  async fn(chain: Chain, accounts: Map<string, Account>) {
    const deployer = accounts.get('deployer')!;
    const wallet1 = accounts.get('wallet_1')!;
    const amount = 10000;
    const sharesToRemove = 5000;
    
    // First add liquidity
    addLiquidity(chain, wallet1, amount);
    
    // Remove some liquidity
    const block = removeLiquidity(chain, wallet1, sharesToRemove);
    
    block.receipts[0].result.expectOk().expectTuple({
      'shares-burned': types.uint(sharesToRemove),
      'amount-returned': types.uint(sharesToRemove),
      'remaining-shares': types.uint(amount - sharesToRemove)
    });
    
    // Check pool state
    const poolInfo = getPoolInfo(chain, deployer);
    
    poolInfo.expectOk().expectTuple({
      'total-shares': types.uint(amount - sharesToRemove),
      'stx-reserve': types.uint(amount - sharesToRemove),
      'protocol-fees': types.uint(0),
      'total-txs': types.uint(2)
    });
  },
});

// Tests for get-user-info function
Clarinet.test({
  name: 'get-user-info: returns correct user information',
  async fn(chain: Chain, accounts: Map<string, Account>) {
    const deployer = accounts.get('deployer')!;
    const wallet1 = accounts.get('wallet_1')!;
    const amount = 10000;
    
    // Add liquidity
    addLiquidity(chain, wallet1, amount);
    
    // Get user info
    const result = getUserInfo(chain, deployer, wallet1);
    
    result.expectOk().expectTuple({
      'shares': types.uint(amount),
      'fees-earned': types.uint(0),
      'share-percentage': types.uint(10000) // 100% when only user
    });
  },
});

// Tests for swap-exact-stx-for-stx function
Clarinet.test({
  name: 'swap-exact-stx-for-stx: works correctly',
  async fn(chain: Chain, accounts: Map<string, Account>) {
    const deployer = accounts.get('deployer')!;
    const wallet1 = accounts.get('wallet_1')!;
    const wallet2 = accounts.get('wallet_2')!;
    const liquidityAmount = 100000;
    const swapAmount = 10000;
    const minAmountOut = 9000;
    
    // First add liquidity
    addLiquidity(chain, wallet1, liquidityAmount);
    
    // Perform swap
    const block = swap(chain, wallet2, swapAmount, minAmountOut);
    
    const result = block.receipts[0].result.expectOk();
    const resultTuple = result.expectTuple();
    
    // Check that swap executed correctly
    resultTuple['amount-in'].expectUint(swapAmount);
    resultTuple['fee'].expectUint(30); // 3/1000 * 10000 = 30
    
    // Check pool state
    const poolInfo = getPoolInfo(chain, deployer);
    
    poolInfo.expectOk().expectTuple({
      'total-shares': types.uint(liquidityAmount),
      'stx-reserve': types.uint(liquidityAmount + 30), // Reserve increased by fee
      'protocol-fees': types.uint(30),
      'total-txs': types.uint(2)
    });
  },
});

// Tests for claim-protocol-fees function
Clarinet.test({
  name: 'claim-protocol-fees: works for contract owner',
  async fn(chain: Chain, accounts: Map<string, Account>) {
    const deployer = accounts.get('deployer')!;
    const wallet1 = accounts.get('wallet_1')!;
    const wallet2 = accounts.get('wallet_2')!;
    const liquidityAmount = 100000;
    const swapAmount = 10000;
    
    // Add liquidity and perform swap to generate fees
    addLiquidity(chain, wallet1, liquidityAmount);
    swap(chain, wallet2, swapAmount, 9000);
    
    // Claim fees as owner
    const block = claimProtocolFees(chain, deployer);
    
    block.receipts[0].result.expectOk().expectUint(30); // The fee amount
    
    // Check that fees were reset
    const poolInfo = getPoolInfo(chain, deployer);
    
    poolInfo.expectOk().expectTuple({
      'total-shares': types.uint(liquidityAmount),
      'stx-reserve': types.uint(liquidityAmount + 30),
      'protocol-fees': types.uint(0), // Fees claimed
      'total-txs': types.uint(3)
    });
  },
});

Clarinet.test({
  name: 'claim-protocol-fees: fails for non-owner',
  async fn(chain: Chain, accounts: Map<string, Account>) {
    const wallet1 = accounts.get('wallet_1')!;
    const wallet2 = accounts.get('wallet_2')!;
    const liquidityAmount = 100000;
    const swapAmount = 10000;
    
    // Add liquidity and perform swap to generate fees
    addLiquidity(chain, wallet1, liquidityAmount);
    swap(chain, wallet2, swapAmount, 9000);
    
    // Try to claim fees as non-owner
    const block = claimProtocolFees(chain, wallet1);
    
    block.receipts[0].result.expectErr().expectUint(100); // err-owner-only
  },
});
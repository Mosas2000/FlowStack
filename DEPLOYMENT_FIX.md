# Fixing Clarinet Deployment Plan Reset Issue

## Problem
Clarinet was resetting deployment plans to empty batches, causing the Flowstack-pool contract to not be included in deployments.

## Solution
We've created scripts to automatically fix and maintain the deployment plans:

### Files Created/Modified:
1. `scripts/fix-deployment.sh` - Restores the correct deployment plans
2. `scripts/clarinet-wrapper.sh` - Wrapper script that runs Clarinet commands and then fixes deployment plans
3. `deployments/default.simnet-plan.yaml` - Updated to include Flowstack-pool contract deployment
4. `deployments/default.testnet-plan.yaml` - Already correctly configured
5. `history.txt` - Removed to prevent deployment plan conflicts

### How to Use:

#### Option 1: Use the wrapper script (Recommended)
Instead of running `clarinet` directly, use the wrapper script:
```bash
# Instead of: clarinet check
./scripts/clarinet-wrapper.sh check

# Instead of: clarinet console
./scripts/clarinet-wrapper.sh console

# Instead of: clarinet test
./scripts/clarinet-wrapper.sh test
```

#### Option 2: Manually fix after running Clarinet
If you prefer to run Clarinet directly, you can fix the deployment plans afterward:
```bash
# Run your Clarinet command
clarinet check

# Then fix the deployment plans
./scripts/fix-deployment.sh
```

### Deployment Plan Details:
Both deployment plans now include:
- Contract name: Flowstack-pool
- Contract path: contracts/Flowstack-pool.clar
- Sender: deployer
- Cost: 1000

### Notes:
- The `history.txt` file was removed as it was causing issues with deployment plan persistence
- A `.clarinet/clarinetrc.toml` file was created to try to disable automatic deployment plan updates (though this didn't fully resolve the issue)
- The scripts ensure that your deployment plans will always include the Flowstack-pool contract
- The wrapper script automatically fixes deployment plans after each Clarinet command, ensuring your deployments remain consistent
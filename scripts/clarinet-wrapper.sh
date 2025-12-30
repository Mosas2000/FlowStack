#!/bin/bash

# Wrapper script for Clarinet commands that fixes deployment plans after execution

# Run the Clarinet command with all arguments
clarinet "$@"

# Check if the command was successful
if [ $? -eq 0 ]; then
    # Fix deployment plans after successful Clarinet command
    echo "Fixing deployment plans after Clarinet command..."
    ./scripts/fix-deployment.sh
fi
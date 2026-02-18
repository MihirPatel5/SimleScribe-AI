#!/bin/bash
# Auto-check and switch Node.js version before running npm commands

if [ -f .nvmrc ]; then
    REQUIRED_VERSION=$(cat .nvmrc | tr -d 'v \n\r')
    CURRENT_VERSION=$(node --version | tr -d 'v')

    if [ "$CURRENT_VERSION" != "$REQUIRED_VERSION" ]; then
        echo "⚠️  Node.js version mismatch!"
        echo "   Required: v$REQUIRED_VERSION (from .nvmrc)"
        echo "   Current:  v$CURRENT_VERSION"
        echo "   Switching to correct version..."

        if command -v nvm &> /dev/null; then
            nvm use
        else
            echo "❌ nvm not found. Please install nvm or switch Node.js version manually."
            exit 1
        fi
    fi
fi

#!/bin/bash
# sync_clinical.sh - Sync Clinical Structural Data from Prod to Stage
# This script ensures Stage is a perfect clone of Prod's structural clinical data.

set -e

SYNC_FILE="production_data.json"
BACKUP_DIR="./sync_backups"
mkdir -p "$BACKUP_DIR"

echo "--- DENTALNOTE AI SYNC TOOL ---"

# Step 1: Export from source
echo "[1/3] EXPORT: Are you on the SOURCE server? (y/n)"
read -r is_source
if [ "$is_source" = "y" ]; then
    python3 manage.py sync_clinical_data --export "$SYNC_FILE"
    echo "Done. Transfer $SYNC_FILE to your DESTINATION server now."
    exit 0
fi

# Step 2: Import to destination
echo "[2/3] IMPORT: Is $SYNC_FILE present in this directory? (y/n)"
read -r file_ready
if [ "$file_ready" != "y" ]; then
    echo "Aborting. Please upload the file first."
    exit 1
fi

# Mandatory Backup of current state
BACKUP_FILE="$BACKUP_DIR/pre_sync_backup_$(date +%s).json"
echo "[3/3] BACKUP: Saving current state to $BACKUP_FILE..."
python3 manage.py sync_clinical_data --export "$BACKUP_FILE"

# Simulation
echo "--- SIMULATION START ---"
python3 manage.py sync_clinical_data --import "$SYNC_FILE" --update --dry-run

echo "------------------------"
echo "Does the simulation above look correct? (y/n)"
read -r proceed
if [ "$proceed" = "y" ]; then
    echo "PERFORMING LIVE IMPORT..."
    python3 manage.py sync_clinical_data --import "$SYNC_FILE" --update
    echo "SUCCESS: Clinical data synchronized."
else
    echo "ABORTED: Database remains unchanged."
fi

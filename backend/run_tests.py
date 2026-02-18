#!/usr/bin/env python3
"""
Python script to run Django tests with proper environment setup.
This script handles test database cleanup and runs tests.
"""
import os
import subprocess
import sys
from pathlib import Path

import django
from django.conf import settings
from django.core.management import call_command, execute_from_command_line
from django.db import connection

# Get the directory of this script
SCRIPT_DIR = Path(__file__).resolve().parent
PROJECT_ROOT = SCRIPT_DIR.parent
VENV_PATH = PROJECT_ROOT / "myenv"


def setup_environment():
    """Set up Python path and environment variables."""
    venv_site_packages = VENV_PATH / "lib" / "python3.10" / "site-packages"

    if venv_site_packages.exists():
        python_path = os.environ.get("PYTHONPATH", "")
        if str(venv_site_packages) not in python_path:
            os.environ["PYTHONPATH"] = (
                f"{venv_site_packages}:{python_path}"
                if python_path
                else str(venv_site_packages)
            )

    # Change to backend directory
    os.chdir(SCRIPT_DIR)


def drop_test_database():
    """Attempt to drop the test database using Django."""
    print("Attempting to drop test database...")
    try:

        django.setup()

        test_db_name = (
            connection.creation._get_test_db_name()
        )  # pylint: disable=protected-access
        print(f"Test database name: {test_db_name}")

        # Try to close connection and drop
        connection.close()
        try:
            connection.creation._destroy_test_db(  # pylint: disable=protected-access
                test_db_name, verbosity=1
            )
            print("✅ Test database dropped successfully")
            return True
        except Exception as e:  # pylint: disable=broad-exception-caught
            print(f"⚠️  Could not drop test database automatically: {e}")
            print("   You may need to drop it manually using PostgreSQL:")
            print(f"   psql -U postgres -c 'DROP DATABASE IF EXISTS {test_db_name};'")
            return False
    except Exception as e:  # pylint: disable=broad-exception-caught
        print(f"⚠️  Error setting up Django: {e}")
        print("   Make sure you're in the virtual environment and Django is installed")
        return False


def run_tests(test_args=None):
    """Run Django tests."""
    setup_environment()

    # Build command
    cmd = [sys.executable, "manage.py", "test"]

    if test_args:
        cmd.extend(test_args)
    else:
        cmd.append("authentication.tests")

    cmd.extend(["--noinput", "--verbosity=2"])

    print(f"\n{'='*60}")
    print("Running Django Tests")
    print(f"{'='*60}\n")
    print(f"Command: {' '.join(cmd)}\n")

    # Run the tests
    result = subprocess.run(cmd, cwd=SCRIPT_DIR, check=False)
    return result.returncode


def main():
    """Main function."""
    import argparse  # pylint: disable=import-outside-toplevel

    parser = argparse.ArgumentParser(
        description="Run Django tests with proper environment setup"
    )
    parser.add_argument(
        "test_labels",
        nargs="*",
        default=["authentication.tests"],
        help="Test labels to run (default: authentication.tests)",
    )
    parser.add_argument(
        "--drop-db", action="store_true", help="Drop test database before running tests"
    )
    parser.add_argument(
        "--keepdb", action="store_true", help="Keep test database after tests"
    )

    args = parser.parse_args()

    # Setup environment
    setup_environment()

    # Drop test database if requested
    if args.drop_db:
        drop_test_database()

    # Build test command arguments
    test_args = args.test_labels
    if args.keepdb:
        test_args.append("--keepdb")

    # Run tests
    exit_code = run_tests(test_args)
    sys.exit(exit_code)


if __name__ == "__main__":
    main()

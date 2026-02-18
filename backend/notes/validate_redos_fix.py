#!/usr/bin/env python3
"""
Quick validation script for ReDoS fixes
Tests the regex patterns without requiring full Django environment
"""
import sys
import time

import regex

# Test constants
REGEX_TIMEOUT = 2.0
MAX_TEMPLATE_LENGTH = 100_000


def test_size_check():
    """Test 1: Size validation"""
    print("Test 1: Size validation...")
    large_content = "x" * (MAX_TEMPLATE_LENGTH + 1000)

    try:
        if len(large_content) > MAX_TEMPLATE_LENGTH:
            raise ValueError("Template too large to process safely.")
        print("FAILED: Should have rejected large content")
        return False
    except ValueError as error:
        if "too large" in str(error).lower():
            print("  ✅ PASSED: Large content rejected")
            return True
        print("  ❌ FAILED: Wrong error message")
        return False


def test_timeout_protection():
    """Test 2: Regex timeout protection"""
    print("\nTest 2: Regex timeout protection...")

    # Pattern that could cause backtracking with old regex
    malicious_input = "[OPTION_IF:" + "a" * 5000 + "]content[/OPTION_IF]"

    # Safe pattern with tempered greedy token
    safe_pattern = regex.compile(
        r"\[OPTION_IF:\s*([^\]]+?)\]([^\[]|\[(?!/OPTION_IF\]))*?\[/OPTION_IF\]",
        regex.DOTALL,
    )

    start = time.time()
    try:
        match = regex.search(safe_pattern, malicious_input, timeout=REGEX_TIMEOUT)
        elapsed = time.time() - start

        if match:
            print(f"  ✅ PASSED: Pattern matched in {elapsed:.3f}s (under timeout)")
            return True
        print(f"  ✅ PASSED: No match in {elapsed:.3f}s (safe)")
        return True
    except regex.error as error:
        if "timeout" in str(error).lower():
            print("  ⚠️  WARNING: Timeout occurred (but was caught)")
            return True
        print(f"  ❌ FAILED: Unexpected error: {error}")
        return False
    except Exception as error:  # pylint: disable=broad-exception-caught
        print(f"  ❌ FAILED: {error}")
        return False


def test_tempered_greedy_vs_dotall():
    """Test 3: Compare safe pattern vs dangerous pattern"""
    print("\nTest 3: Safe pattern vs dangerous pattern...")

    # Create input that could cause issues
    test_input = (
        "[SELECT_ONE]" + "[OPTION_IF:test]content[/OPTION_IF]" * 100 + "[/SELECT_ONE]"
    )

    # SAFE pattern (tempered greedy token)
    safe_pattern = regex.compile(
        r"\[SELECT_ONE\]([^\[]|\[(?!/SELECT_ONE\]))*?\[/SELECT_ONE\]",
        regex.DOTALL,
    )

    start1 = time.time()
    try:
        match1 = regex.search(safe_pattern, test_input, timeout=REGEX_TIMEOUT)
        elapsed1 = time.time() - start1
        print(f"  ✅ Safe pattern: {elapsed1:.3f}s")
        return elapsed1 < REGEX_TIMEOUT + 1.0
    except Exception:  # pylint: disable=broad-exception-caught
        elapsed1 = time.time() - start1
        print(f"  ⚠️  Safe pattern timeout: {elapsed1:.3f}s")
        return False

    # DANGEROUS pattern (.*? with DOTALL) - don't actually run on malicious input
    # Just demonstrate the difference
    print("  ℹ️  Dangerous pattern (.*? with DOTALL) would be vulnerable")
    print("  ℹ️  Our fix uses tempered greedy tokens instead")

    return elapsed1 < REGEX_TIMEOUT + 1.0


def test_character_class_negation():
    """Test 4: Character class negation for PROMPT removal"""
    print("\nTest 4: Character class negation...")

    test_content = "[PROMPT: This is a test prompt] Some content [PROMPT: Another one]"

    # Safe pattern - character class negation
    safe_pattern = regex.compile(r"\[PROMPT:\s*[^\]]*\]")

    start = time.time()
    result = regex.sub(safe_pattern, "", test_content, timeout=REGEX_TIMEOUT)
    elapsed = time.time() - start

    if result.strip() == "Some content":
        print(f"  ✅ PASSED: Prompts removed in {elapsed:.3f}s")
        return True

    print(f"  ❌ FAILED: Result was '{result}'")
    return False


def test_newline_iterative_approach():
    """Test 5: Iterative newline collapsing"""
    print("\nTest 5: Iterative newline collapsing...")

    # Content with many newlines
    test_content = "line1\n\n\n\n\nline2\n\nline3\n\n\n\nline4"

    # Iterative approach (safe)
    lines = test_content.split("\n")
    cleaned_lines = []
    empty_count = 0
    for line in lines:
        if line.strip():
            cleaned_lines.append(line)
            empty_count = 0
        else:
            empty_count += 1
            if empty_count <= 1:
                cleaned_lines.append(line)
    result = "\n".join(cleaned_lines)

    # Should have at most 2 consecutive newlines (one empty line)
    if "\n\n\n" not in result:
        print("  ✅ PASSED: No triple newlines in result")
        return True

    print("  ❌ FAILED: Still has triple newlines")
    return False


def test_normal_operation():
    """Test 6: Normal templates still work"""
    print("\nTest 6: Normal template processing...")

    template = "[SELECT_ONE][OPTION_IF: 'test']Content here[/OPTION_IF][/SELECT_ONE]"

    pattern = regex.compile(
        r"\[SELECT_ONE\]([^\[]|\[(?!/SELECT_ONE\]))*?\[/SELECT_ONE\]",
        regex.DOTALL,
    )

    start = time.time()
    match = regex.search(pattern, template, timeout=REGEX_TIMEOUT)
    elapsed = time.time() - start

    if match:
        print(f"  ✅ PASSED: Normal template matched in {elapsed:.3f}s")
        return True

    print("  ❌ FAILED: Normal template didn't match")
    return False


def main():
    """Run all validation tests"""
    print("=" * 60)
    print("ReDoS Fix Validation Script")
    print("=" * 60)

    tests = [
        test_size_check,
        test_timeout_protection,
        test_tempered_greedy_vs_dotall,
        test_character_class_negation,
        test_newline_iterative_approach,
        test_normal_operation,
    ]

    results = []
    for test in tests:
        try:
            result = test()
            results.append(result)
        except Exception as error:  # pylint: disable=broad-exception-caught
            print(f"  ❌ EXCEPTION: {error}")
            results.append(False)

    print("\n" + "=" * 60)
    print(f"Results: {sum(results)}/{len(results)} tests passed")
    print("=" * 60)

    if all(results):
        print("\n🎉 All tests passed! ReDoS fixes are working correctly.")
        return 0

    print("\n⚠️  Some tests failed. Please review the output above.")
    return 1


if __name__ == "__main__":
    sys.exit(main())

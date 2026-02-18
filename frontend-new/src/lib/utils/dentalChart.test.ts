import { describe, it, expect } from 'vitest';
import { getToothDisplayName } from './dentalChart';

describe('dentalChart utilities', () => {
    describe('getToothDisplayName', () => {
        it('should return correct FDI notation by default', () => {
            expect(getToothDisplayName(11)).toBe('11');
            expect(getToothDisplayName(48)).toBe('48');
        });

        it('should return correct UNS notation', () => {
            expect(getToothDisplayName(11, 'UNS')).toBe('8');
            expect(getToothDisplayName(18, 'UNS')).toBe('1');
            expect(getToothDisplayName(48, 'UNS')).toBe('32');
            expect(getToothDisplayName(55, 'UNS')).toBe('A');
        });

        it('should return correct Palmer notation', () => {
            expect(getToothDisplayName(11, 'PALMER')).toBe('1┘');
            expect(getToothDisplayName(21, 'PALMER')).toBe('└1');
            expect(getToothDisplayName(31, 'PALMER')).toBe('┌1');
            expect(getToothDisplayName(41, 'PALMER')).toBe('1┐');
        });
    });
});

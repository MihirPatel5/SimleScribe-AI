import React, { useState } from 'react';
import { AlertCircle, FileEdit } from 'lucide-react';
import { motion } from 'framer-motion';
import { Button } from '@/components/ui/button';
import { Alert, AlertTitle, AlertDescription } from '@/components/ui/alert';
import { MissedDataModal } from './MissedDataModal';

interface MissedDataFormProps {
    missedData: any[];
    onRecordMissedData: (filledData: Record<string, string>) => void;
    treatmentNote: string;
}

export const MissedDataForm: React.FC<MissedDataFormProps> = ({
    missedData = [],
    onRecordMissedData,
    treatmentNote = '',
}) => {
    const [showModal, setShowModal] = useState(false);

    const getMissedFields = () => {
        if (!Array.isArray(missedData) || missedData.length === 0) return [];

        const noteContent = typeof treatmentNote === 'string' ? treatmentNote : (treatmentNote as any)?.treatment_note || '';

        return missedData.map((item) => {
            const fieldFromBackend = typeof item === 'string' ? item : item.field || item.placeholder || item.key || 'Unknown';
            let actualField = fieldFromBackend;

            const variations = [
                fieldFromBackend,
                fieldFromBackend.replace(/ /g, '_'),
                fieldFromBackend.replace(/_/g, ' '),
            ];

            for (const variant of variations) {
                const escapedVariant = variant.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

                const braceRegex = new RegExp(`\\{(${escapedVariant})\\}`, 'i');
                const braceMatch = noteContent.match(braceRegex);
                if (braceMatch) {
                    actualField = braceMatch[1];
                    break;
                }

                const missingRegex = new RegExp(`\\[missing:\\s*(${escapedVariant})\\]?`, 'i');
                const missingMatch = noteContent.match(missingRegex);
                if (missingMatch) {
                    actualField = missingMatch[1];
                    break;
                }
            }

            const displayName = actualField
                .replace(/_/g, ' ')
                .replace(/\b\w/g, (c: string) => c.toUpperCase());

            return {
                field: actualField,
                displayName: displayName,
            };
        });
    };

    const missedFields = getMissedFields();

    if (missedFields.length === 0) return null;

    return (
        <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            className="mb-6"
        >
            <Alert variant="destructive" className="bg-rose-50 border-rose-200 rounded-3xl p-6 shadow-sm border-2">
                <div className="flex items-start gap-4">
                    <div className="w-12 h-12 rounded-2xl bg-rose-100 flex items-center justify-center flex-shrink-0">
                        <AlertCircle className="w-6 h-6 text-rose-600" />
                    </div>

                    <div className="flex-1">
                        <AlertTitle className="text-lg font-bold text-rose-900 mb-1">
                            Missed Required Data
                        </AlertTitle>
                        <AlertDescription className="text-rose-700 font-medium mb-4">
                            The AI identified {missedFields.length} missing field{missedFields.length > 1 ? 's' : ''} in your note. Please complete them before archiving.
                        </AlertDescription>

                        <div className="bg-white/50 backdrop-blur-sm border border-rose-100 rounded-2xl overflow-hidden mb-5">
                            <table className="w-full text-left">
                                <thead className="bg-rose-100/50">
                                    <tr>
                                        <th className="px-4 py-2 text-[10px] font-bold text-rose-900 uppercase tracking-wider">#</th>
                                        <th className="px-4 py-2 text-[10px] font-bold text-rose-900 uppercase tracking-wider">Field Label</th>
                                        <th className="px-4 py-2 text-[10px] font-bold text-rose-900 uppercase tracking-wider">Technical Key</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-rose-100">
                                    {missedFields.map((item, index) => (
                                        <tr key={index} className="hover:bg-rose-100/30 transition-colors">
                                            <td className="px-4 py-3 text-xs font-bold text-rose-800">{index + 1}</td>
                                            <td className="px-4 py-3 text-sm font-semibold text-slate-700">{item.displayName}</td>
                                            <td className="px-4 py-3 text-xs font-mono text-rose-600">{`{${item.field}}`}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>

                        <Button
                            onClick={() => setShowModal(true)}
                            className="bg-rose-600 hover:bg-rose-700 text-white rounded-2xl px-8 h-12 font-bold shadow-lg shadow-rose-200 gap-2 transition-all active:scale-95"
                        >
                            <FileEdit className="w-4 h-4" />
                            Record Missed Data
                        </Button>
                    </div>
                </div>
            </Alert>

            <MissedDataModal
                isOpen={showModal}
                missedData={missedData}
                onClose={() => setShowModal(false)}
                onSave={onRecordMissedData}
            />
        </motion.div>
    );
};

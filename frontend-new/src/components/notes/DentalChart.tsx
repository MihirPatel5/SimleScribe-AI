import React, { useState, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { teethLayout, getToothOptionId, getToothDisplayName } from '@/lib/utils/dentalChart';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { useNoteStore } from '@/lib/store/noteStore';
import { Card } from '@/components/ui/card';

type DentitionType = 'permanent' | 'deciduous' | 'mixed';

interface DentalChartProps {
    selectedTeeth: number[];
    onToggleTooth: (toothNumber: number) => void;
    singleSelect?: boolean;
    disabled?: boolean;
}

export const DentalChart: React.FC<DentalChartProps> = ({
    selectedTeeth,
    onToggleTooth,
    singleSelect = false,
    disabled = false,
}) => {
    const { toothNumberingSystem } = useNoteStore();
    const [activeTab, setActiveTab] = useState<DentitionType>('permanent');

    const handleToothClick = useCallback((num: number) => {
        if (disabled) return;
        onToggleTooth(num);
    }, [disabled, onToggleTooth]);

    const ToothButton = ({ number }: { number: number }) => {
        const isSelected = selectedTeeth.includes(number);
        const isDisabled = disabled || (singleSelect && selectedTeeth.length > 0 && !isSelected);

        return (
            <motion.button
                whileHover={!isDisabled ? { scale: 1.1 } : {}}
                whileTap={!isDisabled ? { scale: 0.95 } : {}}
                onClick={() => handleToothClick(number)}
                disabled={isDisabled}
                className={cn(
                    "w-10 h-10 rounded-full border-2 font-bold text-xs transition-colors flex items-center justify-center shadow-sm",
                    isSelected
                        ? "bg-blue-600 border-blue-700 text-white shadow-blue-200"
                        : isDisabled
                            ? "bg-gray-50 border-gray-200 text-gray-300 cursor-not-allowed opacity-50"
                            : "bg-white border-blue-200 text-blue-600 hover:border-blue-400 hover:bg-blue-50"
                )}
            >
                {getToothDisplayName(number, toothNumberingSystem)}
            </motion.button>
        );
    };

    const Quadrant = ({ teeth, title, align = 'start' }: { teeth: number[], title: string, align?: 'start' | 'end' }) => (
        <div className={cn("flex flex-col gap-2", align === 'end' ? "items-end text-right" : "items-start")}>
            <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider px-1">{title}</span>
            <div className="flex flex-wrap gap-2">
                {teeth.map(t => <ToothButton key={t} number={t} />)}
            </div>
        </div>
    );

    return (
        <Card className="p-6 bg-slate-50/50 border-slate-200/60 shadow-none">
            <div className="flex items-center justify-between mb-8 pb-4 border-b border-slate-100">
                <h3 className="text-sm font-bold text-slate-700 uppercase tracking-widest flex items-center gap-2">
                    <span className="w-2 h-4 bg-blue-500 rounded-full" />
                    Teeth Chart
                </h3>
                <div className="flex p-1 bg-white rounded-lg border border-slate-200 shadow-sm">
                    {(['permanent', 'deciduous', 'mixed'] as const).map((tab) => (
                        <button
                            key={tab}
                            onClick={() => setActiveTab(tab)}
                            className={cn(
                                "px-4 py-1.5 text-xs font-bold rounded-md transition-all capitalize",
                                activeTab === tab
                                    ? "bg-blue-600 text-white shadow-md shadow-blue-200"
                                    : "text-slate-500 hover:text-blue-600 hover:bg-slate-50"
                            )}
                        >
                            {tab}
                        </button>
                    ))}
                </div>
            </div>

            <div className="space-y-12">
                {/* Upper Row */}
                <div className="grid grid-cols-2 gap-8 relative">
                    <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-px h-full bg-slate-200/50 hidden md:block" />
                    <div className="space-y-6">
                        <Quadrant
                            title="Upper Right"
                            teeth={activeTab === 'deciduous' ? [] : (activeTab === 'mixed' ? [...teethLayout.permanent.upperRight, ...teethLayout.deciduous.upperRight] : teethLayout.permanent.upperRight)}
                        />
                        {activeTab === 'deciduous' && <Quadrant title="Upper Right (Decid)" teeth={teethLayout.deciduous.upperRight} />}
                    </div>
                    <div className="space-y-6">
                        <Quadrant
                            align="end"
                            title="Upper Left"
                            teeth={activeTab === 'deciduous' ? [] : (activeTab === 'mixed' ? [...teethLayout.permanent.upperLeft, ...teethLayout.deciduous.upperLeft] : teethLayout.permanent.upperLeft)}
                        />
                        {activeTab === 'deciduous' && <Quadrant align="end" title="Upper Left (Decid)" teeth={teethLayout.deciduous.upperLeft} />}
                    </div>
                </div>

                <div className="h-px bg-slate-200/60 w-full" />

                {/* Lower Row */}
                <div className="grid grid-cols-2 gap-8 relative">
                    <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-px h-full bg-slate-200/50 hidden md:block" />
                    <div className="space-y-6">
                        <Quadrant
                            title="Lower Right"
                            teeth={activeTab === 'deciduous' ? [] : (activeTab === 'mixed' ? [...teethLayout.permanent.lowerRight, ...teethLayout.deciduous.lowerRight] : teethLayout.permanent.lowerRight)}
                        />
                        {activeTab === 'deciduous' && <Quadrant title="Lower Right (Decid)" teeth={teethLayout.deciduous.lowerRight} />}
                    </div>
                    <div className="space-y-6">
                        <Quadrant
                            align="end"
                            title="Lower Left"
                            teeth={activeTab === 'deciduous' ? [] : (activeTab === 'mixed' ? [...teethLayout.permanent.lowerLeft, ...teethLayout.deciduous.lowerLeft] : teethLayout.permanent.lowerLeft)}
                        />
                        {activeTab === 'deciduous' && <Quadrant align="end" title="Lower Left (Decid)" teeth={teethLayout.deciduous.lowerLeft} />}
                    </div>
                </div>
            </div>

            <div className="mt-8 pt-6 border-t border-slate-100 flex flex-wrap gap-2 items-center">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mr-2">Selection:</span>
                <AnimatePresence mode="popLayout">
                    {selectedTeeth.length === 0 ? (
                        <motion.span
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            className="text-xs text-slate-400 italic"
                        >
                            No teeth selected
                        </motion.span>
                    ) : (
                        selectedTeeth.sort((a, b) => a - b).map(num => (
                            <motion.div
                                key={num}
                                initial={{ scale: 0, opacity: 0 }}
                                animate={{ scale: 1, opacity: 1 }}
                                exit={{ scale: 0, opacity: 0 }}
                                layout
                            >
                                <Badge variant="outline" className="bg-white text-blue-700 border-blue-100 font-bold px-3 py-1">
                                    {toothNumberingSystem} {getToothDisplayName(num, toothNumberingSystem)} ({getToothOptionId(num)})
                                </Badge>
                            </motion.div>
                        ))
                    )}
                </AnimatePresence>
            </div>
        </Card>
    );
};

import React, { useState } from 'react';
import { useNoteStore } from '@/lib/store/noteStore';
import { DentalChart } from './DentalChart';
import { SurfaceSelector } from './SurfaceSelector';
import { getToothType, getToothDisplayName } from '@/lib/utils/dentalChart';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { motion, AnimatePresence } from 'framer-motion';
import { ChevronDown, ChevronUp, Check, Info } from 'lucide-react';

export const KeywordForm: React.FC = () => {
    const {
        procedures,
        activeProcedureId,
        setKeywordSelection,
        setTextInput,
        setTeethSelection,
        setToothSurfaces,
        toothNumberingSystem
    } = useNoteStore();

    const activeProcedure = procedures.find(p => p.id === activeProcedureId);
    const templateData = activeProcedure?.templateData;
    const keywordSelections = activeProcedure?.keywordSelections || {};
    const textInputs = activeProcedure?.textInputs || {};
    const teethSelection = activeProcedure?.teethSelection || [];
    const toothSurfaces = activeProcedure?.toothSurfaces || {};

    const [expandedSection, setExpandedSection] = useState<string | null>(
        templateData?.sections[0]?.section_key || null
    );

    const [activeTooth, setActiveTooth] = useState<number | null>(null);

    if (!activeProcedure || !templateData) return (
        <div className="py-20 text-center">
            <p className="text-slate-400">Please select a template to configure.</p>
        </div>
    );

    const handleToggleKeyword = (_sectionKey: string, optionKey: string) => {
        const current = keywordSelections[optionKey];
        setKeywordSelection(optionKey, !current);
    };

    const handleToggleTooth = (num: number) => {
        const isSelected = teethSelection.includes(num);
        const newSelection = isSelected
            ? teethSelection.filter(n => n !== num)
            : [...teethSelection, num];

        setTeethSelection(newSelection);
        if (!isSelected) {
            setActiveTooth(num);
        } else if (activeTooth === num) {
            setActiveTooth(null);
        }
    };

    const handleToggleSurface = (tooth: number, surface: string) => {
        const current = toothSurfaces[tooth] || [];
        const next = current.includes(surface)
            ? current.filter(s => s !== surface)
            : [...current, surface];
        setToothSurfaces(tooth, next);
    };

    return (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            {/* Sections List */}
            <div className="lg:col-span-2 space-y-4">
                {templateData.sections.map((section) => {
                    const isExpanded = expandedSection === section.section_key;
                    const selectedCount = section.options.filter(o => keywordSelections[o.option_key]).length;

                    return (
                        <Card key={section.section_key} className="overflow-hidden border-slate-200/60 shadow-none bg-white">
                            <button
                                onClick={() => setExpandedSection(isExpanded ? null : section.section_key)}
                                className="w-full flex items-center justify-between p-4 hover:bg-slate-50 transition-colors text-left"
                            >
                                <div className="flex items-center gap-3">
                                    <div className={cn(
                                        "w-8 h-8 rounded-lg flex items-center justify-center transition-colors",
                                        selectedCount > 0 ? "bg-blue-600 text-white" : "bg-slate-100 text-slate-400"
                                    )}>
                                        {selectedCount > 0 ? <Check className="w-4 h-4" /> : <Info className="w-4 h-4" />}
                                    </div>
                                    <div>
                                        <h4 className="font-bold text-slate-900">{section.display_text}</h4>
                                        {section.help_text && <p className="text-[10px] text-slate-400 font-medium italic">{section.help_text}</p>}
                                    </div>
                                </div>
                                <div className="flex items-center gap-3">
                                    {selectedCount > 0 && (
                                        <Badge variant="secondary" className="bg-blue-50 text-blue-600 border-none font-bold">
                                            {selectedCount} Selected
                                        </Badge>
                                    )}
                                    {isExpanded ? <ChevronUp className="w-5 h-5 text-slate-400" /> : <ChevronDown className="w-5 h-5 text-slate-400" />}
                                </div>
                            </button>

                            <AnimatePresence>
                                {isExpanded && (
                                    <motion.div
                                        initial={{ height: 0, opacity: 0 }}
                                        animate={{ height: 'auto', opacity: 1 }}
                                        exit={{ height: 0, opacity: 0 }}
                                        className="overflow-hidden"
                                    >
                                        <div className="p-6 pt-0 border-t border-slate-100">
                                            {section.input_type === 'TOOTH_SELECTOR' ? (
                                                <div className="space-y-6 pt-6">
                                                    <DentalChart
                                                        selectedTeeth={teethSelection}
                                                        onToggleTooth={handleToggleTooth}
                                                    />
                                                </div>
                                            ) : (
                                                <div className="flex flex-wrap gap-2 pt-6">
                                                    {section.options.map((option) => {
                                                        const isSelected = !!keywordSelections[option.option_key];
                                                        return (
                                                            <button
                                                                key={option.option_key}
                                                                onClick={() => handleToggleKeyword(section.section_key, option.option_key)}
                                                                className={cn(
                                                                    "px-4 py-2 rounded-xl text-sm font-bold transition-all border-2",
                                                                    isSelected
                                                                        ? "bg-blue-600 border-blue-600 text-white shadow-lg shadow-blue-100"
                                                                        : "bg-white border-slate-200 text-slate-600 hover:border-blue-400 hover:text-blue-600"
                                                                )}
                                                            >
                                                                {option.display_text}
                                                            </button>
                                                        );
                                                    })}
                                                </div>
                                            )}

                                            {section.input_type === 'TEXT' && (
                                                <div className="mt-6 pt-6 border-t border-slate-100">
                                                    <Input
                                                        placeholder={`Additional notes for ${section.display_text}...`}
                                                        value={textInputs[section.section_key] || ''}
                                                        onChange={(e) => setTextInput(section.section_key, e.target.value)}
                                                        className="bg-slate-50 border-slate-200 rounded-xl"
                                                    />
                                                </div>
                                            )}
                                        </div>
                                    </motion.div>
                                )}
                            </AnimatePresence>
                        </Card>
                    );
                })}
            </div>

            {/* Surface Selection Sidebar (Float) */}
            <div className="space-y-6">
                <Card className="p-6 sticky top-8 border-slate-200/60 bg-white/80 backdrop-blur-md rounded-2xl">
                    <h3 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-6 flex items-center gap-2">
                        Surface Selection
                    </h3>

                    <AnimatePresence mode="wait">
                        {activeTooth ? (
                            <motion.div
                                key={activeTooth}
                                initial={{ opacity: 0, y: 10 }}
                                animate={{ opacity: 1, y: 0 }}
                                exit={{ opacity: 0, y: -10 }}
                                className="space-y-6"
                            >
                                <SurfaceSelector
                                    toothNumber={activeTooth}
                                    selectedSurfaces={toothSurfaces[activeTooth] || []}
                                    onToggleSurface={(s) => handleToggleSurface(activeTooth, s)}
                                    type={getToothType(activeTooth)}
                                />
                            </motion.div>
                        ) : (
                            <motion.div
                                key="empty"
                                initial={{ opacity: 0 }}
                                animate={{ opacity: 1 }}
                                className="py-12 text-center"
                            >
                                <div className="w-12 h-12 bg-slate-50 rounded-full flex items-center justify-center mx-auto mb-4 text-slate-300">
                                    <div className="w-8 h-8 rounded-full border-2 border-dashed border-current" />
                                </div>
                                <p className="text-xs text-slate-400 font-medium italic">
                                    Select a tooth from the chart to configure its surfaces.
                                </p>
                            </motion.div>
                        )}
                    </AnimatePresence>

                    {teethSelection.length > 0 && (
                        <div className="mt-8 pt-6 border-t border-slate-100">
                            <h4 className="text-[10px] font-bold text-slate-400 uppercase mb-3">Recent Selections</h4>
                            <div className="space-y-2 max-h-[200px] overflow-y-auto pr-2">
                                {teethSelection.map(num => (
                                    <button
                                        key={num}
                                        onClick={() => setActiveTooth(num)}
                                        className={cn(
                                            "w-full flex justify-between items-center p-2 rounded-lg transition-colors",
                                            activeTooth === num ? "bg-blue-50 text-blue-600" : "hover:bg-slate-50 text-slate-600"
                                        )}
                                    >
                                        <span className="text-xs font-bold">{getToothDisplayName(num, toothNumberingSystem)} {num}</span>
                                        <ChevronRight className="w-3 h-3" />
                                    </button>
                                ))}
                            </div>
                        </div>
                    )}
                </Card>
            </div>
        </div>
    );
};

const ChevronRight = ({ className }: { className?: string }) => (
    <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
    </svg>
);

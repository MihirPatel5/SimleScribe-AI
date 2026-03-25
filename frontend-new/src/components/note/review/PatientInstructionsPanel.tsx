import React, { useState, useEffect } from 'react';
import { User, X, Plus, Mail, Loader2, Info } from 'lucide-react';
import { toast } from 'react-toastify';
import { motion, AnimatePresence } from 'framer-motion';
import { notesApi } from '@/lib/api/notes';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { EmailUnassignedNoteModal } from './EmailUnassignedNoteModal';

interface Instruction {
    id: number;
    title: string;
    name?: string;
}

interface PatientInstructionsPanelProps {
    workplaceId: number;
    patientEmail?: string;
    addedInstructions: Instruction[];
    onInstructionsChange: (instructions: Instruction[]) => void;
    onSendToPatient: (options: any) => Promise<void>;
    isUnassigned?: boolean;
    preferredPostOpIds?: number[];
}

export const PatientInstructionsPanel: React.FC<PatientInstructionsPanelProps> = ({
    workplaceId,
    addedInstructions = [],
    onInstructionsChange,
    onSendToPatient,
    isUnassigned = false,
    preferredPostOpIds = [],
}) => {
    const [emailPostOp, setEmailPostOp] = useState(false);
    const [emailClinicalNote, setEmailClinicalNote] = useState(false);
    const [selectedInstructionId, setSelectedInstructionId] = useState<string>('');
    const [availableInstructions, setAvailableInstructions] = useState<Instruction[]>([]);
    const [isLoadingInstructions, setIsLoadingInstructions] = useState(false);
    const [sortedInstructions, setSortedInstructions] = useState<Instruction[]>([]);

    const [isModalOpen, setIsModalOpen] = useState(false);
    const [isSending, setIsSending] = useState(false);

    useEffect(() => {
        if (workplaceId) {
            fetchInstructions();
        }
    }, [workplaceId]);

    useEffect(() => {
        if (!availableInstructions.length) {
            setSortedInstructions([]);
            return;
        }

        if (!preferredPostOpIds.length) {
            setSortedInstructions(availableInstructions);
            return;
        }

        const preferredSet = new Set(preferredPostOpIds);
        const preferred = availableInstructions.filter(inst => preferredSet.has(inst.id));
        const others = availableInstructions.filter(inst => !preferredSet.has(inst.id));

        setSortedInstructions([...preferred, ...others]);
    }, [availableInstructions, preferredPostOpIds]);

    const fetchInstructions = async () => {
        setIsLoadingInstructions(true);
        try {
            const response = await notesApi.getPostOpInstructions(workplaceId, 1, 100);
            const results = response.data.results || response.data || [];
            setAvailableInstructions(results);
        } catch (error) {
            console.error('Failed to fetch post-op instructions:', error);
            toast.error('Failed to load instructions');
        } finally {
            setIsLoadingInstructions(false);
        }
    };

    const handleAddInstruction = () => {
        if (!selectedInstructionId) return;

        const instructionToAdd = availableInstructions.find(
            (inst) => inst.id.toString() === selectedInstructionId
        );

        if (!instructionToAdd) return;

        if (addedInstructions.some((inst) => inst.id === instructionToAdd.id)) {
            toast.warn('This instruction is already added.');
            return;
        }

        onInstructionsChange([...addedInstructions, instructionToAdd]);
        setSelectedInstructionId('');
        toast.success('Instruction added');
    };

    const handleRemoveInstruction = (instructionId: number) => {
        onInstructionsChange(addedInstructions.filter((inst) => inst.id !== instructionId));
    };

    const handleSendClick = () => {
        if (!emailPostOp && !emailClinicalNote) {
            toast.error('Please select Clinical Note and/or Post-Operative Instructions.');
            return;
        }

        if (emailPostOp && addedInstructions.length === 0) {
            toast.error('Please add at least one Post-Operative Instruction.');
            return;
        }

        if (isUnassigned) {
            setIsModalOpen(true);
            return;
        }

        const selectedOptions = {
            emailPostOp,
            emailClinicalNote,
            instructions: addedInstructions,
        };

        setIsSending(true);
        onSendToPatient(selectedOptions).finally(() => setIsSending(false));
    };

    const handleModalSendEmail = async (patientDetails: any) => {
        setIsSending(true);
        const selectedOptions = {
            emailPostOp,
            emailClinicalNote,
            instructions: addedInstructions,
            ...patientDetails,
        };

        try {
            await onSendToPatient(selectedOptions);
            setIsModalOpen(false);
        } catch (error) {
            console.error('Failed to send email:', error);
        } finally {
            setIsSending(false);
        }
    };

    return (
        <Card className="p-6 border-slate-200/60 shadow-sm rounded-3xl bg-white overflow-hidden">
            <div className="flex items-center gap-3 mb-6">
                <div className="w-10 h-10 rounded-2xl bg-blue-50 flex items-center justify-center">
                    <User className="w-5 h-5 text-blue-600" />
                </div>
                <div>
                    <h3 className="text-lg font-bold text-slate-900 leading-none mb-1">For Patient</h3>
                    <p className="text-xs text-slate-500 font-medium">Send notes & instructions</p>
                </div>
            </div>

            <div className="space-y-4 mb-6">
                <div className="flex items-center space-x-3 group cursor-pointer" onClick={() => setEmailPostOp(!emailPostOp)}>
                    <Checkbox id="postOp" checked={emailPostOp} onCheckedChange={(checked) => setEmailPostOp(!!checked)} className="rounded-md border-slate-300 data-[state=checked]:bg-blue-600 data-[state=checked]:border-blue-600" />
                    <Label htmlFor="postOp" className="text-sm font-semibold text-slate-700 cursor-pointer group-hover:text-slate-900 transition-colors">
                        Post-Op Information & Care Guides
                    </Label>
                </div>

                <div className="flex items-center space-x-3 group cursor-pointer" onClick={() => setEmailClinicalNote(!emailClinicalNote)}>
                    <Checkbox id="clinicalNote" checked={emailClinicalNote} onCheckedChange={(checked) => setEmailClinicalNote(!!checked)} className="rounded-md border-slate-300 data-[state=checked]:bg-blue-600 data-[state=checked]:border-blue-600" />
                    <Label htmlFor="clinicalNote" className="text-sm font-semibold text-slate-700 cursor-pointer group-hover:text-slate-900 transition-colors">
                        Clinical Note
                    </Label>
                </div>
            </div>

            <div className="space-y-4">
                <div className="flex gap-2">
                    <div className="flex-1">
                        <Select value={selectedInstructionId} onValueChange={setSelectedInstructionId} disabled={isLoadingInstructions}>
                            <SelectTrigger className="rounded-xl border-slate-200 h-11">
                                <SelectValue placeholder={isLoadingInstructions ? "Loading..." : "Select Care Guide"} />
                            </SelectTrigger>
                            <SelectContent className="rounded-xl border-slate-200 shadow-xl">
                                {sortedInstructions
                                    .filter(inst => !addedInstructions.some(added => added.id === inst.id))
                                    .map((inst) => (
                                        <SelectItem key={inst.id} value={inst.id.toString()} className="rounded-lg">
                                            {inst.title || inst.name}
                                        </SelectItem>
                                    ))}
                            </SelectContent>
                        </Select>
                    </div>
                    <Button
                        onClick={handleAddInstruction}
                        disabled={!selectedInstructionId || isLoadingInstructions}
                        className="bg-slate-900 hover:bg-slate-800 text-white rounded-xl h-11 px-4 shadow-sm"
                    >
                        <Plus className="w-4 h-4" />
                    </Button>
                </div>

                <div className="space-y-2">
                    <AnimatePresence mode="popLayout">
                        {addedInstructions.length === 0 ? (
                            <motion.div
                                initial={{ opacity: 0 }}
                                animate={{ opacity: 1 }}
                                className="flex items-center gap-2 p-3 bg-slate-50 rounded-2xl border border-slate-100 text-slate-400 text-xs italic"
                            >
                                <Info className="w-3 h-3" />
                                No instructions selected
                            </motion.div>
                        ) : (
                            addedInstructions.map((instruction) => (
                                <motion.div
                                    key={instruction.id}
                                    initial={{ opacity: 0, x: -10 }}
                                    animate={{ opacity: 1, x: 0 }}
                                    exit={{ opacity: 0, scale: 0.95 }}
                                    className="flex items-center justify-between bg-white border border-slate-200 p-3 rounded-2xl shadow-sm hover:border-blue-200 hover:bg-blue-50/30 transition-all group"
                                >
                                    <span className="text-sm font-bold text-slate-700 truncate mr-2">
                                        {instruction.title || instruction.name}
                                    </span>
                                    <button
                                        onClick={() => handleRemoveInstruction(instruction.id)}
                                        className="text-slate-400 hover:text-rose-500 hover:bg-rose-50 p-1.5 rounded-lg transition-all"
                                    >
                                        <X className="w-3 h-3" />
                                    </button>
                                </motion.div>
                            ))
                        )}
                    </AnimatePresence>
                </div>
            </div>

            <Button
                onClick={handleSendClick}
                disabled={isSending}
                className="w-full mt-6 bg-blue-600 hover:bg-blue-700 text-white rounded-2xl h-12 shadow-lg shadow-blue-200 font-bold gap-2 transition-all active:scale-95"
            >
                {isSending ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                    <Mail className="w-4 h-4" />
                )}
                {isUnassigned ? 'Email to Patient' : 'Email to Patient'}
            </Button>

            <EmailUnassignedNoteModal
                isOpen={isModalOpen}
                onClose={() => setIsModalOpen(false)}
                onSendEmail={handleModalSendEmail}
                isLoading={isSending}
                isInfoSheetsOnly={emailPostOp && !emailClinicalNote}
                isClinicalNoteSelected={emailClinicalNote}
            />
        </Card>
    );
};

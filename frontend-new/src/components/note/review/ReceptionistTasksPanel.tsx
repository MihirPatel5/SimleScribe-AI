import React, { useState, useEffect } from 'react';
import { Users, Plus, X, Loader2, Info, Send } from 'lucide-react';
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

interface Task {
    id: number;
    title: string;
    name?: string;
}

interface ReceptionistTasksPanelProps {
    workplaceId: number;
    patientId?: number;
    treatmentNote: string;
    addedTasks: Task[];
    onTasksChange: (tasks: Task[]) => void;
    onSendToReceptionist: (options: any) => void;
    keywordsData?: any[];
}

export const ReceptionistTasksPanel: React.FC<ReceptionistTasksPanelProps> = ({
    workplaceId,
    patientId,
    treatmentNote,
    addedTasks = [],
    onTasksChange,
    onSendToReceptionist,
    keywordsData = [],
}) => {
    const [emailClinicalNote, setEmailClinicalNote] = useState(false);
    const [emailCareCallInstructions, setEmailCareCallInstructions] = useState(false);
    const [selectedTaskId, setSelectedTaskId] = useState<string>('');
    const [availableTasks, setAvailableTasks] = useState<Task[]>([]);
    const [isLoadingTasks, setIsLoadingTasks] = useState(false);
    const [isSending, setIsSending] = useState(false);

    useEffect(() => {
        if (workplaceId) {
            fetchTasks();
        }
    }, [workplaceId]);

    const fetchTasks = async () => {
        setIsLoadingTasks(true);
        try {
            const response = await notesApi.getCareCallInstructions(workplaceId, 1, 100);
            const results = response.data.results || response.data || [];
            setAvailableTasks(results);
        } catch (error) {
            console.error('Failed to fetch receptionist tasks:', error);
            toast.error('Failed to load tasks');
        } finally {
            setIsLoadingTasks(false);
        }
    };

    const handleAddTask = () => {
        if (!selectedTaskId) return;

        const taskToAdd = availableTasks.find((t) => t.id.toString() === selectedTaskId);
        if (!taskToAdd) return;

        if (addedTasks.some((t) => t.id === taskToAdd.id)) {
            toast.warn('This task is already added.');
            return;
        }

        onTasksChange([...addedTasks, taskToAdd]);
        setSelectedTaskId('');
        toast.success('Task added');
    };

    const handleRemoveTask = (taskId: number) => {
        onTasksChange(addedTasks.filter((t) => t.id !== taskId));
    };

    const handleSendClick = async () => {
        if (!emailClinicalNote && !emailCareCallInstructions) {
            toast.warn('Please select at least one email option.');
            return;
        }

        if (emailCareCallInstructions && addedTasks.length === 0) {
            toast.warn('Please add at least one Follow-Up Instruction.');
            return;
        }

        if (!patientId || !workplaceId) {
            toast.error('Patient or workplace information is missing.');
            return;
        }

        setIsSending(true);
        try {
            const keyword_selections: Record<string, string[]> = {};
            const text_inputs: Record<string, string> = {};

            if (keywordsData.length > 0) {
                keywordsData.forEach((item) => {
                    if (item.sectionTitle && item.selectedOptions?.length > 0) {
                        keyword_selections[item.sectionTitle] = item.selectedOptions;
                    }
                    if (item.sectionTitle === 'TEXT INPUTS' && item.textInputs) {
                        Object.assign(text_inputs, item.textInputs);
                    }
                });
            }

            const payload = {
                workplace_id: workplaceId,
                patient_id: patientId,
                treatment_note: treatmentNote,
                care_call_instruction_ids: addedTasks.map((t) => t.id),
                email_clinical_note: emailClinicalNote,
                email_care_call_instructions: emailCareCallInstructions,
                keyword_selections,
                text_inputs,
            };

            await notesApi.sendReceptionistEmail(payload);
            toast.success('Receptionist notified!');
            onSendToReceptionist({
                emailClinicalNote,
                emailCareCallInstructions,
                tasks: addedTasks,
            });
        } catch (error) {
            console.error('Failed to send to receptionist:', error);
            toast.error('Failed to notify receptionist');
        } finally {
            setIsSending(false);
        }
    };

    return (
        <Card className="p-6 border-slate-200/60 shadow-sm rounded-3xl bg-white overflow-hidden">
            <div className="flex items-center gap-3 mb-6">
                <div className="w-10 h-10 rounded-2xl bg-teal-50 flex items-center justify-center">
                    <Users className="w-5 h-5 text-teal-600" />
                </div>
                <div>
                    <h3 className="text-lg font-bold text-slate-900 leading-none mb-1">For Receptionist</h3>
                    <p className="text-xs text-slate-500 font-medium">Delegate tasks to staff</p>
                </div>
            </div>

            <div className="space-y-4 mb-8">
                <div className="flex items-center space-x-3 group cursor-pointer" onClick={() => setEmailClinicalNote(!emailClinicalNote)}>
                    <Checkbox id="recNote" checked={emailClinicalNote} onCheckedChange={(checked) => setEmailClinicalNote(!!checked)} className="rounded-md border-slate-300 data-[state=checked]:bg-teal-600 data-[state=checked]:border-teal-600" />
                    <Label htmlFor="recNote" className="text-sm font-semibold text-slate-700 cursor-pointer group-hover:text-slate-900 transition-colors">
                        Note, Info & Care Guides
                    </Label>
                </div>

                <div className="flex items-center space-x-3 group cursor-pointer" onClick={() => setEmailCareCallInstructions(!emailCareCallInstructions)}>
                    <Checkbox id="recTasks" checked={emailCareCallInstructions} onCheckedChange={(checked) => setEmailCareCallInstructions(!!checked)} className="rounded-md border-slate-300 data-[state=checked]:bg-teal-600 data-[state=checked]:border-teal-600" />
                    <Label htmlFor="recTasks" className="text-sm font-semibold text-slate-700 cursor-pointer group-hover:text-slate-900 transition-colors">
                        Patient Follow-Up Instructions
                    </Label>
                </div>
            </div>

            <div className="space-y-4">
                <div className="flex gap-2">
                    <div className="flex-1">
                        <Select value={selectedTaskId} onValueChange={setSelectedTaskId} disabled={isLoadingTasks}>
                            <SelectTrigger className="rounded-xl border-slate-200 h-11">
                                <SelectValue placeholder={isLoadingTasks ? "Loading..." : "Select Follow-Up"} />
                            </SelectTrigger>
                            <SelectContent className="rounded-xl border-slate-200 shadow-xl">
                                {availableTasks
                                    .filter(t => !addedTasks.some(added => added.id === t.id))
                                    .map((t) => (
                                        <SelectItem key={t.id} value={t.id.toString()} className="rounded-lg">
                                            {t.title || t.name}
                                        </SelectItem>
                                    ))}
                            </SelectContent>
                        </Select>
                    </div>
                    <Button
                        onClick={handleAddTask}
                        disabled={!selectedTaskId || isLoadingTasks}
                        className="bg-slate-900 hover:bg-slate-800 text-white rounded-xl h-11 px-4 shadow-sm"
                    >
                        <Plus className="w-4 h-4" />
                    </Button>
                </div>

                <div className="space-y-2">
                    <AnimatePresence mode="popLayout">
                        {addedTasks.length === 0 ? (
                            <motion.div
                                initial={{ opacity: 0 }}
                                animate={{ opacity: 1 }}
                                className="flex items-center gap-2 p-3 bg-slate-50 rounded-2xl border border-slate-100 text-slate-400 text-xs italic"
                            >
                                <Info className="w-3 h-3" />
                                No follow-up assigned
                            </motion.div>
                        ) : (
                            addedTasks.map((task) => (
                                <motion.div
                                    key={task.id}
                                    initial={{ opacity: 0, x: -10 }}
                                    animate={{ opacity: 1, x: 0 }}
                                    exit={{ opacity: 0, scale: 0.95 }}
                                    className="flex items-center justify-between bg-white border border-slate-200 p-3 rounded-2xl shadow-sm hover:border-teal-200 hover:bg-teal-50/30 transition-all group"
                                >
                                    <span className="text-sm font-bold text-slate-700 truncate mr-2">
                                        {task.title || task.name}
                                    </span>
                                    <button
                                        onClick={() => handleRemoveTask(task.id)}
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
                className="w-full mt-6 bg-teal-600 hover:bg-teal-700 text-white rounded-2xl h-12 shadow-lg shadow-teal-200 font-bold gap-2 transition-all active:scale-95"
            >
                {isSending ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                    <Send className="w-4 h-4" />
                )}
                Notify Receptionist
            </Button>
        </Card>
    );
};

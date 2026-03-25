import React, { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useNoteStore } from '@/lib/store/noteStore';
import { useWorkplaceStore } from '@/lib/store/workplaceStore';
import { TemplateSelector } from '@/components/notes/TemplateSelector';
import { KeywordForm } from '@/components/notes/KeywordForm';
import { notesApi } from '@/lib/api/notes';
import { patientApi } from '@/lib/api/patient';
import type { NoteTemplate, GenerateNotePayload } from '@/lib/api/notes';
import { useMutation } from '@tanstack/react-query';
import { PatientInstructionsPanel } from '@/components/note/review/PatientInstructionsPanel';
import { ReceptionistTasksPanel } from '@/components/note/review/ReceptionistTasksPanel';
import { MissedDataForm } from '@/components/note/review/MissedDataForm';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { PageTransition } from '@/components/shared/PageTransition';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { ArrowLeft, Sparkles, BookOpen, ClipboardCheck, Loader2, Send, User, X, Plus, Mic } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { cn } from '@/lib/utils';
import { toast } from 'react-toastify';
import { preferencesApi } from '@/lib/api/preferences';

export const NewNotePage: React.FC = () => {
    const navigate = useNavigate();
    const [searchParams] = useSearchParams();
    const patientId = searchParams.get('patientId');
    const { activeWorkplace } = useWorkplaceStore();
    const [patient, setPatient] = useState<any>(null);

    const {
        currentStep,
        setStep,
        procedures,
        activeProcedureId,
        addProcedure,
        selectProcedure,
        removeProcedure,
        missedData,
        setMissedData,
        setGeneratedNote,
        setGenerating,
        isGenerating,
        generatedNote,
        resetWizard,
        setNumberingSystem,
    } = useNoteStore();

    // @ts-ignore - Used in future for per-procedure info if needed
    const _activeProcedure = procedures.find(p => p.id === activeProcedureId);

    const [isArchiving, setIsArchiving] = useState(false);
    const [addedInstructions, setAddedInstructions] = useState<any[]>([]);
    const [addedTasks, setAddedTasks] = useState<any[]>([]);
    const selectedPatientId = patientId ? parseInt(patientId) : null;

    useEffect(() => {
        if (patientId && activeWorkplace) {
            patientApi.getPatientDetail(activeWorkplace.id, parseInt(patientId))
                .then(res => setPatient(res.data))
                .catch(err => console.error('Failed to fetch patient context:', err));
        }
    }, [patientId, activeWorkplace]);

    const parseTemplateMutation = useMutation({
        mutationFn: (template: NoteTemplate) => notesApi.parseKeywords(template.id),
        onSuccess: (data, template) => {
            addProcedure(template.id, template.Template_Name, data.data);
            setStep(2);
        },
        onError: () => {
            toast.error('Failed to parse template keywords.');
        }
    });

    const generateNoteMutation = useMutation({
        mutationFn: (payload: GenerateNotePayload) => notesApi.generateNote(payload),
        onMutate: () => setGenerating(true),
        onSuccess: (data) => {
            setGeneratedNote(data.data.treatment_note);
            setMissedData(data.data.missed_data || []);
            setStep(3);
        },
        onError: () => {
            toast.error('AI Note generation failed.');
        },
        onSettled: () => setGenerating(false)
    });

    useEffect(() => {
        const workplaceId = localStorage.getItem('currentWorkplaceId');
        if (workplaceId) {
            preferencesApi.getWorkplacePreferences(workplaceId)
                .then(res => {
                    if (res.data.tooth_numbering_system) {
                        setNumberingSystem(res.data.tooth_numbering_system);
                    }
                })
                .catch(err => console.error('Failed to fetch workplace prefs:', err));
        }
    }, [setNumberingSystem]);

    const handleTemplateSelect = (template: NoteTemplate) => {
        parseTemplateMutation.mutate(template);
    };

    const handleGenerate = () => {
        if (procedures.length === 0) return;

        const payload: GenerateNotePayload = {
            procedures: procedures.map(p => ({
                template_id: p.templateId,
                keyword_selections: p.keywordSelections,
                text_inputs: p.textInputs
            }))
        };

        generateNoteMutation.mutate(payload);
    };

    const handleRecordMissedData = (filledData: Record<string, string>) => {
        let updatedNote = generatedNote || '';
        Object.entries(filledData).forEach(([key, value]) => {
            const variations = [key, key.replace(/ /g, '_'), key.replace(/_/g, ' ')];
            variations.forEach((variant) => {
                const escapedKey = variant.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
                const bracePattern = new RegExp(`\\{${escapedKey}\\}`, 'gi');
                updatedNote = updatedNote.replace(bracePattern, value);
                const missingPattern = new RegExp(`\\[missing:\\s*${escapedKey}\\]`, 'gi');
                updatedNote = updatedNote.replace(missingPattern, value);
            });
        });
        setGeneratedNote(updatedNote);
        toast.success('Missing data updated');
    };

    const handleArchiveAsPDF = async () => {
        if (!activeWorkplace || !selectedPatientId || !generatedNote) {
            toast.error('Missing required info for archive');
            return;
        }

        setIsArchiving(true);
        try {
            const payload = {
                workplace_id: activeWorkplace.id,
                patient_id: selectedPatientId,
                treatment_note: generatedNote,
                post_op_instruction_ids: addedInstructions.map(i => i.id),
                care_call_instruction_ids: addedTasks.map(t => t.id),
                template_ids: procedures.map(t => t.templateId),
            };

            await notesApi.archivePdf(payload);
            toast.success('Note archived as PDF');
            resetWizard();
            navigate(`/dashboard/patients/${selectedPatientId}/history`);
        } catch (error) {
            console.error('Failed to archive:', error);
            toast.error('Failed to archive note');
        } finally {
            setIsArchiving(false);
        }
    };

    const handleSendToPatient = async (options: any) => {
        if (!activeWorkplace) return;
        try {
            const payload = {
                ...options,
                workplace_id: activeWorkplace.id,
                patient_id: selectedPatientId,
                treatment_note: generatedNote,
            };
            await notesApi.sendNote(payload);
            toast.success('Sent to patient');
        } catch (error) {
            console.error('Failed to send:', error);
            toast.error('Failed to send to patient');
        }
    };

    const steps = [
        { id: 1, title: 'Template', icon: BookOpen },
        { id: 2, title: 'Configure', icon: Sparkles },
        { id: 3, title: 'Review', icon: ClipboardCheck },
    ];

    const handleBack = () => {
        if (currentStep === 1) {
            navigate('/dashboard');
        } else if (currentStep === 2) {
            setStep(1);
        } else if (currentStep === 3) {
            setStep(2);
        }
    };

    return (
        <DashboardLayout>
            <PageTransition>
                <div className="min-h-[calc(100vh-12rem)] pb-20">
                    {/* Header & Stepper */}
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between mb-10 gap-6">
                        <div className="flex items-center gap-4">
                            <Button
                                variant="ghost"
                                size="icon"
                                onClick={handleBack}
                                className="hover:bg-blue-50 hover:text-blue-600 transition-colors rounded-xl h-12 w-12"
                            >
                                <ArrowLeft className="w-5 h-5" />
                            </Button>
                            <div>
                                <h1 className="text-3xl font-black text-slate-900 tracking-tight flex items-center gap-3">
                                    {currentStep === 1 ? 'Select Template' : currentStep === 2 ? 'Configure Note' : 'Review & Finalize'}
                                    <span className="text-blue-600">AI</span>
                                </h1>
                                {patient && (
                                    <Badge variant="outline" className="mt-1 gap-2 border-blue-200 bg-blue-50 text-blue-700 py-1 px-3 rounded-full">
                                        <User className="w-3 h-3" />
                                        Patient: {patient.patient_name}
                                    </Badge>
                                )}
                            </div>
                        </div>

                        {/* Stepper */}
                        <div className="flex items-center bg-white p-2 border border-slate-200 rounded-2xl shadow-sm">
                            {steps.map((step, idx) => {
                                const Icon = step.icon;
                                const isActive = currentStep === step.id;
                                const isCompleted = currentStep > step.id;

                                return (
                                    <React.Fragment key={step.id}>
                                        <div className={cn(
                                            "flex items-center gap-2 px-4 py-2 rounded-xl transition-all",
                                            isActive ? "bg-blue-600 text-white shadow-lg shadow-blue-100" : isCompleted ? "bg-blue-50 text-blue-600" : "text-slate-400"
                                        )}>
                                            <Icon className={cn("w-4 h-4", isActive ? "animate-pulse" : "")} />
                                            <span className="text-[10px] font-black uppercase tracking-widest hidden sm:inline">{step.title}</span>
                                        </div>
                                        {idx < steps.length - 1 && (
                                            <div className="mx-2 w-4 h-px bg-slate-200" />
                                        )}
                                    </React.Fragment>
                                );
                            })}
                        </div>
                    </div>

                    <div className="relative">
                        <AnimatePresence mode="wait">
                            {currentStep === 1 ? (
                                <motion.div
                                    key="step1"
                                    initial={{ opacity: 0, y: 20 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    exit={{ opacity: 0, y: -20 }}
                                >
                                    {procedures.length > 0 && (
                                        <div className="mb-8 flex flex-wrap gap-3">
                                            {procedures.map(p => (
                                                <Badge
                                                    key={p.id}
                                                    variant="secondary"
                                                    className="px-4 py-2 rounded-xl bg-blue-50 text-blue-700 border-blue-100 flex items-center gap-2 cursor-pointer"
                                                    onClick={() => { selectProcedure(p.id); setStep(2); }}
                                                >
                                                    {p.templateName}
                                                    <X className="w-3 h-3 hover:text-red-500" onClick={(e) => { e.stopPropagation(); removeProcedure(p.id); }} />
                                                </Badge>
                                            ))}
                                            <Button variant="outline" size="sm" onClick={() => setStep(2)} className="rounded-xl border-dashed h-10 px-6 font-bold text-blue-600 border-blue-200">
                                                Back to Configuration
                                            </Button>
                                        </div>
                                    )}
                                    <TemplateSelector onSelect={handleTemplateSelect} />
                                </motion.div>
                            ) : currentStep === 2 ? (
                                <motion.div
                                    key="step2"
                                    initial={{ opacity: 0, y: 20 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    exit={{ opacity: 0, y: -20 }}
                                    className="max-w-7xl mx-auto"
                                >
                                    <div className="flex gap-4 mb-6 overflow-x-auto pb-2 scrollbar-hide">
                                        {procedures.map(p => (
                                            <Button
                                                key={p.id}
                                                variant={activeProcedureId === p.id ? 'default' : 'outline'}
                                                onClick={() => selectProcedure(p.id)}
                                                className={cn(
                                                    "rounded-xl font-bold gap-2 whitespace-nowrap",
                                                    activeProcedureId === p.id ? "bg-blue-600 shadow-lg shadow-blue-100" : "text-slate-600 border-slate-200"
                                                )}
                                            >
                                                {p.templateName}
                                            </Button>
                                        ))}
                                        <Button
                                            variant="outline"
                                            onClick={() => setStep(1)}
                                            className="rounded-xl border-dashed border-blue-200 text-blue-600 font-bold gap-2 whitespace-nowrap"
                                        >
                                            <Plus className="w-4 h-4" />
                                            Add Another
                                        </Button>
                                    </div>

                                    <KeywordForm />

                                    {/* Floating Action Bar */}
                                    <div className="fixed bottom-8 left-1/2 -translate-x-1/2 w-full max-w-sm px-4 z-50">
                                        <Card className="p-3 bg-white/80 backdrop-blur-xl border-slate-200/60 shadow-2xl rounded-2xl flex gap-3">
                                            <Button
                                                variant="ghost"
                                                onClick={() => { resetWizard(); navigate('/dashboard'); }}
                                                className="flex-1 rounded-xl font-bold h-12"
                                            >
                                                Cancel
                                            </Button>
                                            <Button
                                                onClick={handleGenerate}
                                                disabled={isGenerating || procedures.length === 0}
                                                className="flex-[1.5] bg-blue-600 hover:bg-blue-700 text-white rounded-xl shadow-lg shadow-blue-200 font-bold h-12 gap-2"
                                            >
                                                {isGenerating ? (
                                                    <>
                                                        <Loader2 className="w-4 h-4 animate-spin" />
                                                        Generating...
                                                    </>
                                                ) : (
                                                    <>
                                                        <Sparkles className="w-4 h-4" />
                                                        Generate AI Note
                                                    </>
                                                )}
                                            </Button>
                                        </Card>
                                    </div>
                                </motion.div>
                            ) : currentStep === 3 ? (
                                <motion.div
                                    key="step3"
                                    initial={{ opacity: 0, y: 20 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    exit={{ opacity: 0, y: -20 }}
                                    className="max-w-7xl mx-auto pb-32"
                                >
                                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                                        <div className="lg:col-span-8 space-y-6">
                                            {/* AI Transcript Bar (Functional Parity) */}
                                            <div className="bg-slate-900 text-white p-4 rounded-3xl flex items-center justify-between gap-6 shadow-xl overflow-hidden relative group">
                                                <div className="absolute inset-0 bg-blue-600/10 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none" />
                                                <div className="flex items-center gap-4 flex-1">
                                                    <div className="w-10 h-10 rounded-2xl bg-white/10 flex items-center justify-center animate-pulse">
                                                        <Mic className="w-5 h-5 text-blue-400" />
                                                    </div>
                                                    <div className="flex-1 truncate">
                                                        <p className="text-[10px] font-black text-blue-400 uppercase tracking-widest mb-0.5">Recording Stream</p>
                                                        <p className="text-sm font-medium text-slate-300 truncate">Transcript or recording status will appear here...</p>
                                                    </div>
                                                </div>
                                                <Button size="sm" className="bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold px-6 border-none">
                                                    Stop Recording
                                                </Button>
                                            </div>

                                            {/* Missed Data Alert */}
                                            {missedData.length > 0 && (
                                                <MissedDataForm
                                                    missedData={missedData}
                                                    treatmentNote={generatedNote || ''}
                                                    onRecordMissedData={handleRecordMissedData}
                                                />
                                            )}

                                            {generatedNote && (
                                                <Card className="p-0 border-slate-200 overflow-hidden rounded-3xl bg-white shadow-sm">
                                                    <div className="p-6 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                                                        <div>
                                                            <h3 className="font-bold text-slate-900 leading-none mb-1">Final Treatment Note</h3>
                                                            <p className="text-xs text-slate-500 font-medium">Review and edit the AI-generated content</p>
                                                        </div>
                                                        <Badge className="bg-blue-100 text-blue-700 border-none font-bold">AI Generated</Badge>
                                                    </div>
                                                    <div className="p-8">
                                                        <textarea
                                                            className="w-full min-h-[500px] bg-transparent border-none focus:ring-0 text-slate-700 leading-relaxed font-medium resize-none text-lg"
                                                            value={generatedNote || ''}
                                                            onChange={(e) => setGeneratedNote(e.target.value)}
                                                        />
                                                    </div>
                                                    <div className="p-6 border-t border-slate-100 bg-slate-50/50 flex justify-end gap-3">
                                                        <Button variant="outline" onClick={() => setStep(2)} className="rounded-xl font-bold px-6 h-12">
                                                            Edit Selections
                                                        </Button>
                                                        <Button
                                                            onClick={handleArchiveAsPDF}
                                                            disabled={isArchiving}
                                                            className="bg-blue-600 hover:bg-blue-700 text-white rounded-xl shadow-lg shadow-blue-200 font-bold px-10 gap-2 h-12"
                                                        >
                                                            {isArchiving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                                                            Archive as PDF
                                                        </Button>
                                                    </div>
                                                </Card>
                                            )}
                                        </div>

                                        <div className="lg:col-span-4 space-y-6">
                                            <PatientInstructionsPanel
                                                workplaceId={activeWorkplace?.id || 0}
                                                addedInstructions={addedInstructions}
                                                onInstructionsChange={setAddedInstructions}
                                                onSendToPatient={handleSendToPatient}
                                                isUnassigned={!selectedPatientId}
                                            />

                                            <ReceptionistTasksPanel
                                                workplaceId={activeWorkplace?.id || 0}
                                                patientId={selectedPatientId || undefined}
                                                treatmentNote={generatedNote || ''}
                                                addedTasks={addedTasks}
                                                onTasksChange={setAddedTasks}
                                                onSendToReceptionist={() => { }}
                                            />
                                        </div>
                                    </div>
                                </motion.div>
                            ) : null}
                        </AnimatePresence>
                    </div>
                </div>
            </PageTransition>
        </DashboardLayout>
    );
};

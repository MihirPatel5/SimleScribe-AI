import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useNoteStore } from '@/lib/store/noteStore';
import { TemplateSelector } from '@/components/notes/TemplateSelector';
import { KeywordForm } from '@/components/notes/KeywordForm';
import { notesApi } from '@/lib/api/notes';
import type { NoteTemplate, GenerateNotePayload } from '@/lib/api/notes';
import { useMutation } from '@tanstack/react-query';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { PageTransition } from '@/components/shared/PageTransition';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { ArrowLeft, Sparkles, BookOpen, ClipboardCheck, Loader2, Send } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { cn } from '@/lib/utils';
import { toast } from 'react-toastify';
import { preferencesApi } from '@/lib/api/preferences';
import { useEffect } from 'react';

export const NewNotePage: React.FC = () => {
    const navigate = useNavigate();
    const {
        currentStep,
        setStep,
        selectedTemplateId,
        selectTemplate,
        keywordSelections,
        textInputs,
        setGeneratedNote,
        setGenerating,
        isGenerating,
        generatedNote,
        resetWizard,
        setNumberingSystem
    } = useNoteStore();

    const parseTemplateMutation = useMutation({
        mutationFn: (templateId: number) => notesApi.parseKeywords(templateId),
        onSuccess: (data, templateId) => {
            selectTemplate(templateId, data.data);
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
        parseTemplateMutation.mutate(template.id);
    };

    const handleGenerate = () => {
        if (!selectedTemplateId) return;

        const payload: GenerateNotePayload = {
            procedures: [
                {
                    template_id: selectedTemplateId,
                    keyword_selections: keywordSelections,
                    text_inputs: textInputs
                }
            ]
        };

        generateNoteMutation.mutate(payload);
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
            selectTemplate(null);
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
                                <p className="text-slate-500 font-medium">
                                    {currentStep === 1 ? 'Choose a clinical procedure to begin.' : currentStep === 2 ? 'Customize treatment details and selections.' : 'Review and send the generated clinical note.'}
                                </p>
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
                                    <KeywordForm />

                                    {/* Floating Action Bar */}
                                    <div className="fixed bottom-8 left-1/2 -translate-x-1/2 w-full max-w-sm px-4 z-50">
                                        <Card className="p-3 bg-white/80 backdrop-blur-xl border-slate-200/60 shadow-2xl rounded-2xl flex gap-3">
                                            <Button
                                                variant="ghost"
                                                onClick={() => { selectTemplate(null); setStep(1); }}
                                                className="flex-1 rounded-xl font-bold h-12"
                                            >
                                                Cancel
                                            </Button>
                                            <Button
                                                onClick={handleGenerate}
                                                disabled={isGenerating}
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
                                    className="max-w-4xl mx-auto"
                                >
                                    <Card className="p-0 border-slate-200 overflow-hidden rounded-3xl bg-white shadow-sm">
                                        <div className="p-6 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                                            <h3 className="font-bold text-slate-900">Final Treatment Note</h3>
                                            <Badge className="bg-blue-100 text-blue-700 border-none font-bold">AI Generated</Badge>
                                        </div>
                                        <div className="p-8">
                                            <textarea
                                                className="w-full min-h-[400px] bg-transparent border-none focus:ring-0 text-slate-700 leading-relaxed font-medium resize-none text-lg"
                                                value={generatedNote || ''}
                                                onChange={(e) => setGeneratedNote(e.target.value)}
                                            />
                                        </div>
                                        <div className="p-6 border-t border-slate-100 bg-slate-50/50 flex justify-end gap-3">
                                            <Button variant="outline" onClick={() => setStep(2)} className="rounded-xl font-bold px-6">
                                                Edit Selections
                                            </Button>
                                            <Button onClick={() => { toast.success('Note finalized!'); navigate('/dashboard'); resetWizard(); }} className="bg-blue-600 hover:bg-blue-700 text-white rounded-xl shadow-lg shadow-blue-200 font-bold px-10 gap-2">
                                                <Send className="w-4 h-4" />
                                                Finalize Note
                                            </Button>
                                        </div>
                                    </Card>
                                </motion.div>
                            ) : null}
                        </AnimatePresence>
                    </div>
                </div>
            </PageTransition>
        </DashboardLayout>
    );
};

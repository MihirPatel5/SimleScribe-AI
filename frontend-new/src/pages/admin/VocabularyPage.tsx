import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { adminApi, type CustomVocabulary } from '@/lib/api/admin';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { PageTransition } from '@/components/shared/PageTransition';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
    Languages,
    Upload,
    Trash2,
    Loader2,
    ToggleLeft,
    ToggleRight,
    PlusCircle,
    Hash,
    Info
} from 'lucide-react';
import { toast } from 'react-toastify';
import { cn } from '@/lib/utils/cn';

export function VocabularyPage() {
    const queryClient = useQueryClient();
    const [selectedVocabId, setSelectedVocabId] = useState<number | null>(null);

    const { data: vocabularies, isLoading: isLoadingVocabs } = useQuery({
        queryKey: ['admin-vocabularies'],
        queryFn: () => adminApi.getVocabularies(),
    });

    const { data: selectedVocab, isLoading: isLoadingTerms } = useQuery({
        queryKey: ['admin-vocabulary', selectedVocabId],
        queryFn: () => adminApi.getVocabulary(selectedVocabId!),
        enabled: !!selectedVocabId,
    });

    const toggleActiveMutation = useMutation({
        mutationFn: (id: number) => adminApi.toggleVocabularyActive(id),
        onSuccess: () => {
            toast.success('Vocabulary status updated');
            queryClient.invalidateQueries({ queryKey: ['admin-vocabularies'] });
        },
    });

    const deleteTermMutation = useMutation({
        mutationFn: (id: number) => adminApi.deleteVocabularyTerm(id),
        onSuccess: () => {
            toast.success('Term removed');
            queryClient.invalidateQueries({ queryKey: ['admin-vocabulary', selectedVocabId] });
        },
    });

    const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>, vocabId: number) => {
        const file = e.target.files?.[0];
        if (!file) return;

        try {
            await adminApi.uploadVocabularyTerms(vocabId, file);
            toast.success('Terms uploaded successfully');
            queryClient.invalidateQueries({ queryKey: ['admin-vocabulary', vocabId] });
        } catch (err) {
            toast.error('Failed to upload terms');
        }
    };

    return (
        <DashboardLayout>
            <PageTransition>
                <div className="space-y-6 max-w-7xl mx-auto pb-20">
                    {/* Header */}
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                        <div>
                            <h1 className="text-3xl font-black text-slate-900 tracking-tight flex items-center gap-3">
                                <Languages className="w-8 h-8 text-indigo-600" />
                                Vocabulary Management
                            </h1>
                            <p className="text-slate-500 font-medium mt-1">Optimize Speech-to-Text with custom terminology</p>
                        </div>
                        <Button className="bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl shadow-lg shadow-indigo-200 font-bold px-6 gap-2">
                            <PlusCircle className="w-4 h-4" />
                            New Vocabulary
                        </Button>
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                        {/* Vocabularies List */}
                        <div className="lg:col-span-1 space-y-4">
                            <div className="flex items-center justify-between mb-2">
                                <h2 className="text-sm font-black text-slate-400 uppercase tracking-widest">Groups</h2>
                            </div>

                            {isLoadingVocabs ? (
                                <div className="flex items-center justify-center p-8">
                                    <Loader2 className="w-6 h-6 animate-spin text-indigo-600" />
                                </div>
                            ) : vocabularies?.data.map((vocab: CustomVocabulary) => (
                                <Card
                                    key={vocab.id}
                                    onClick={() => setSelectedVocabId(vocab.id)}
                                    className={cn(
                                        'p-4 cursor-pointer transition-all border-slate-200 hover:shadow-md',
                                        selectedVocabId === vocab.id ? 'border-indigo-600 ring-2 ring-indigo-50 bg-indigo-50/10' : 'bg-white'
                                    )}
                                >
                                    <div className="flex items-start justify-between">
                                        <div>
                                            <h3 className="font-bold text-slate-900">{vocab.name}</h3>
                                            <p className="text-xs text-slate-500 mt-1 line-clamp-1">{vocab.description}</p>
                                        </div>
                                        <Button
                                            variant="ghost"
                                            size="icon"
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                toggleActiveMutation.mutate(vocab.id);
                                            }}
                                            className={cn(
                                                'h-8 w-8 rounded-lg',
                                                vocab.is_active ? 'text-green-600 hover:bg-green-50' : 'text-slate-300 hover:bg-slate-50'
                                            )}
                                        >
                                            {vocab.is_active ? <ToggleRight className="w-5 h-5" /> : <ToggleLeft className="w-5 h-5" />}
                                        </Button>
                                    </div>
                                    <div className="mt-3 flex items-center gap-2">
                                        <Badge variant="secondary" className={cn('text-[10px] uppercase font-black', vocab.is_active ? 'bg-green-100 text-green-700' : 'bg-slate-100 text-slate-400')}>
                                            {vocab.status}
                                        </Badge>
                                    </div>
                                </Card>
                            ))}
                        </div>

                        {/* Vocabulary Terms */}
                        <div className="lg:col-span-2 space-y-4">
                            <div className="flex items-center justify-between mb-2">
                                <h2 className="text-sm font-black text-slate-400 uppercase tracking-widest">
                                    {selectedVocab ? `Terms in "${selectedVocab.data.name}"` : 'Select a group to manage terms'}
                                </h2>
                                {selectedVocab && (
                                    <div className="flex gap-2">
                                        <input
                                            type="file"
                                            id={`terms-upload-${selectedVocab.data.id}`}
                                            className="hidden"
                                            onChange={(e) => handleFileUpload(e, selectedVocab.data.id)}
                                        />
                                        <Button
                                            variant="outline"
                                            size="sm"
                                            asChild
                                            className="rounded-lg border-slate-200 font-bold gap-2 text-xs h-8"
                                        >
                                            <label htmlFor={`terms-upload-${selectedVocab.data.id}`} className="cursor-pointer">
                                                <Upload className="w-3.5 h-3.5" />
                                                Import Terms
                                            </label>
                                        </Button>
                                    </div>
                                )}
                            </div>

                            {!selectedVocabId ? (
                                <Card className="p-12 border-dashed border-slate-200 bg-slate-50 text-center">
                                    <Languages className="w-12 h-12 text-slate-200 mx-auto mb-4" />
                                    <p className="text-slate-500 font-medium italic">Select a vocabulary group from the left to manage its specific terms and terminology for the STT engine.</p>
                                </Card>
                            ) : isLoadingTerms ? (
                                <Card className="p-12 flex items-center justify-center border-slate-200 bg-white shadow-sm">
                                    <Loader2 className="w-8 h-8 animate-spin text-indigo-600" />
                                </Card>
                            ) : (
                                <Card className="border-slate-200 bg-white shadow-sm overflow-hidden">
                                    <div className="p-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                                        <div className="flex items-center gap-2">
                                            <Hash className="w-4 h-4 text-slate-400" />
                                            <span className="text-sm font-bold text-slate-700">{selectedVocab?.data.terms?.length || 0} Terms Found</span>
                                        </div>
                                        <div className="flex items-center gap-2">
                                            <PlusCircle className="w-4 h-4 text-indigo-600 cursor-pointer" />
                                        </div>
                                    </div>

                                    <div className="p-4 grid grid-cols-1 md:grid-cols-2 gap-2 max-h-[600px] overflow-y-auto">
                                        {selectedVocab?.data.terms?.map((item: any) => (
                                            <div key={item.id} className="flex items-center justify-between p-2 pl-3 bg-slate-50 hover:bg-slate-100 rounded-lg group transition-colors">
                                                <span className="text-sm font-medium text-slate-700">{item.term}</span>
                                                <Button
                                                    variant="ghost"
                                                    size="icon"
                                                    onClick={() => deleteTermMutation.mutate(item.id)}
                                                    className="h-7 w-7 rounded-md opacity-0 group-hover:opacity-100 text-slate-400 hover:text-red-500 hover:bg-red-50"
                                                >
                                                    <Trash2 className="w-3.5 h-3.5" />
                                                </Button>
                                            </div>
                                        ))}
                                        {(!selectedVocab?.data.terms || selectedVocab.data.terms.length === 0) && (
                                            <div className="col-span-2 py-12 text-center">
                                                <p className="text-slate-400 text-sm font-medium">No terms added to this group yet.</p>
                                            </div>
                                        )}
                                    </div>

                                    <div className="p-4 bg-amber-50 border-t border-amber-100 flex items-start gap-3">
                                        <Info className="w-4 h-4 text-amber-600 mt-0.5" />
                                        <p className="text-xs text-amber-700 leading-relaxed font-medium">
                                            Terms added here are used to fine-tune the Deepgram transcription engine. Ensure medical terms are spelled correctly for best results.
                                        </p>
                                    </div>
                                </Card>
                            )}
                        </div>
                    </div>
                </div>
            </PageTransition>
        </DashboardLayout>
    );
}

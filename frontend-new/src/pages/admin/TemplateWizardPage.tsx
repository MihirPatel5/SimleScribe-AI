import { useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { templatesApi, type NoteTemplate } from '@/lib/api/templates';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { PageTransition } from '@/components/shared/PageTransition';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
    Wand2,
    Plus,
    Save,
    Copy,
    Trash2,
    ChevronDown,
    FileCode,
    Loader2,
    Settings,
} from 'lucide-react';
import { toast } from 'react-toastify';
import { serializeSectionsToDSL } from '@/lib/utils/templateWizard';
import { Label } from '@/components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';

export function TemplateWizardPage() {
    const queryClient = useQueryClient();
    const [selectedTemplateId, setSelectedTemplateId] = useState<number | null>(null);
    const [sections, setSections] = useState<any[]>([]);

    // Queries
    const { data: templatesData } = useQuery({
        queryKey: ['admin-templates-list'],
        queryFn: () => templatesApi.getTemplates({ page_size: 100 }),
    });

    // Mutations
    const saveMutation = useMutation({
        mutationFn: ({ id, content }: { id: number; content: string }) =>
            templatesApi.updateTemplate(id, { template_content: content }),
        onSuccess: () => {
            toast.success('Template saved successfully');
            queryClient.invalidateQueries({ queryKey: ['admin-template-detail', selectedTemplateId] });
        },
        onError: () => {
            toast.error('Failed to save template');
        }
    });

    const dslGenerated = useMemo(() => serializeSectionsToDSL(sections), [sections]);

    const handleAddSection = () => {
        const newSection = {
            id: `section-${sections.length + 1}`,
            title: 'NEW SECTION',
            content: '',
            mandatory: false,
            blocks: []
        };
        setSections([...sections, newSection]);
    };

    const handleUpdateSection = (index: number, updates: any) => {
        const newSections = [...sections];
        newSections[index] = { ...newSections[index], ...updates };
        setSections(newSections);
    };

    const handleDeleteSection = (index: number) => {
        if (window.confirm('Are you sure you want to delete this section?')) {
            setSections(sections.filter((_, i) => i !== index));
        }
    };

    const handleAddBlock = (sectionIndex: number, type: 'selectOne' | 'selectMultiple' | 'option') => {
        const newSections = [...sections];
        const newBlock = type === 'option'
            ? { type: 'option', keyword: 'New Option', body: '- Content here' }
            : { type, label: 'Select an option', options: [{ keyword: 'Option 1', body: '- Content 1' }] };

        newSections[sectionIndex].blocks.push(newBlock);
        setSections(newSections);
    };

    const handleSave = () => {
        if (!selectedTemplateId) {
            toast.error('Please select a template first');
            return;
        }
        saveMutation.mutate({ id: selectedTemplateId, content: dslGenerated });
    };

    const copyToClipboard = () => {
        navigator.clipboard.writeText(dslGenerated);
        toast.info('DSL copied to clipboard');
    };

    return (
        <DashboardLayout>
            <PageTransition>
                <div className="space-y-6 max-w-7xl mx-auto">
                    {/* Header */}
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                        <div>
                            <h1 className="text-3xl font-black text-slate-900 tracking-tight flex items-center gap-3">
                                <Wand2 className="w-8 h-8 text-teal-500" />
                                Template Wizard
                            </h1>
                            <p className="text-slate-500 font-medium mt-1">Visually build and edit clinical templates</p>
                        </div>
                        <div className="flex items-center gap-3">
                            <SelectTemplate
                                templates={templatesData?.data.results || []}
                                onSelect={(id) => setSelectedTemplateId(id)}
                                selectedId={selectedTemplateId}
                            />
                            <Button
                                onClick={handleSave}
                                disabled={!selectedTemplateId || saveMutation.isPending}
                                className="bg-teal-600 hover:bg-teal-700 text-white rounded-xl shadow-lg shadow-teal-200 font-bold px-6 gap-2"
                            >
                                {saveMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                                Save Template
                            </Button>
                        </div>
                    </div>

                    {!selectedTemplateId ? (
                        <Card className="p-12 text-center border-dashed border-2 border-slate-200 bg-slate-50/50">
                            <Wand2 className="w-16 h-16 text-slate-200 mx-auto mb-4" />
                            <h2 className="text-xl font-bold text-slate-400">Select a template to start building</h2>
                            <p className="text-slate-400 mt-2">Choose an existing template from the dropdown above to edit its structure.</p>
                        </Card>
                    ) : (
                        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                            {/* Editor Area */}
                            <div className="lg:col-span-12">
                                <Tabs defaultValue="builder" className="w-full">
                                    <div className="flex items-center justify-between mb-4">
                                        <TabsList className="bg-slate-100 p-1 rounded-xl">
                                            <TabsTrigger value="builder" className="rounded-lg px-6 font-bold">Visual Builder</TabsTrigger>
                                            <TabsTrigger value="dsl" className="rounded-lg px-6 font-bold">Generated DSL</TabsTrigger>
                                        </TabsList>

                                        <div className="flex items-center gap-2">
                                            <Button variant="outline" size="sm" onClick={handleAddSection} className="rounded-xl font-bold gap-2">
                                                <Plus className="w-4 h-4" />
                                                Add Section
                                            </Button>
                                        </div>
                                    </div>

                                    <TabsContent value="builder" className="space-y-4">
                                        {sections.length === 0 ? (
                                            <Card className="p-8 text-center border-slate-100 transition-all hover:border-slate-200">
                                                <p className="text-slate-400 font-medium">No sections added yet. Click "Add Section" to begin.</p>
                                            </Card>
                                        ) : (
                                            sections.map((section, sIndex) => (
                                                <Card key={sIndex} className="border-slate-200 overflow-hidden shadow-sm group">
                                                    <div className="bg-slate-50 px-6 py-4 border-b border-slate-200 flex items-center justify-between">
                                                        <div className="flex items-center gap-4 flex-1">
                                                            <div className="bg-white p-2 rounded-lg border border-slate-200">
                                                                <Settings className="w-4 h-4 text-slate-400" />
                                                            </div>
                                                            <Input
                                                                value={section.title}
                                                                onChange={(e) => handleUpdateSection(sIndex, { title: e.target.value.toUpperCase() })}
                                                                className="max-w-xs font-black tracking-tight border-transparent hover:border-slate-200 focus:border-blue-500 bg-transparent"
                                                            />
                                                        </div>
                                                        <div className="flex items-center gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                                                            <Button variant="ghost" size="icon" onClick={() => handleDeleteSection(sIndex)} className="text-slate-400 hover:text-red-500 rounded-lg">
                                                                <Trash2 className="w-4 h-4" />
                                                            </Button>
                                                        </div>
                                                    </div>
                                                    <div className="p-6 space-y-4">
                                                        {/* Section Content */}
                                                        <div className="space-y-2">
                                                            <Label className="text-xs font-bold text-slate-400 uppercase tracking-widest">Section Baseline Content</Label>
                                                            <Input
                                                                placeholder="- Baseline note content..."
                                                                value={section.content}
                                                                onChange={(e) => handleUpdateSection(sIndex, { content: e.target.value })}
                                                                className="rounded-xl border-slate-100"
                                                            />
                                                        </div>

                                                        {/* Blocks */}
                                                        <div className="space-y-3">
                                                            {section.blocks.map((block: any, bIndex: number) => (
                                                                <div key={bIndex} className="p-4 bg-slate-50/50 border border-slate-100 rounded-2xl relative group/block">
                                                                    <div className="flex items-center justify-between mb-3">
                                                                        <Badge className="bg-white text-slate-600 border-slate-200 px-2 py-0.5 rounded-md text-[10px] font-black uppercase tracking-widest">
                                                                            {block.type}
                                                                        </Badge>
                                                                        <Button
                                                                            variant="ghost"
                                                                            size="icon"
                                                                            onClick={() => {
                                                                                const newBlocks = [...section.blocks];
                                                                                newBlocks.splice(bIndex, 1);
                                                                                handleUpdateSection(sIndex, { blocks: newBlocks });
                                                                            }}
                                                                            className="h-6 w-6 text-slate-300 hover:text-red-500 rounded-md"
                                                                        >
                                                                            <Trash2 className="w-3 h-3" />
                                                                        </Button>
                                                                    </div>

                                                                    {block.type === 'option' ? (
                                                                        <div className="grid grid-cols-2 gap-3">
                                                                            <Input placeholder="Keyword" value={block.keyword} className="rounded-lg h-9" />
                                                                            <Input placeholder="Body" value={block.body} className="rounded-lg h-9" />
                                                                        </div>
                                                                    ) : (
                                                                        <div className="space-y-3">
                                                                            <Input placeholder="Label" value={block.label} className="rounded-lg h-9 font-bold" />
                                                                            <div className="space-y-2 pl-4 border-l-2 border-slate-100">
                                                                                {block.options.map((opt: any, oIndex: number) => (
                                                                                    <div key={oIndex} className="flex gap-2">
                                                                                        <Input placeholder="Keyword" value={opt.keyword} className="rounded-lg h-8 text-xs" />
                                                                                        <Input placeholder="Body" value={opt.body} className="rounded-lg h-8 text-xs" />
                                                                                    </div>
                                                                                ))}
                                                                            </div>
                                                                        </div>
                                                                    )}
                                                                </div>
                                                            ))}
                                                        </div>

                                                        <div className="flex items-center gap-2 pt-2">
                                                            <Button variant="ghost" size="sm" onClick={() => handleAddBlock(sIndex, 'option')} className="text-[10px] font-black uppercase text-slate-400 hover:text-blue-600 rounded-lg h-7 px-3">
                                                                + Add Option
                                                            </Button>
                                                            <Button variant="ghost" size="sm" onClick={() => handleAddBlock(sIndex, 'selectOne')} className="text-[10px] font-black uppercase text-slate-400 hover:text-blue-600 rounded-lg h-7 px-3">
                                                                + Add Select One
                                                            </Button>
                                                            <Button variant="ghost" size="sm" onClick={() => handleAddBlock(sIndex, 'selectMultiple')} className="text-[10px] font-black uppercase text-slate-400 hover:text-blue-600 rounded-lg h-7 px-3">
                                                                + Add Select Multi
                                                            </Button>
                                                        </div>
                                                    </div>
                                                </Card>
                                            ))
                                        )}
                                    </TabsContent>

                                    <TabsContent value="dsl">
                                        <Card className="p-0 border-slate-200 overflow-hidden shadow-sm">
                                            <div className="bg-slate-900 px-6 py-3 flex items-center justify-between">
                                                <div className="flex items-center gap-2">
                                                    <FileCode className="w-4 h-4 text-emerald-400" />
                                                    <span className="text-xs font-bold text-slate-300 uppercase tracking-widest">DSL Source</span>
                                                </div>
                                                <Button variant="ghost" size="sm" onClick={copyToClipboard} className="text-slate-400 hover:text-white hover:bg-white/10 h-8 rounded-lg">
                                                    <Copy className="w-3.5 h-3.5 mr-2" />
                                                    JSON Copy
                                                </Button>
                                            </div>
                                            <textarea
                                                readOnly
                                                value={dslGenerated}
                                                className="w-full h-[600px] bg-slate-950 text-emerald-400/90 font-mono text-sm p-6 resize-none focus:outline-none"
                                            />
                                        </Card>
                                    </TabsContent>
                                </Tabs>
                            </div>
                        </div>
                    )}
                </div>
            </PageTransition>
        </DashboardLayout>
    );
}

function SelectTemplate({ templates, onSelect, selectedId }: { templates: NoteTemplate[], onSelect: (id: number) => void, selectedId: number | null }) {
    return (
        <div className="relative min-w-[300px]">
            <select
                className="w-full appearance-none bg-white border border-slate-200 rounded-xl px-4 py-2.5 font-bold text-slate-700 focus:outline-none focus:ring-2 focus:ring-teal-500/20 pr-10 shadow-sm"
                value={selectedId || ''}
                onChange={(e) => onSelect(Number(e.target.value))}
            >
                <option value="" disabled>Select a template...</option>
                {templates.map(t => (
                    <option key={t.id} value={t.id}>{t.template_name}</option>
                ))}
            </select>
            <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
        </div>
    );
}

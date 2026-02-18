import React, { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { templatesApi } from '@/lib/api/templates';
import type { TemplateCreatePayload, TemplateValidationError } from '@/lib/api/templates';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { PageTransition } from '@/components/shared/PageTransition';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import Editor from '@monaco-editor/react';
import {
    ArrowLeft,
    Save,
    Loader2,
    CheckCircle2,
    AlertCircle,
    FileText,
} from 'lucide-react';

import { toast } from 'react-toastify';
import { cn } from '@/lib/utils';
import { PlaceholderHelper } from '@/components/templates/PlaceholderHelper';

const TEMPLATE_CATEGORIES = [
    'Mandatory Clinical Notes',
    'Diagnostic Services',
    'Preventive, Prophylactic...',
    'Periodontics',
    'Oral Surgery',
    'Endodontics',
    'Restorative Services',
    'Prosthodontics',
    'Dentures & Maxillofacial',
    'Orthodontics',
    'Miscellaneous Services',
];

const TEMPLATE_SCOPES = [
    { value: 'WORKPLACE', label: 'Workplace' },
    { value: 'TENANT', label: 'Tenant' },
    { value: 'USER', label: 'User' },
    { value: 'GLOBAL', label: 'Global (Admin Only)' },
];

export const TemplateEditorPage: React.FC = () => {
    const navigate = useNavigate();
    const { id } = useParams<{ id: string }>();
    const queryClient = useQueryClient();
    const isEditMode = Boolean(id);

    const [templateName, setTemplateName] = useState('');
    const [templateContent, setTemplateContent] = useState('');
    const [category, setCategory] = useState(TEMPLATE_CATEGORIES[0]);
    const [scope, setScope] = useState<'GLOBAL' | 'TENANT' | 'WORKPLACE' | 'USER'>('WORKPLACE');
    const [onScreenPrompt, setOnScreenPrompt] = useState('');
    const [validationErrors, setValidationErrors] = useState<TemplateValidationError[]>([]);
    const [isValidating, setIsValidating] = useState(false);
    const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);

    // Fetch template if editing
    const { data: templateData, isLoading: isLoadingTemplate } = useQuery({
        queryKey: ['template', id],
        queryFn: () => templatesApi.getTemplate(Number(id)),
        enabled: isEditMode,
    });

    // Load template data when fetched
    useEffect(() => {
        if (templateData?.data) {
            setTemplateName(templateData.data.template_name);
            setTemplateContent(templateData.data.template_content);
            setCategory(templateData.data.Template_Category);
            setScope(templateData.data.scope);
            setOnScreenPrompt(templateData.data.on_screen_prompt || '');
        }
    }, [templateData]);

    // Validation with debounce
    useEffect(() => {
        if (!templateContent) {
            setValidationErrors([]);
            return;
        }

        const timer = setTimeout(async () => {
            setIsValidating(true);
            try {
                const response = await templatesApi.validateTemplate(templateContent);
                setValidationErrors(response.data.errors);
            } catch (error) {
                console.error('Validation error:', error);
            } finally {
                setIsValidating(false);
            }
        }, 500);

        return () => clearTimeout(timer);
    }, [templateContent]);

    // Track unsaved changes
    useEffect(() => {
        if (templateData?.data) {
            const hasChanges =
                templateName !== templateData.data.template_name ||
                templateContent !== templateData.data.template_content ||
                category !== templateData.data.Template_Category ||
                scope !== templateData.data.scope ||
                onScreenPrompt !== (templateData.data.on_screen_prompt || '');
            setHasUnsavedChanges(hasChanges);
        } else if (templateName || templateContent) {
            setHasUnsavedChanges(true);
        }
    }, [templateName, templateContent, category, scope, onScreenPrompt, templateData]);

    // Save mutation
    const saveMutation = useMutation({
        mutationFn: (data: TemplateCreatePayload) => {
            if (isEditMode && id) {
                return templatesApi.updateTemplate(Number(id), data);
            }
            return templatesApi.createTemplate(data);
        },
        onSuccess: () => {
            toast.success(isEditMode ? 'Template updated successfully' : 'Template created successfully');
            setHasUnsavedChanges(false);
            queryClient.invalidateQueries({ queryKey: ['templates'] });
            navigate('/dashboard/templates');
        },
        onError: () => {
            toast.error('Failed to save template');
        },
    });

    const handleSave = () => {
        if (!templateName.trim()) {
            toast.error('Please enter a template name');
            return;
        }
        if (!templateContent.trim()) {
            toast.error('Please enter template content');
            return;
        }
        if (validationErrors.length > 0) {
            toast.error('Please fix validation errors before saving');
            return;
        }

        saveMutation.mutate({
            template_name: templateName,
            template_content: templateContent,
            Template_Category: category,
            scope,
            on_screen_prompt: onScreenPrompt,
        });
    };

    const handleBack = () => {
        if (hasUnsavedChanges) {
            if (window.confirm('You have unsaved changes. Are you sure you want to leave?')) {
                navigate('/dashboard/templates');
            }
        } else {
            navigate('/dashboard/templates');
        }
    };

    if (isLoadingTemplate) {
        return (
            <DashboardLayout>
                <div className="flex items-center justify-center min-h-[calc(100vh-12rem)]">
                    <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
                </div>
            </DashboardLayout>
        );
    }

    return (
        <DashboardLayout>
            <PageTransition>
                <div className="min-h-[calc(100vh-12rem)] pb-20">
                    {/* Header */}
                    <div className="flex items-center justify-between mb-10">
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
                                    <FileText className="w-8 h-8 text-blue-600" />
                                    {isEditMode ? 'Edit Template' : 'Create Template'}
                                </h1>
                                <p className="text-slate-500 font-medium mt-1">
                                    {isEditMode ? 'Modify existing template' : 'Build a new clinical note template'}
                                </p>
                            </div>
                        </div>
                        <div className="flex items-center gap-3">
                            {hasUnsavedChanges && (
                                <Badge variant="secondary" className="bg-amber-100 text-amber-700 border-amber-200">
                                    Unsaved Changes
                                </Badge>
                            )}
                            <Button
                                onClick={handleSave}
                                disabled={saveMutation.isPending || validationErrors.length > 0}
                                className="bg-blue-600 hover:bg-blue-700 text-white rounded-xl shadow-lg shadow-blue-200 font-bold px-8 gap-2"
                            >
                                {saveMutation.isPending ? (
                                    <>
                                        <Loader2 className="w-4 h-4 animate-spin" />
                                        Saving...
                                    </>
                                ) : (
                                    <>
                                        <Save className="w-4 h-4" />
                                        Save Template
                                    </>
                                )}
                            </Button>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                        {/* Left Column - Metadata */}
                        <div className="lg:col-span-1 space-y-6">
                            <Card className="p-6 border-slate-200 bg-white">
                                <h3 className="text-sm font-bold text-slate-900 uppercase tracking-widest mb-4">
                                    Template Details
                                </h3>
                                <div className="space-y-4">
                                    <div>
                                        <label className="text-xs font-bold text-slate-600 uppercase tracking-wider mb-2 block">
                                            Template Name *
                                        </label>
                                        <Input
                                            value={templateName}
                                            onChange={(e) => setTemplateName(e.target.value)}
                                            placeholder="e.g., Composite Filling"
                                            className="rounded-xl border-slate-200"
                                        />
                                    </div>

                                    <div>
                                        <label className="text-xs font-bold text-slate-600 uppercase tracking-wider mb-2 block">
                                            Category *
                                        </label>
                                        <select
                                            value={category}
                                            onChange={(e) => setCategory(e.target.value)}
                                            className="w-full px-3 py-2 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                                        >
                                            {TEMPLATE_CATEGORIES.map((cat) => (
                                                <option key={cat} value={cat}>
                                                    {cat}
                                                </option>
                                            ))}
                                        </select>
                                    </div>

                                    <div>
                                        <label className="text-xs font-bold text-slate-600 uppercase tracking-wider mb-2 block">
                                            Scope *
                                        </label>
                                        <select
                                            value={scope}
                                            onChange={(e) => setScope(e.target.value as any)}
                                            className="w-full px-3 py-2 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                                        >
                                            {TEMPLATE_SCOPES.map((s) => (
                                                <option key={s.value} value={s.value}>
                                                    {s.label}
                                                </option>
                                            ))}
                                        </select>
                                    </div>

                                    <div>
                                        <label className="text-xs font-bold text-slate-600 uppercase tracking-wider mb-2 block">
                                            On-Screen Prompt
                                        </label>
                                        <textarea
                                            value={onScreenPrompt}
                                            onChange={(e) => setOnScreenPrompt(e.target.value)}
                                            placeholder="Optional prompt to display when template is selected..."
                                            rows={3}
                                            className="w-full px-3 py-2 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none"
                                        />
                                    </div>
                                </div>
                            </Card>

                            {/* Validation Panel */}
                            <Card className={cn(
                                "p-6 border-2 transition-colors",
                                validationErrors.length > 0 ? "border-red-200 bg-red-50" : "border-green-200 bg-green-50"
                            )}>
                                <div className="flex items-center gap-2 mb-4">
                                    {isValidating ? (
                                        <Loader2 className="w-5 h-5 animate-spin text-blue-600" />
                                    ) : validationErrors.length > 0 ? (
                                        <AlertCircle className="w-5 h-5 text-red-600" />
                                    ) : (
                                        <CheckCircle2 className="w-5 h-5 text-green-600" />
                                    )}
                                    <h3 className={cn(
                                        "text-sm font-bold uppercase tracking-widest",
                                        validationErrors.length > 0 ? "text-red-900" : "text-green-900"
                                    )}>
                                        {isValidating ? 'Validating...' : validationErrors.length > 0 ? 'Validation Errors' : 'Valid Template'}
                                    </h3>
                                </div>

                                {validationErrors.length > 0 ? (
                                    <div className="space-y-2 max-h-[400px] overflow-y-auto">
                                        {validationErrors.map((error, idx) => (
                                            <div key={idx} className="p-3 bg-white rounded-lg border border-red-200">
                                                <div className="flex items-start gap-2">
                                                    <Badge variant="secondary" className="bg-red-100 text-red-700 border-none text-xs">
                                                        Line {error.line_number}
                                                    </Badge>
                                                    <p className="text-sm text-red-800 flex-1">{error.error_message}</p>
                                                </div>
                                                {error.line_content && (
                                                    <code className="block mt-2 text-xs bg-red-100 p-2 rounded text-red-900 font-mono">
                                                        {error.line_content}
                                                    </code>
                                                )}
                                            </div>
                                        ))}
                                    </div>
                                ) : (
                                    <p className="text-sm text-green-700">
                                        Template syntax is valid and ready to save.
                                    </p>
                                )}
                            </Card>
                        </div>

                        {/* Right Column - Editor */}
                        <div className="lg:col-span-2">
                            <Card className="p-0 border-slate-200 overflow-hidden bg-white">
                                <div className="p-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                                    <h3 className="text-sm font-bold text-slate-900 uppercase tracking-widest">
                                        Template Content
                                    </h3>
                                    <Badge variant="secondary" className="bg-blue-100 text-blue-700 border-none text-xs">
                                        DSL Syntax
                                    </Badge>
                                </div>
                                <div className="h-[600px]">
                                    <Editor
                                        height="100%"
                                        defaultLanguage="plaintext"
                                        value={templateContent}
                                        onChange={(value) => setTemplateContent(value || '')}
                                        theme="vs-light"
                                        options={{
                                            minimap: { enabled: false },
                                            fontSize: 14,
                                            lineNumbers: 'on',
                                            scrollBeyondLastLine: false,
                                            wordWrap: 'on',
                                            automaticLayout: true,
                                        }}
                                    />
                                </div>
                            </Card>

                            {/* Placeholder Helper */}
                            <PlaceholderHelper onInsert={(code) => {
                                setTemplateContent(prev => prev + '\n' + code);
                            }} />
                        </div>
                    </div>
                </div>
            </PageTransition>
        </DashboardLayout>
    );
};

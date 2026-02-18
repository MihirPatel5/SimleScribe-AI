import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { templatesApi } from '@/lib/api/templates';
import type { NoteTemplate } from '@/lib/api/templates';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { PageTransition } from '@/components/shared/PageTransition';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import {
    Plus,
    Search,
    Edit,
    Copy,
    Trash2,
    FileText,
    Loader2,
    AlertCircle,
    GripVertical,
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { toast } from 'react-toastify';
import { cn } from '@/lib/utils';
import {
    DndContext,
    closestCenter,
    KeyboardSensor,
    PointerSensor,
    useSensor,
    useSensors,
    type DragEndEvent,
} from '@dnd-kit/core';
import {
    arrayMove,
    SortableContext,
    sortableKeyboardCoordinates,
    useSortable,
    verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';

interface SortableTemplateCardProps {
    template: NoteTemplate;
    onEdit: () => void;
    onDuplicate: () => void;
    onDelete: () => void;
    isDuplicating: boolean;
    isDeleting: boolean;
}

const SortableTemplateCard: React.FC<SortableTemplateCardProps> = ({
    template,
    onEdit,
    onDuplicate,
    onDelete,
    isDuplicating,
    isDeleting,
}) => {
    const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
        id: template.id,
    });

    const style = {
        transform: CSS.Transform.toString(transform),
        transition,
        opacity: isDragging ? 0.5 : 1,
    };

    return (
        <div ref={setNodeRef} style={style}>
            <Card className="p-6 border-slate-200 hover:border-blue-300 transition-all group">
                <div className="flex items-start justify-between gap-4">
                    <div className="flex items-start gap-3 flex-1">
                        <div
                            {...attributes}
                            {...listeners}
                            className="cursor-grab active:cursor-grabbing mt-1"
                        >
                            <GripVertical className="w-5 h-5 text-slate-400 hover:text-slate-600" />
                        </div>
                        <div className="flex-1">
                            <div className="flex items-center gap-3 mb-2">
                                <h3 className="text-lg font-bold text-slate-900">{template.template_name}</h3>
                                <Badge
                                    variant="secondary"
                                    className={cn(
                                        'text-xs',
                                        template.scope === 'GLOBAL'
                                            ? 'bg-purple-100 text-purple-700 border-purple-200'
                                            : template.scope === 'WORKPLACE'
                                                ? 'bg-blue-100 text-blue-700 border-blue-200'
                                                : 'bg-slate-100 text-slate-700 border-slate-200'
                                    )}
                                >
                                    {template.scope}
                                </Badge>
                            </div>
                            <p className="text-sm text-slate-600 mb-3">{template.Template_Category}</p>
                            {template.on_screen_prompt && (
                                <p className="text-sm text-slate-500 italic line-clamp-2">
                                    {template.on_screen_prompt}
                                </p>
                            )}
                        </div>
                    </div>
                    <div className="flex gap-2">
                        <Button
                            variant="ghost"
                            size="icon"
                            onClick={onEdit}
                            className="hover:bg-blue-50 hover:text-blue-600 rounded-xl"
                        >
                            <Edit className="w-4 h-4" />
                        </Button>
                        <Button
                            variant="ghost"
                            size="icon"
                            onClick={onDuplicate}
                            disabled={isDuplicating}
                            className="hover:bg-green-50 hover:text-green-600 rounded-xl"
                        >
                            <Copy className="w-4 h-4" />
                        </Button>
                        <Button
                            variant="ghost"
                            size="icon"
                            onClick={onDelete}
                            disabled={isDeleting}
                            className="hover:bg-red-50 hover:text-red-600 rounded-xl"
                        >
                            <Trash2 className="w-4 h-4" />
                        </Button>
                    </div>
                </div>
            </Card>
        </div>
    );
};

export const TemplatesPage: React.FC = () => {
    const navigate = useNavigate();
    const queryClient = useQueryClient();
    const [searchQuery, setSearchQuery] = useState('');
    const [selectedCategory, setSelectedCategory] = useState<string>('all');
    const [page, setPage] = useState(1);
    const [localTemplates, setLocalTemplates] = useState<NoteTemplate[]>([]);

    const { data, isLoading, error } = useQuery({
        queryKey: ['templates', page, searchQuery],
        queryFn: () => templatesApi.getTemplates({ page, page_size: 20, search: searchQuery }),
    });

    // Update local templates when data changes
    React.useEffect(() => {
        if (data?.data.results) {
            setLocalTemplates(data.data.results);
        }
    }, [data]);

    const deleteMutation = useMutation({
        mutationFn: (id: number) => templatesApi.deleteTemplate(id),
        onSuccess: () => {
            toast.success('Template deleted successfully');
            queryClient.invalidateQueries({ queryKey: ['templates'] });
        },
        onError: () => {
            toast.error('Failed to delete template');
        },
    });

    const duplicateMutation = useMutation({
        mutationFn: (id: number) => templatesApi.duplicateTemplate(id),
        onSuccess: (response) => {
            toast.success('Template duplicated successfully');
            queryClient.invalidateQueries({ queryKey: ['templates'] });
            navigate(`/dashboard/templates/${response.data.id}/edit`);
        },
        onError: () => {
            toast.error('Failed to duplicate template');
        },
    });

    const handleDelete = (template: NoteTemplate) => {
        if (window.confirm(`Are you sure you want to delete "${template.template_name}"?`)) {
            deleteMutation.mutate(template.id);
        }
    };

    const handleDuplicate = (template: NoteTemplate) => {
        duplicateMutation.mutate(template.id);
    };

    const filteredTemplates = React.useMemo(() => {
        if (!localTemplates) return [];
        if (selectedCategory === 'all') return localTemplates;
        return localTemplates.filter((t) => t.Template_Category === selectedCategory);
    }, [localTemplates, selectedCategory]);

    const categories = React.useMemo(() => {
        if (!data?.data.results) return [];
        const cats = new Set(data.data.results.map((t) => t.Template_Category));
        return Array.from(cats).sort();
    }, [data]);

    const sensors = useSensors(
        useSensor(PointerSensor),
        useSensor(KeyboardSensor, {
            coordinateGetter: sortableKeyboardCoordinates,
        })
    );

    const handleDragEnd = (event: DragEndEvent) => {
        const { active, over } = event;

        if (over && active.id !== over.id) {
            setLocalTemplates((items) => {
                const oldIndex = items.findIndex((item) => item.id === active.id);
                const newIndex = items.findIndex((item) => item.id === over.id);
                return arrayMove(items, oldIndex, newIndex);
            });
            toast.info('Template order updated (local only)');
        }
    };

    return (
        <DashboardLayout>
            <PageTransition>
                <div className="min-h-[calc(100vh-12rem)] pb-20">
                    {/* Header */}
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between mb-10 gap-6">
                        <div>
                            <h1 className="text-3xl font-black text-slate-900 tracking-tight flex items-center gap-3">
                                <FileText className="w-8 h-8 text-blue-600" />
                                Template Management
                            </h1>
                            <p className="text-slate-500 font-medium mt-2">
                                Create, edit, and manage clinical note templates
                            </p>
                        </div>
                        <Button
                            onClick={() => navigate('/dashboard/templates/new')}
                            className="bg-blue-600 hover:bg-blue-700 text-white rounded-xl shadow-lg shadow-blue-200 font-bold px-8 gap-2"
                        >
                            <Plus className="w-4 h-4" />
                            Create Template
                        </Button>
                    </div>

                    {/* Filters */}
                    <Card className="p-6 mb-8 border-slate-200 bg-white">
                        <div className="flex flex-col lg:flex-row gap-4">
                            <div className="flex-1 relative">
                                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                                <Input
                                    placeholder="Search templates..."
                                    value={searchQuery}
                                    onChange={(e) => setSearchQuery(e.target.value)}
                                    className="pl-10 rounded-xl border-slate-200"
                                />
                            </div>
                            <div className="flex gap-2 flex-wrap">
                                <Button
                                    variant={selectedCategory === 'all' ? 'default' : 'outline'}
                                    onClick={() => setSelectedCategory('all')}
                                    className="rounded-xl"
                                >
                                    All
                                </Button>
                                {categories.map((cat) => (
                                    <Button
                                        key={cat}
                                        variant={selectedCategory === cat ? 'default' : 'outline'}
                                        onClick={() => setSelectedCategory(cat)}
                                        className="rounded-xl"
                                    >
                                        {cat}
                                    </Button>
                                ))}
                            </div>
                        </div>
                    </Card>

                    {/* Templates List */}
                    {isLoading ? (
                        <div className="flex items-center justify-center py-20">
                            <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
                        </div>
                    ) : error ? (
                        <Card className="p-12 text-center border-red-200 bg-red-50">
                            <AlertCircle className="w-12 h-12 text-red-500 mx-auto mb-4" />
                            <h3 className="text-lg font-bold text-red-900 mb-2">Failed to load templates</h3>
                            <p className="text-red-700">Please try again later</p>
                        </Card>
                    ) : filteredTemplates.length === 0 ? (
                        <Card className="p-12 text-center border-slate-200 bg-slate-50">
                            <FileText className="w-12 h-12 text-slate-400 mx-auto mb-4" />
                            <h3 className="text-lg font-bold text-slate-900 mb-2">No templates found</h3>
                            <p className="text-slate-600 mb-6">
                                {searchQuery
                                    ? 'Try a different search term'
                                    : 'Create your first template to get started'}
                            </p>
                            {!searchQuery && (
                                <Button
                                    onClick={() => navigate('/dashboard/templates/new')}
                                    className="bg-blue-600 hover:bg-blue-700 text-white rounded-xl"
                                >
                                    <Plus className="w-4 h-4 mr-2" />
                                    Create Template
                                </Button>
                            )}
                        </Card>
                    ) : (
                        <DndContext
                            sensors={sensors}
                            collisionDetection={closestCenter}
                            onDragEnd={handleDragEnd}
                        >
                            <SortableContext
                                items={filteredTemplates.map((t) => t.id)}
                                strategy={verticalListSortingStrategy}
                            >
                                <div className="grid grid-cols-1 gap-4">
                                    <AnimatePresence mode="popLayout">
                                        {filteredTemplates.map((template) => (
                                            <motion.div
                                                key={template.id}
                                                initial={{ opacity: 0, y: 20 }}
                                                animate={{ opacity: 1, y: 0 }}
                                                exit={{ opacity: 0, y: -20 }}
                                                layout
                                            >
                                                <SortableTemplateCard
                                                    template={template}
                                                    onEdit={() => navigate(`/dashboard/templates/${template.id}/edit`)}
                                                    onDuplicate={() => handleDuplicate(template)}
                                                    onDelete={() => handleDelete(template)}
                                                    isDuplicating={duplicateMutation.isPending}
                                                    isDeleting={deleteMutation.isPending}
                                                />
                                            </motion.div>
                                        ))}
                                    </AnimatePresence>
                                </div>
                            </SortableContext>
                        </DndContext>
                    )}

                    {/* Pagination */}
                    {data?.data && data.data.count > 20 && (
                        <div className="flex items-center justify-center gap-4 mt-8">
                            <Button
                                variant="outline"
                                onClick={() => setPage((p) => Math.max(1, p - 1))}
                                disabled={!data.data.previous}
                                className="rounded-xl"
                            >
                                Previous
                            </Button>
                            <span className="text-sm text-slate-600">
                                Page {page} of {Math.ceil(data.data.count / 20)}
                            </span>
                            <Button
                                variant="outline"
                                onClick={() => setPage((p) => p + 1)}
                                disabled={!data.data.next}
                                className="rounded-xl"
                            >
                                Next
                            </Button>
                        </div>
                    )}
                </div>
            </PageTransition>
        </DashboardLayout>
    );
};

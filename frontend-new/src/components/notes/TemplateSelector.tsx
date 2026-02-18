import React, { useState, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { NoteTemplate } from '@/lib/api/notes';
import { notesApi } from '@/lib/api/notes';
import { Input } from '@/components/ui/input';
import { Card } from '@/components/ui/card';
import { Search, ChevronRight, Hash, FolderOpen } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Skeleton } from '@/components/ui/skeleton';
import { motion, AnimatePresence } from 'framer-motion';

interface TemplateSelectorProps {
    onSelect: (template: NoteTemplate) => void;
}

export const TemplateSelector: React.FC<TemplateSelectorProps> = ({ onSelect }) => {
    const [search, setSearch] = useState('');
    const [activeCategory, setActiveCategory] = useState<string | null>(null);

    const { data: groupedResponse, isLoading } = useQuery({
        queryKey: ['grouped-templates'],
        queryFn: () => notesApi.getGroupedTemplates(),
    });

    const groupedTemplates = groupedResponse?.data;

    const filtered = useMemo(() => {
        if (!groupedTemplates) return [];
        if (!search && !activeCategory) return groupedTemplates;

        let result = [...groupedTemplates];

        if (activeCategory) {
            result = result.filter(g => g.category === activeCategory);
        }

        if (search) {
            const lowerSearch = search.toLowerCase();
            result = result.map(g => ({
                ...g,
                templates: g.templates.filter(t =>
                    t.Template_Name.toLowerCase().includes(lowerSearch) ||
                    t.Template_Content.toLowerCase().includes(lowerSearch)
                )
            })).filter(g => g.templates.length > 0);
        }

        return result;
    }, [groupedTemplates, search, activeCategory]);

    if (isLoading) {
        return (
            <div className="space-y-6">
                <Skeleton className="h-12 w-full" />
                <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
                    <Skeleton className="h-[400px]" />
                    <div className="md:col-span-3 space-y-4">
                        {[1, 2, 3].map(i => <Skeleton key={i} className="h-32 w-full" />)}
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div className="space-y-8 max-w-7xl mx-auto">
            <div className="relative group">
                <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400 group-focus-within:text-blue-500 transition-colors" />
                <Input
                    placeholder="Search clinical templates, procedures, or keywords..."
                    className="pl-12 h-14 bg-white border-slate-200 shadow-sm transition-all focus:ring-4 focus:ring-blue-50/50 rounded-2xl text-lg"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-8 items-start">
                {/* Categories Sidebar */}
                <Card className="p-4 border-slate-200/60 bg-white/50 backdrop-blur-sm sticky top-8 rounded-2xl shadow-none">
                    <h3 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-4 px-2 flex items-center gap-2">
                        <FolderOpen className="w-3 h-3" />
                        Specialties
                    </h3>
                    <div className="space-y-1">
                        <button
                            onClick={() => setActiveCategory(null)}
                            className={cn(
                                "w-full text-left px-3 py-2.5 rounded-xl text-sm font-bold transition-all",
                                !activeCategory
                                    ? "bg-blue-600 text-white shadow-lg shadow-blue-100"
                                    : "text-slate-600 hover:bg-slate-100/80"
                            )}
                        >
                            All Templates
                        </button>
                        {groupedTemplates?.map((g) => (
                            <button
                                key={g.category}
                                onClick={() => setActiveCategory(g.category)}
                                className={cn(
                                    "w-full text-left px-3 py-2.5 rounded-xl text-sm font-bold transition-all truncate",
                                    activeCategory === g.category
                                        ? "bg-blue-600 text-white shadow-lg shadow-blue-100"
                                        : "text-slate-600 hover:bg-slate-100/80"
                                )}
                            >
                                {g.category}
                            </button>
                        ))}
                    </div>
                </Card>

                {/* Templates List */}
                <div className="md:col-span-3 space-y-8">
                    {filtered.map((group) => (
                        <div key={group.category} className="space-y-4">
                            <h4 className="text-xs font-bold text-slate-400 uppercase tracking-widest pl-2 flex items-center gap-2">
                                <Hash className="w-3 h-3 text-blue-400" />
                                {group.category}
                            </h4>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <AnimatePresence mode="popLayout">
                                    {group.templates.map((template) => (
                                        <motion.button
                                            layout
                                            initial={{ opacity: 0, scale: 0.95 }}
                                            animate={{ opacity: 1, scale: 1 }}
                                            exit={{ opacity: 0, scale: 0.95 }}
                                            key={template.id}
                                            onClick={() => onSelect(template)}
                                            className="group flex flex-col text-left p-5 bg-white border border-slate-200 rounded-2xl hover:border-blue-400 hover:shadow-xl hover:shadow-blue-500/10 transition-all active:scale-[0.98]"
                                        >
                                            <div className="flex justify-between items-start w-full mb-3">
                                                <span className="inline-flex items-center rounded-full bg-slate-50 px-2 py-1 text-[10px] font-bold text-slate-500 tracking-wider">
                                                    {template.scope}
                                                </span>
                                                <ChevronRight className="w-4 h-4 text-slate-300 group-hover:text-blue-500 group-hover:translate-x-1 transition-all" />
                                            </div>
                                            <h5 className="font-bold text-slate-900 group-hover:text-blue-600 transition-colors line-clamp-2 leading-snug">
                                                {template.Template_Name}
                                            </h5>
                                        </motion.button>
                                    ))}
                                </AnimatePresence>
                            </div>
                        </div>
                    ))}

                    {filtered.length === 0 && (
                        <div className="flex flex-col items-center justify-center py-20 text-center">
                            <div className="w-16 h-16 bg-slate-100 rounded-full flex items-center justify-center mb-4">
                                <Search className="w-8 h-8 text-slate-300" />
                            </div>
                            <h4 className="text-lg font-bold text-slate-900">No templates found</h4>
                            <p className="text-slate-500 text-sm max-w-xs mt-1">
                                Try adjusting your search terms or selecting a different specialty.
                            </p>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};

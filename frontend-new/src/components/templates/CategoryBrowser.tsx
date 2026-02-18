import React, { useState } from 'react';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { FolderOpen, ChevronRight, FileText } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { cn } from '@/lib/utils';

const TEMPLATE_CATEGORIES = [
    {
        name: 'Mandatory Clinical Notes',
        count: 0,
        color: 'bg-red-100 text-red-700 border-red-200',
    },
    {
        name: 'Diagnostic Services',
        count: 0,
        color: 'bg-purple-100 text-purple-700 border-purple-200',
    },
    {
        name: 'Preventive, Prophylactic...',
        count: 0,
        color: 'bg-green-100 text-green-700 border-green-200',
    },
    {
        name: 'Periodontics',
        count: 0,
        color: 'bg-blue-100 text-blue-700 border-blue-200',
    },
    {
        name: 'Oral Surgery',
        count: 0,
        color: 'bg-orange-100 text-orange-700 border-orange-200',
    },
    {
        name: 'Endodontics',
        count: 0,
        color: 'bg-pink-100 text-pink-700 border-pink-200',
    },
    {
        name: 'Restorative Services',
        count: 0,
        color: 'bg-cyan-100 text-cyan-700 border-cyan-200',
    },
    {
        name: 'Prosthodontics',
        count: 0,
        color: 'bg-indigo-100 text-indigo-700 border-indigo-200',
    },
    {
        name: 'Dentures & Maxillofacial',
        count: 0,
        color: 'bg-teal-100 text-teal-700 border-teal-200',
    },
    {
        name: 'Orthodontics',
        count: 0,
        color: 'bg-violet-100 text-violet-700 border-violet-200',
    },
    {
        name: 'Miscellaneous Services',
        count: 0,
        color: 'bg-slate-100 text-slate-700 border-slate-200',
    },
];

interface CategoryBrowserProps {
    selectedCategory?: string;
    onSelectCategory?: (category: string) => void;
    templateCounts?: Record<string, number>;
}

export const CategoryBrowser: React.FC<CategoryBrowserProps> = ({
    selectedCategory,
    onSelectCategory,
    templateCounts = {},
}) => {
    const [expandedCategories, setExpandedCategories] = useState<Set<string>>(new Set());

    const toggleCategory = (categoryName: string) => {
        const newExpanded = new Set(expandedCategories);
        if (newExpanded.has(categoryName)) {
            newExpanded.delete(categoryName);
        } else {
            newExpanded.add(categoryName);
        }
        setExpandedCategories(newExpanded);
    };

    return (
        <Card className="p-6 border-slate-200 bg-white">
            <div className="flex items-center gap-2 mb-6">
                <FolderOpen className="w-5 h-5 text-blue-600" />
                <h3 className="text-sm font-bold text-slate-900 uppercase tracking-widest">
                    Template Categories
                </h3>
            </div>

            <div className="space-y-2">
                {TEMPLATE_CATEGORIES.map((category) => {
                    const count = templateCounts[category.name] || category.count;
                    const isExpanded = expandedCategories.has(category.name);
                    const isSelected = selectedCategory === category.name;

                    return (
                        <div key={category.name}>
                            <button
                                onClick={() => {
                                    toggleCategory(category.name);
                                    if (onSelectCategory) {
                                        onSelectCategory(category.name);
                                    }
                                }}
                                className={cn(
                                    'w-full flex items-center justify-between p-3 rounded-lg transition-all group',
                                    isSelected
                                        ? 'bg-blue-50 border-2 border-blue-300'
                                        : 'bg-slate-50 border border-slate-200 hover:border-blue-200 hover:bg-blue-50/50'
                                )}
                            >
                                <div className="flex items-center gap-3 flex-1">
                                    <ChevronRight
                                        className={cn(
                                            'w-4 h-4 text-slate-400 transition-transform',
                                            isExpanded && 'rotate-90'
                                        )}
                                    />
                                    <FileText className="w-4 h-4 text-slate-600" />
                                    <span className="text-sm font-medium text-slate-900 text-left">
                                        {category.name}
                                    </span>
                                </div>
                                <Badge
                                    variant="secondary"
                                    className={cn('text-xs font-bold', category.color)}
                                >
                                    {count}
                                </Badge>
                            </button>

                            <AnimatePresence>
                                {isExpanded && (
                                    <motion.div
                                        initial={{ height: 0, opacity: 0 }}
                                        animate={{ height: 'auto', opacity: 1 }}
                                        exit={{ height: 0, opacity: 0 }}
                                        transition={{ duration: 0.2 }}
                                        className="overflow-hidden"
                                    >
                                        <div className="ml-8 mt-2 p-3 bg-white rounded-lg border border-slate-100">
                                            <p className="text-xs text-slate-600">
                                                {count === 0
                                                    ? 'No templates in this category yet.'
                                                    : `${count} template${count !== 1 ? 's' : ''} available`}
                                            </p>
                                        </div>
                                    </motion.div>
                                )}
                            </AnimatePresence>
                        </div>
                    );
                })}
            </div>

            <div className="mt-6 p-4 bg-slate-50 rounded-lg border border-slate-200">
                <p className="text-xs text-slate-600 font-medium">
                    <strong>Total Categories:</strong> {TEMPLATE_CATEGORIES.length}
                </p>
                <p className="text-xs text-slate-600 mt-1">
                    <strong>Total Templates:</strong> {Object.values(templateCounts).reduce((a, b) => a + b, 0)}
                </p>
            </div>
        </Card>
    );
};

import React from 'react';
import { Card } from '@/components/ui/card';
import { Info, Code, Hash, FileText } from 'lucide-react';

interface PlaceholderHelperProps {
    onInsert?: (placeholder: string) => void;
}

const PLACEHOLDER_CATEGORIES = [
    {
        title: 'Patient Information',
        icon: FileText,
        placeholders: [
            { code: '[PATIENT_NAME]', description: 'Patient full name' },
            { code: '[PATIENT_AGE]', description: 'Patient age' },
            { code: '[PATIENT_GENDER]', description: 'Patient gender' },
            { code: '[DATE]', description: 'Current date' },
        ],
    },
    {
        title: 'Conditional Sections',
        icon: Code,
        placeholders: [
            { code: '[SECTION:section_name]...  [/SECTION]', description: 'Conditional section block' },
            { code: '[OPTION_IF:keyword]', description: 'Show if keyword selected' },
            { code: '[OPTION_UNLESS:keyword]', description: 'Show unless keyword selected' },
        ],
    },
    {
        title: 'Keywords & Options',
        icon: Hash,
        placeholders: [
            { code: '[KEYWORD:name|option1|option2]', description: 'Single-select keyword' },
            { code: '[MULTI_KEYWORD:name|opt1|opt2]', description: 'Multi-select keyword' },
            { code: '[TEXT_INPUT:label]', description: 'Free text input field' },
            { code: '[TOOTH_SELECTOR]', description: 'Interactive tooth chart' },
            { code: '[SURFACE_SELECTOR]', description: 'Tooth surface selector' },
        ],
    },
];

export const PlaceholderHelper: React.FC<PlaceholderHelperProps> = ({ onInsert }) => {
    const handleCopy = (code: string) => {
        navigator.clipboard.writeText(code);
        if (onInsert) {
            onInsert(code);
        }
    };

    return (
        <Card className="p-6 border-slate-200 bg-white max-h-[600px] overflow-y-auto">
            <div className="flex items-center gap-2 mb-6">
                <Info className="w-5 h-5 text-blue-600" />
                <h3 className="text-sm font-bold text-slate-900 uppercase tracking-widest">
                    Template Syntax Helper
                </h3>
            </div>

            <div className="space-y-6">
                {PLACEHOLDER_CATEGORIES.map((category) => {
                    const Icon = category.icon;
                    return (
                        <div key={category.title}>
                            <div className="flex items-center gap-2 mb-3">
                                <Icon className="w-4 h-4 text-slate-600" />
                                <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                                    {category.title}
                                </h4>
                            </div>
                            <div className="space-y-2">
                                {category.placeholders.map((placeholder, idx) => (
                                    <div
                                        key={idx}
                                        onClick={() => handleCopy(placeholder.code)}
                                        className="p-3 bg-slate-50 rounded-lg border border-slate-200 hover:border-blue-300 hover:bg-blue-50 transition-all cursor-pointer group"
                                    >
                                        <code className="block text-xs font-mono text-blue-700 mb-1 group-hover:text-blue-900">
                                            {placeholder.code}
                                        </code>
                                        <p className="text-[10px] text-slate-600 group-hover:text-slate-800">
                                            {placeholder.description}
                                        </p>
                                    </div>
                                ))}
                            </div>
                        </div>
                    );
                })}
            </div>

            <div className="mt-6 p-4 bg-blue-50 rounded-lg border border-blue-100">
                <p className="text-xs text-blue-800 font-medium">
                    <strong>Tip:</strong> Click any placeholder to copy it to your clipboard, then paste into the editor.
                </p>
            </div>
        </Card>
    );
};

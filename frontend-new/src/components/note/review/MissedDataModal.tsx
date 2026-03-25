import React, { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { toast } from 'react-toastify';

interface MissedDataModalProps {
    isOpen: boolean;
    missedData: any[]; // Can be strings or { field, displayName }
    onClose: () => void;
    onSave: (filledData: Record<string, string>) => void;
}

export const MissedDataModal: React.FC<MissedDataModalProps> = ({
    isOpen,
    missedData = [],
    onClose,
    onSave,
}) => {
    const [formData, setFormData] = useState<Record<string, string>>({});

    useEffect(() => {
        if (isOpen && missedData.length > 0) {
            const initialData: Record<string, string> = {};
            missedData.forEach((item) => {
                const fieldName = typeof item === 'string' ? item : item.field;
                initialData[fieldName] = '';
            });
            setFormData(initialData);
        }
    }, [isOpen, missedData]);

    const handleInputChange = (fieldName: string, value: string) => {
        setFormData((prev) => ({
            ...prev,
            [fieldName]: value,
        }));
    };

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();

        const filledData = Object.entries(formData)
            .filter(([_, value]) => value && value.trim())
            .reduce((acc, [key, value]) => {
                acc[key] = value;
                return acc;
            }, {} as Record<string, string>);

        if (Object.keys(filledData).length === 0) {
            toast.error('Please fill in at least one field');
            return;
        }

        onSave(filledData);
        onClose();
    };

    const getFieldInfo = (item: any) => {
        if (typeof item === 'string') {
            return {
                field: item,
                displayName: item
                    .replace(/_/g, ' ')
                    .replace(/\b\w/g, (c: string) => c.toUpperCase()),
            };
        }
        return {
            field: item.field || item.placeholder || item.key || 'Unknown',
            displayName:
                item.displayName ||
                item.display ||
                item.label ||
                (item.field || '')
                    .replace(/_/g, ' ')
                    .replace(/\b\w/g, (c: string) => c.toUpperCase()),
        };
    };

    return (
        <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="sm:max-w-lg bg-white rounded-3xl border-none shadow-2xl overflow-hidden p-0">
                <DialogHeader className="p-6 bg-rose-50 border-b border-rose-100">
                    <DialogTitle className="text-xl font-bold text-rose-900">Record Missed Data</DialogTitle>
                    <DialogDescription className="text-rose-600 font-medium">
                        Fill in the missing fields below to complete the clinical note.
                    </DialogDescription>
                </DialogHeader>

                <form onSubmit={handleSubmit} className="p-6 space-y-4">
                    <div className="space-y-4 max-h-[50vh] overflow-y-auto pr-2 custom-scrollbar">
                        {missedData.map((item, index) => {
                            const { field, displayName } = getFieldInfo(item);
                            return (
                                <div key={index} className="space-y-2 p-4 bg-slate-50 rounded-2xl border border-slate-100 hover:border-rose-200 hover:bg-rose-50/20 transition-all">
                                    <div className="flex items-center justify-between">
                                        <Label className="text-sm font-bold text-slate-900">
                                            {index + 1}. {displayName}
                                        </Label>
                                        <Badge variant="outline" className="text-[10px] font-mono border-slate-200 text-slate-500">
                                            {`{${field}}`}
                                        </Badge>
                                    </div>
                                    <Textarea
                                        value={formData[field] || ''}
                                        onChange={(e) => handleInputChange(field, e.target.value)}
                                        placeholder={`Enter ${displayName.toLowerCase()}...`}
                                        className="rounded-xl border-slate-200 bg-white focus:ring-rose-500 h-20 resize-none text-sm"
                                    />
                                </div>
                            );
                        })}
                    </div>

                    <DialogFooter className="flex gap-2 pt-4">
                        <Button
                            type="button"
                            variant="ghost"
                            onClick={onClose}
                            className="flex-1 rounded-xl font-bold h-12"
                        >
                            Cancel
                        </Button>
                        <Button
                            type="submit"
                            className="flex-1 bg-rose-600 hover:bg-rose-700 text-white rounded-xl shadow-lg shadow-rose-200 font-bold h-12 transition-all active:scale-95"
                        >
                            Complete Note
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
};

const Badge = ({ children, className, variant = 'default' }: { children: React.ReactNode, className?: string, variant?: 'default' | 'outline' }) => (
    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${variant === 'outline' ? 'border border-slate-200 text-slate-500' : 'bg-rose-100 text-rose-700'} ${className}`}>
        {children}
    </span>
);

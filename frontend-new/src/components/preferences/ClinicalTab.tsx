import React, { useState, useEffect } from 'react';
import { LayoutGrid, Binary, Settings } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { toast } from 'react-toastify';
import { preferencesApi } from '@/lib/api/preferences';
import { cn } from '@/lib/utils/cn';

export const ClinicalTab: React.FC<{ workplaceId: string | number }> = ({ workplaceId }) => {
    const [isLoading, setIsLoading] = useState(true);
    const [isSaving, setIsSaving] = useState(false);
    const [layoutPref, setLayoutPref] = useState<any>(null);
    const [workplacePref, setWorkplacePref] = useState<any>(null);

    const fetchData = async () => {
        setIsLoading(true);
        try {
            const [layoutRes, workplaceRes] = await Promise.all([
                preferencesApi.getKeywordLayout(),
                preferencesApi.getWorkplacePreferences(workplaceId)
            ]);
            setLayoutPref(layoutRes);
            setWorkplacePref(workplaceRes.data);
        } catch (error) {
            toast.error('Failed to load preferences');
        } finally {
            setIsLoading(false);
        }
    };

    useEffect(() => {
        if (workplaceId) {
            fetchData();
        } else {
            setIsLoading(false);
        }
    }, [workplaceId]);

    const handleSaveLayout = async (updates: any) => {
        try {
            await preferencesApi.updateKeywordLayout(updates);
            setLayoutPref({ ...layoutPref, ...updates });
            toast.success('Layout preference updated');
        } catch (error) {
            toast.error('Failed to update layout');
        }
    };

    const handleSaveWorkplace = async (updates: any) => {
        setIsSaving(true);
        try {
            await preferencesApi.updateWorkplacePreferences(workplaceId, updates);
            setWorkplacePref({ ...workplacePref, ...updates });
            toast.success('Workplace clinical settings updated');
        } catch (error) {
            toast.error('Failed to update settings');
        } finally {
            setIsSaving(false);
        }
    };

    if (isLoading) return <div className="p-8 text-center text-slate-500">Loading clinical settings...</div>;

    if (!workplaceId) {
        return (
            <div className="p-12 text-center bg-slate-50 rounded-3xl border-2 border-dashed border-slate-200">
                <Settings className="w-12 h-12 text-slate-300 mx-auto mb-4" />
                <h3 className="text-lg font-bold text-slate-900">No Workplace Selected</h3>
                <p className="text-slate-500 mt-2">Please select a workplace to manage clinical preferences.</p>
            </div>
        );
    }
    return (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Tooth Numbering */}
            <Card className="border-slate-200 shadow-sm rounded-3xl overflow-hidden">
                <CardHeader className="p-6">
                    <CardTitle className="text-xl flex items-center gap-2">
                        <Binary className="w-5 h-5 text-blue-500" />
                        Tooth Numbering System
                    </CardTitle>
                    <CardDescription>Select the default numbering notation for charts.</CardDescription>
                </CardHeader>
                <CardContent className="px-6 pb-6 space-y-4">
                    <div className="grid grid-cols-1 gap-3">
                        {[
                            { id: 'UNS', name: 'Universal (1-32)', desc: 'Standard in USA' },
                            { id: 'FDI', name: 'FDI World Dental', desc: 'International Standard' },
                            { id: 'PALMER', name: 'Palmer Notation', desc: 'Used by Orthodontists' }
                        ].map(system => (
                            <button
                                key={system.id}
                                onClick={() => handleSaveWorkplace({ tooth_numbering_system: system.id })}
                                className={cn(
                                    "text-left p-4 rounded-2xl border-2 transition-all",
                                    workplacePref?.tooth_numbering_system === system.id
                                        ? "border-blue-500 bg-blue-50/50 ring-2 ring-blue-500/20"
                                        : "border-slate-100 hover:border-slate-200"
                                )}
                            >
                                <div className="font-bold text-slate-900">{system.name}</div>
                                <div className="text-xs text-slate-500">{system.desc}</div>
                            </button>
                        ))}
                    </div>
                </CardContent>
            </Card>

            {/* Keyword Layout */}
            <Card className="border-slate-200 shadow-sm rounded-3xl overflow-hidden">
                <CardHeader className="p-6">
                    <CardTitle className="text-xl flex items-center gap-2">
                        <LayoutGrid className="w-5 h-5 text-emerald-500" />
                        Keyword Layout
                    </CardTitle>
                    <CardDescription>Customize the grid layout for clinical keywords.</CardDescription>
                </CardHeader>
                <CardContent className="px-6 pb-6 space-y-6">
                    <div className="space-y-3">
                        <label className="text-xs font-bold text-slate-500 uppercase">Grid Columns</label>
                        <div className="flex gap-2">
                            {[2, 3, 4].map(cols => (
                                <Button
                                    key={cols}
                                    variant={layoutPref?.columns === cols ? 'default' : 'outline'}
                                    disabled={isSaving}
                                    onClick={() => handleSaveLayout({ columns: cols })}
                                    className="flex-1 rounded-xl h-12"
                                >
                                    {cols} Columns
                                </Button>
                            ))}
                        </div>
                    </div>

                    <div className="space-y-3">
                        <label className="text-xs font-bold text-slate-500 uppercase">Listing Flow</label>
                        <div className="flex gap-2">
                            {[
                                { id: 'left_to_right', label: 'LTR', desc: 'Left to Right' },
                                { id: 'top_to_bottom', label: 'TTB', desc: 'Top to Bottom' }
                            ].map(flow => (
                                <Button
                                    key={flow.id}
                                    variant={layoutPref?.flow === flow.id ? 'default' : 'outline'}
                                    disabled={isSaving}
                                    onClick={() => handleSaveLayout({ flow: flow.id })}
                                    className="flex-1 rounded-xl h-12 flex flex-col items-center justify-center p-0"
                                >
                                    <span className="text-sm font-bold">{flow.label}</span>
                                    <span className="text-[10px] opacity-60 font-normal">{flow.desc}</span>
                                </Button>
                            ))}
                        </div>
                    </div>
                </CardContent>
            </Card>
        </div>
    );
};

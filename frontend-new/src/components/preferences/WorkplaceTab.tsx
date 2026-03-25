import React, { useState, useEffect } from 'react';
import { Users, UserPlus, Trash2, Shield, Settings, Mail, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import { Input } from '@/components/ui/input';
import { toast } from 'react-toastify';
import { preferencesApi } from '@/lib/api/preferences';

export const WorkplaceTab: React.FC<{ workplaceId: string | number }> = ({ workplaceId }) => {
    const [isLoading, setIsLoading] = useState(true);
    const [workplacePref, setWorkplacePref] = useState<any>(null);
    const [assistants, setAssistants] = useState<any[]>([]);
    const [newAssistantName, setNewAssistantName] = useState('');
    const [isAdding, setIsAdding] = useState(false);

    const fetchData = async () => {
        setIsLoading(true);
        try {
            const [prefRes, assistantsRes] = await Promise.all([
                preferencesApi.getWorkplacePreferences(workplaceId),
                preferencesApi.getAssistants(workplaceId)
            ]);
            setWorkplacePref(prefRes.data);
            setAssistants(assistantsRes.data);
        } catch (error) {
            toast.error('Failed to load workplace settings');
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

    const handleToggle = async (key: string, value: boolean) => {
        try {
            await preferencesApi.updateWorkplacePreferences(workplaceId, { [key]: value });
            setWorkplacePref({ ...workplacePref, [key]: value });
            toast.success('Setting updated');
        } catch (error) {
            toast.error('Failed to update setting');
        }
    };

    const handleAddAssistant = async () => {
        if (!newAssistantName.trim()) return;
        setIsAdding(true);
        try {
            const response = await preferencesApi.addAssistant(workplaceId, newAssistantName);
            setAssistants([...assistants, response.data]);
            setNewAssistantName('');
            toast.success('Assistant added');
        } catch (error) {
            toast.error('Failed to add assistant');
        } finally {
            setIsAdding(false);
        }
    };

    const handleDeleteAssistant = async (id: number) => {
        try {
            await preferencesApi.deleteAssistant(workplaceId, id);
            setAssistants(assistants.filter(a => a.id !== id));
            toast.success('Assistant removed');
        } catch (error) {
            toast.error('Failed to remove assistant');
        }
    };

    if (isLoading) return <div className="p-8 text-center text-slate-500">Loading workplace settings...</div>;

    if (!workplaceId) {
        return (
            <div className="p-12 text-center bg-slate-50 rounded-3xl border-2 border-dashed border-slate-200">
                <Settings className="w-12 h-12 text-slate-300 mx-auto mb-4" />
                <h3 className="text-lg font-bold text-slate-900">No Workplace Selected</h3>
                <p className="text-slate-500 mt-2">Please select a workplace to manage surgery automation and staff.</p>
            </div>
        );
    }
    return (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Automation Settings */}
            <Card className="border-slate-200 shadow-sm rounded-3xl overflow-hidden h-full flex flex-col">
                <CardHeader className="p-6">
                    <CardTitle className="text-xl flex items-center gap-2">
                        <Settings className="w-5 h-5 text-slate-900" />
                        Automation & Notifications
                    </CardTitle>
                    <CardDescription>Configure workplace-wide clinical workflows.</CardDescription>
                </CardHeader>
                <CardContent className="px-6 pb-6 space-y-6 flex-1">
                    <div className="flex items-center justify-between p-4 bg-slate-50/50 rounded-2xl border border-slate-100">
                        <div className="space-y-0.5">
                            <div className="text-sm font-bold flex items-center gap-2">
                                <Mail className="w-4 h-4 text-blue-500" />
                                Email Post-Op Instructions
                            </div>
                            <div className="text-xs text-slate-500">Automatically send instructions to patients after clinical note creation.</div>
                        </div>
                        <Switch
                            checked={workplacePref?.email_post_op_instructions}
                            onCheckedChange={(val) => handleToggle('email_post_op_instructions', val)}
                        />
                    </div>

                    <div className="flex items-center justify-between p-4 bg-slate-50/50 rounded-2xl border border-slate-100">
                        <div className="space-y-0.5">
                            <div className="text-sm font-bold flex items-center gap-2">
                                <Shield className="w-4 h-4 text-emerald-500" />
                                Email Full Dental Note
                            </div>
                            <div className="text-xs text-slate-500">Enable automated emailing of the complete clinical note PDF.</div>
                        </div>
                        <Switch
                            checked={workplacePref?.email_dental_note}
                            onCheckedChange={(val) => handleToggle('email_dental_note', val)}
                        />
                    </div>
                </CardContent>
            </Card>

            {/* Assistant Management */}
            <Card className="border-slate-200 shadow-sm rounded-3xl overflow-hidden">
                <CardHeader className="p-6">
                    <CardTitle className="text-xl flex items-center gap-2">
                        <Users className="w-5 h-5 text-purple-500" />
                        Dental Assistants
                    </CardTitle>
                    <CardDescription>Manage assistants associated with this surgery.</CardDescription>
                </CardHeader>
                <CardContent className="px-6 pb-6 space-y-4">
                    <div className="flex gap-2">
                        <div className="relative flex-1">
                            <UserPlus className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                            <Input
                                placeholder="Assistant Name"
                                value={newAssistantName}
                                onChange={e => setNewAssistantName(e.target.value)}
                                className="pl-10 rounded-xl"
                            />
                        </div>
                        <Button
                            onClick={handleAddAssistant}
                            disabled={isAdding || !newAssistantName.trim()}
                            className="bg-purple-600 hover:bg-purple-700 text-white rounded-xl"
                        >
                            {isAdding ? <RefreshCw className="w-4 h-4 animate-spin" /> : 'Add'}
                        </Button>
                    </div>

                    <div className="space-y-2 mt-4 max-h-[300px] overflow-y-auto pr-2">
                        {assistants.length === 0 ? (
                            <div className="p-8 text-center text-slate-400 text-sm italic">No assistants added yet.</div>
                        ) : (
                            assistants.map(a => (
                                <div key={a.id} className="flex items-center justify-between p-3 bg-white border border-slate-100 rounded-xl hover:bg-slate-50 transition-colors">
                                    <span className="font-medium text-slate-900">{a.name}</span>
                                    <Button
                                        variant="ghost"
                                        size="icon"
                                        onClick={() => handleDeleteAssistant(a.id)}
                                        className="h-8 w-8 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-lg"
                                    >
                                        <Trash2 className="w-4 h-4" />
                                    </Button>
                                </div>
                            ))
                        )}
                    </div>
                </CardContent>
            </Card>
        </div>
    );
};

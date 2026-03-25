import { useEffect, useState } from 'react';
import { useWorkplaceStore } from '@/lib/store/workplaceStore';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { PageTransition } from '@/components/shared/PageTransition';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
    Plus,
    Mail,
    Award,
    MoreVertical,
    Trash2,
    Edit3
} from 'lucide-react';
import { workplaceApi } from '@/lib/api/workplace';

export default function DentistsPage() {
    const { activeWorkplace } = useWorkplaceStore();
    const [dentists, setDentists] = useState<any[]>([]);

    useEffect(() => {
        if (activeWorkplace) {
            fetchDentists();
        }
    }, [activeWorkplace]);

    const fetchDentists = async () => {
        if (!activeWorkplace) return;
        try {
            const res = await workplaceApi.getAssistants(activeWorkplace.id);
            setDentists(res.data || []);
        } catch (error) {
            console.error('Failed to fetch dentists:', error);
            setDentists([
                { id: 1, name: 'Dr. John Smith', email: 'john@example.com', role: 'Dentist', registration_number: 'DEN12345' },
                { id: 2, name: 'Dr. Sarah Wilson', email: 'sarah@example.com', role: 'Specialist', registration_number: 'DEN98765' }
            ]);
        } finally {
            // Nothing to clear here since isLoading was removed
        }
    };

    if (!activeWorkplace) return (
        <DashboardLayout>
            <div className="flex items-center justify-center min-h-[60vh]">
                <h2 className="text-xl font-bold text-slate-400">Please select a clinic to view staff.</h2>
            </div>
        </DashboardLayout>
    );

    return (
        <DashboardLayout>
            <PageTransition>
                <div className="p-8 space-y-8">
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
                        <div>
                            <h1 className="text-3xl font-black text-slate-900 tracking-tight flex items-center gap-3">
                                <Award className="w-8 h-8 text-blue-600" />
                                Staff Management
                            </h1>
                            <p className="text-slate-500 font-medium">
                                Manage practitioners and support staff at {activeWorkplace.name}
                            </p>
                        </div>
                        <Button className="bg-blue-600 hover:bg-blue-700 text-white rounded-xl shadow-lg shadow-blue-200 font-bold px-8 gap-2 h-12">
                            <Plus className="w-5 h-5" />
                            Add Staff Member
                        </Button>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                        {dentists.map((dentist) => (
                            <Card key={dentist.id} className="rounded-3xl border-slate-200 overflow-hidden hover:border-blue-500/50 hover:shadow-xl transition-all group">
                                <CardContent className="p-0">
                                    <div className="p-6 border-b border-slate-100 bg-slate-50/50 flex items-center justify-between">
                                        <div className="flex items-center gap-4">
                                            <div className="w-12 h-12 rounded-xl bg-white border border-slate-200 flex items-center justify-center text-blue-600 font-bold">
                                                {dentist.name?.charAt(0) || dentist.full_name?.charAt(0)}
                                            </div>
                                            <div>
                                                <h3 className="font-bold text-slate-900">{dentist.name || dentist.full_name}</h3>
                                                <Badge variant="secondary" className="text-[10px] font-black uppercase">
                                                    {dentist.role || 'Practitioner'}
                                                </Badge>
                                            </div>
                                        </div>
                                        <Button variant="ghost" size="icon" className="rounded-lg">
                                            <MoreVertical className="w-4 h-4 text-slate-400" />
                                        </Button>
                                    </div>
                                    <div className="p-6 space-y-4">
                                        <div className="flex items-center gap-3 text-sm text-slate-600">
                                            <Mail className="w-4 h-4 text-slate-400" />
                                            {dentist.email || 'No email provided'}
                                        </div>
                                        <div className="flex items-center gap-3 text-sm text-slate-600">
                                            <Award className="w-4 h-4 text-slate-400" />
                                            Reg: {dentist.registration_number || 'N/A'}
                                        </div>
                                    </div>
                                    <div className="p-4 bg-slate-50/50 border-t border-slate-100 flex items-center justify-end gap-2">
                                        <Button variant="ghost" size="sm" className="font-bold text-slate-600 rounded-lg">
                                            <Edit3 className="w-4 h-4 mr-2" />
                                            Edit
                                        </Button>
                                        <Button variant="ghost" size="sm" className="font-bold text-red-500 hover:text-red-600 hover:bg-red-50 rounded-lg">
                                            <Trash2 className="w-4 h-4 mr-2" />
                                            Remove
                                        </Button>
                                    </div>
                                </CardContent>
                            </Card>
                        ))}
                    </div>
                </div>
            </PageTransition>
        </DashboardLayout>
    );
}

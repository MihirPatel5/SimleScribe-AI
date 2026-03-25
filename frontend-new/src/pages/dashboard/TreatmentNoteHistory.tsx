import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { patientApi } from '@/lib/api/patient';
import { useWorkplaceStore } from '@/lib/store/workplaceStore';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { PageTransition } from '@/components/shared/PageTransition';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
    ArrowLeft,
    FileText,
    Download,
    Trash2,
    History,
    Calendar,
    User,
    Loader2
} from 'lucide-react';
import { toast } from 'react-toastify';
import { motion, AnimatePresence } from 'framer-motion';

export default function TreatmentNoteHistory() {
    const { id: patientId } = useParams();
    const { activeWorkplace } = useWorkplaceStore();
    const navigate = useNavigate();
    const [patient, setPatient] = useState<any>(null);
    const [history, setHistory] = useState<any[]>([]);
    const [isLoading, setIsLoading] = useState(true);

    useEffect(() => {
        if (patientId && activeWorkplace) {
            fetchData();
        }
    }, [patientId, activeWorkplace]);

    const fetchData = async () => {
        if (!activeWorkplace || !patientId) return;
        setIsLoading(true);
        try {
            const [patientRes, historyRes] = await Promise.all([
                patientApi.getPatientDetail(activeWorkplace.id, parseInt(patientId)),
                patientApi.getNoteHistory(parseInt(patientId))
            ]);
            setPatient(patientRes.data);
            setHistory(historyRes.data.results || historyRes.data);
        } catch (error) {
            console.error('Failed to fetch history:', error);
            toast.error('Failed to load history');
        } finally {
            setIsLoading(false);
        }
    };

    const handleDeleteNote = async (noteId: number) => {
        if (window.confirm('Are you sure you want to delete this note?')) {
            try {
                await patientApi.deleteNoteHistory(noteId);
                toast.success('Note deleted');
                fetchData();
            } catch (error) {
                toast.error('Delete failed');
            }
        }
    };

    if (isLoading) {
        return (
            <DashboardLayout>
                <div className="flex items-center justify-center min-h-[60vh]">
                    <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
                </div>
            </DashboardLayout>
        );
    }

    if (!activeWorkplace) {
        return (
            <DashboardLayout>
                <div className="flex flex-col items-center justify-center min-h-[60vh]">
                    <h2 className="text-xl font-bold">No clinic selected</h2>
                    <Button onClick={() => navigate('/dashboard')} className="mt-4">Back to Dashboard</Button>
                </div>
            </DashboardLayout>
        );
    }

    return (
        <DashboardLayout>
            <PageTransition>
                <div className="p-8 space-y-8 max-w-5xl mx-auto">
                    <Button
                        variant="ghost"
                        onClick={() => navigate('/dashboard/patients')}
                        className="gap-2 text-slate-500 hover:text-blue-600"
                    >
                        <ArrowLeft className="w-4 h-4" />
                        Back to Patients
                    </Button>

                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
                        <div className="flex items-center gap-5">
                            <div className="w-16 h-16 rounded-2xl bg-blue-600 flex items-center justify-center text-white text-2xl font-bold shadow-xl shadow-blue-500/20">
                                {patient?.patient_name?.charAt(0) || 'P'}
                            </div>
                            <div>
                                <h1 className="text-3xl font-black text-slate-900 tracking-tight">
                                    {patient?.patient_name}
                                </h1>
                                <p className="text-slate-500 font-medium flex items-center gap-2">
                                    <User className="w-4 h-4" />
                                    ID: {patient?.patient_id} • {patient?.email}
                                </p>
                            </div>
                        </div>
                        <Button
                            onClick={() => navigate(`/notes/new?patientId=${patientId}`)}
                            className="bg-blue-600 hover:bg-blue-700 text-white rounded-xl shadow-lg shadow-blue-200 font-bold px-8 gap-2 h-12"
                        >
                            <FileText className="w-5 h-5" />
                            New Note
                        </Button>
                    </div>

                    <Card className="rounded-[2.5rem] border-slate-200 overflow-hidden bg-white shadow-xl shadow-slate-200/50">
                        <div className="p-8 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
                            <h2 className="text-xl font-bold flex items-center gap-3">
                                <History className="w-6 h-6 text-blue-600" />
                                Treatment History
                            </h2>
                            <Badge variant="outline" className="px-4 py-1 rounded-full border-slate-200 bg-white">
                                {history.length} Records Found
                            </Badge>
                        </div>
                        <CardContent className="p-0">
                            <div className="divide-y divide-slate-100">
                                <AnimatePresence mode="popLayout">
                                    {history.length > 0 ? (
                                        history.map((note, index) => (
                                            <motion.div
                                                key={note.id}
                                                initial={{ opacity: 0, y: 10 }}
                                                animate={{ opacity: 1, y: 0 }}
                                                transition={{ delay: index * 0.05 }}
                                                className="p-8 hover:bg-slate-50/80 transition-colors group"
                                            >
                                                <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
                                                    <div className="space-y-2">
                                                        <h3 className="text-xl font-bold text-slate-900 group-hover:text-blue-600 transition-colors">
                                                            {note.template_names?.join(' + ') || 'Treatment Note'}
                                                        </h3>
                                                        <div className="flex items-center gap-4 text-sm text-slate-500">
                                                            <span className="flex items-center gap-1.5">
                                                                <Calendar className="w-4 h-4" />
                                                                {new Date(note.sent_at).toLocaleDateString(undefined, {
                                                                    dateStyle: 'long'
                                                                })}
                                                            </span>
                                                            <span className="w-1.5 h-1.5 rounded-full bg-slate-300" />
                                                            <span>Created by Clinic System</span>
                                                        </div>
                                                    </div>
                                                    <div className="flex items-center gap-3">
                                                        <Button
                                                            variant="outline"
                                                            size="sm"
                                                            onClick={() => window.open(note.download_url, '_blank')}
                                                            className="rounded-xl font-bold gap-2 border-slate-200"
                                                        >
                                                            <Download className="w-4 h-4" />
                                                            View PDF
                                                        </Button>
                                                        <Button
                                                            variant="ghost"
                                                            size="icon"
                                                            onClick={() => handleDeleteNote(note.id)}
                                                            className="text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-xl"
                                                        >
                                                            <Trash2 className="w-4 h-4" />
                                                        </Button>
                                                    </div>
                                                </div>
                                            </motion.div>
                                        ))
                                    ) : (
                                        <div className="p-20 text-center">
                                            <div className="w-20 h-20 bg-slate-100 rounded-full flex items-center justify-center mx-auto mb-6">
                                                <History className="w-10 h-10 text-slate-400" />
                                            </div>
                                            <h3 className="text-xl font-bold text-slate-900 mb-2">No History</h3>
                                            <p className="text-slate-500">This patient doesn't have any treatment notes yet.</p>
                                        </div>
                                    )}
                                </AnimatePresence>
                            </div>
                        </CardContent>
                    </Card>
                </div>
            </PageTransition>
        </DashboardLayout>
    );
}

import { useState, useEffect } from 'react';
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogDescription,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { FileText, Download, Calendar, User, Trash2, Loader2, History } from 'lucide-react';
import { patientApi, type Patient, type SentNoteHistory } from '@/lib/api/patient';
import { toast } from 'react-toastify';
import { format } from 'date-fns';
import { motion, AnimatePresence } from 'framer-motion';

interface NoteHistoryModalProps {
    isOpen: boolean;
    onClose: () => void;
    patient: Patient | null;
}

export function NoteHistoryModal({ isOpen, onClose, patient }: NoteHistoryModalProps) {
    const [history, setHistory] = useState<SentNoteHistory[]>([]);
    const [isLoading, setIsLoading] = useState(false);

    useEffect(() => {
        if (isOpen && patient) {
            fetchHistory();
        }
    }, [isOpen, patient]);

    const fetchHistory = async () => {
        if (!patient) return;
        setIsLoading(true);
        try {
            const response = await patientApi.getNoteHistory(patient.id);
            setHistory(response.data.results);
        } catch (error) {
            console.error('Failed to fetch history:', error);
            toast.error('Failed to load note history');
        } finally {
            setIsLoading(false);
        }
    };

    const handleDelete = async (id: number) => {
        try {
            await patientApi.deleteNoteHistory(id);
            toast.success('Note history deleted');
            setHistory(prev => prev.filter(item => item.id !== id));
        } catch (error) {
            toast.error('Failed to delete note history');
        }
    };

    return (
        <Dialog open={isOpen} onOpenChange={onClose}>
            <DialogContent className="sm:max-w-2xl glass border-white/40 dark:border-white/5 rounded-[2.5rem] p-0 overflow-hidden">
                <DialogHeader className="p-8 pb-4">
                    <div className="flex items-center gap-4">
                        <div className="w-12 h-12 bg-blue-100 dark:bg-blue-900/30 rounded-2xl flex items-center justify-center text-blue-600">
                            <History className="w-6 h-6" />
                        </div>
                        <div>
                            <DialogTitle className="text-2xl font-bold">Clinical History</DialogTitle>
                            <DialogDescription className="text-slate-500">
                                Viewing history for {patient?.patient_name}
                            </DialogDescription>
                        </div>
                    </div>
                </DialogHeader>

                <div className="px-8 pb-8">
                    <ScrollArea className="h-[400px] pr-4">
                        {isLoading ? (
                            <div className="flex flex-col items-center justify-center h-full py-12">
                                <Loader2 className="w-8 h-8 text-blue-600 animate-spin mb-4" />
                                <p className="text-slate-500 font-medium">Loading history...</p>
                            </div>
                        ) : history.length === 0 ? (
                            <div className="flex flex-col items-center justify-center h-full py-12 text-center">
                                <div className="w-16 h-16 bg-slate-100 dark:bg-slate-800 rounded-full flex items-center justify-center mb-4 text-slate-400">
                                    <FileText className="w-8 h-8" />
                                </div>
                                <p className="text-slate-900 dark:text-white font-bold text-lg">No history found</p>
                                <p className="text-slate-500">This patient doesn't have any clinical notes yet.</p>
                            </div>
                        ) : (
                            <div className="space-y-6">
                                <AnimatePresence mode="popLayout">
                                    {history.map((item, index) => (
                                        <motion.div
                                            key={item.id}
                                            initial={{ opacity: 0, y: 10 }}
                                            animate={{ opacity: 1, y: 0 }}
                                            exit={{ opacity: 0, scale: 0.95 }}
                                            transition={{ delay: index * 0.05 }}
                                            className="group p-6 rounded-3xl bg-slate-50/50 dark:bg-slate-900/50 border border-slate-100 dark:border-white/5 hover:border-blue-500/30 transition-all"
                                        >
                                            <div className="flex items-start justify-between mb-4">
                                                <div className="space-y-1">
                                                    <div className="flex items-center gap-2 text-sm text-slate-500">
                                                        <Calendar className="w-4 h-4" />
                                                        {format(new Date(item.sent_at), 'PPP p')}
                                                    </div>
                                                    <div className="flex items-center gap-2 text-sm font-medium text-slate-700 dark:text-slate-300">
                                                        <User className="w-4 h-4" />
                                                        Sent by {item.sent_by_username}
                                                    </div>
                                                </div>
                                                <div className="flex items-center gap-2">
                                                    {item.download_url && (
                                                        <Button
                                                            variant="ghost"
                                                            size="icon"
                                                            className="h-10 w-10 text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-900/20"
                                                            asChild
                                                        >
                                                            <a href={item.download_url} target="_blank" rel="noopener noreferrer">
                                                                <Download className="w-4 h-4" />
                                                            </a>
                                                        </Button>
                                                    )}
                                                    <Button
                                                        variant="ghost"
                                                        size="icon"
                                                        className="h-10 w-10 text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20"
                                                        onClick={() => handleDelete(item.id)}
                                                    >
                                                        <Trash2 className="w-4 h-4" />
                                                    </Button>
                                                </div>
                                            </div>

                                            <div className="bg-white dark:bg-slate-800/50 p-4 rounded-2xl border border-slate-100 dark:border-white/5">
                                                <p className="text-sm text-slate-600 dark:text-slate-400 line-clamp-3 italic whitespace-pre-wrap">
                                                    "{item.treatment_note}"
                                                </p>
                                            </div>

                                            {item.template_names.length > 0 && (
                                                <div className="mt-4 flex flex-wrap gap-2">
                                                    {item.template_names.map(name => (
                                                        <span key={name} className="px-3 py-1 bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400 text-xs font-bold rounded-lg uppercase tracking-wider">
                                                            {name}
                                                        </span>
                                                    ))}
                                                </div>
                                            )}
                                        </motion.div>
                                    ))}
                                </AnimatePresence>
                            </div>
                        )}
                    </ScrollArea>
                </div>
            </DialogContent>
        </Dialog>
    );
}

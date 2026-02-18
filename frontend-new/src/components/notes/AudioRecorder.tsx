import React, { useState, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { notesApi } from '@/lib/api/notes';
import { useMutation } from '@tanstack/react-query';
import { Mic, Square, Loader2, Trash2, CheckCircle2 } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { toast } from 'react-toastify';

interface AudioRecorderProps {
    onTranscript: (text: string) => void;
}

export const AudioRecorder: React.FC<AudioRecorderProps> = ({ onTranscript }) => {
    const [isRecording, setIsRecording] = useState(false);
    const [audioUrl, setAudioUrl] = useState<string | null>(null);
    const [duration, setDuration] = useState(0);
    const mediaRecorderRef = useRef<MediaRecorder | null>(null);
    const audioChunksRef = useRef<Blob[]>([]);
    const timerRef = useRef<any>(null);

    const transcribeMutation = useMutation({
        mutationFn: (file: File) => notesApi.transcribeAudio(file),
        onSuccess: (data: any) => {
            onTranscript(data.data.transcript);
            toast.success('Transcription complete!');
            setAudioUrl(null);
            setDuration(0);
        },
        onError: () => {
            toast.error('Failed to transcribe audio.');
        }
    });

    const startRecording = async () => {
        try {
            const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
            const mediaRecorder = new MediaRecorder(stream);
            mediaRecorderRef.current = mediaRecorder;
            audioChunksRef.current = [];

            mediaRecorder.ondataavailable = (event) => {
                if (event.data.size > 0) {
                    audioChunksRef.current.push(event.data);
                }
            };

            mediaRecorder.onstop = () => {
                const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/wav' });
                const url = URL.createObjectURL(audioBlob);
                setAudioUrl(url);
                stream.getTracks().forEach(track => track.stop());
            };

            mediaRecorder.start();
            setIsRecording(true);
            setDuration(0);
            timerRef.current = setInterval(() => {
                setDuration(prev => prev + 1);
            }, 1000);
        } catch (err) {
            toast.error('Could not access microphone.');
        }
    };

    const stopRecording = () => {
        if (mediaRecorderRef.current && isRecording) {
            mediaRecorderRef.current.stop();
            setIsRecording(false);
            if (timerRef.current) clearInterval(timerRef.current);
        }
    };

    const handleTranscribe = () => {
        if (audioChunksRef.current.length === 0) return;
        const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/wav' });
        const file = new File([audioBlob], 'recording.wav', { type: 'audio/wav' });
        transcribeMutation.mutate(file);
    };

    const formatDuration = (seconds: number) => {
        const mins = Math.floor(seconds / 60);
        const secs = seconds % 60;
        return `${mins}:${secs.toString().padStart(2, '0')}`;
    };

    return (
        <Card className="p-6 border-slate-200 shadow-sm bg-white overflow-hidden relative">
            <div className="flex items-center justify-between mb-6">
                <h4 className="text-sm font-bold text-slate-900 uppercase tracking-widest flex items-center gap-2">
                    <Mic className="w-4 h-4 text-blue-500" />
                    Clinical Dictation
                </h4>
                {isRecording && (
                    <Badge className="bg-red-50 text-red-600 border-none animate-pulse px-3 py-1 font-black">
                        REC {formatDuration(duration)}
                    </Badge>
                )}
            </div>

            <div className="flex flex-col items-center justify-center py-10 bg-slate-50/50 rounded-2xl border-2 border-dashed border-slate-200">
                <AnimatePresence mode="wait">
                    {!isRecording && !audioUrl ? (
                        <motion.div
                            key="start"
                            initial={{ scale: 0.8, opacity: 0 }}
                            animate={{ scale: 1, opacity: 1 }}
                            exit={{ scale: 0.8, opacity: 0 }}
                        >
                            <Button
                                onClick={startRecording}
                                className="w-20 h-20 rounded-full bg-blue-600 hover:bg-blue-700 shadow-xl shadow-blue-200 group transition-all"
                            >
                                <Mic className="w-8 h-8 text-white group-hover:scale-110 transition-transform" />
                            </Button>
                        </motion.div>
                    ) : isRecording ? (
                        <motion.div
                            key="recording"
                            initial={{ scale: 0.8, opacity: 0 }}
                            animate={{ scale: 1, opacity: 1 }}
                            exit={{ scale: 0.8, opacity: 0 }}
                            className="flex flex-col items-center gap-6"
                        >
                            <div className="flex gap-1 items-end h-12">
                                {[...Array(12)].map((_, i) => (
                                    <motion.div
                                        key={i}
                                        animate={{ height: [10, Math.random() * 40 + 10, 10] }}
                                        transition={{ repeat: Infinity, duration: 0.5, delay: i * 0.05 }}
                                        className="w-1.5 bg-blue-500 rounded-full"
                                    />
                                ))}
                            </div>
                            <Button
                                onClick={stopRecording}
                                variant="destructive"
                                className="w-16 h-16 rounded-full shadow-xl shadow-red-200 transition-all hover:scale-110"
                            >
                                <Square className="w-6 h-6" />
                            </Button>
                        </motion.div>
                    ) : (
                        <motion.div
                            key="preview"
                            initial={{ scale: 0.8, opacity: 0 }}
                            animate={{ scale: 1, opacity: 1 }}
                            exit={{ scale: 0.8, opacity: 0 }}
                            className="flex flex-col items-center gap-4 w-full px-10"
                        >
                            <audio src={audioUrl || ''} controls className="w-full h-10" />
                            <div className="flex gap-3 mt-4">
                                <Button
                                    variant="outline"
                                    onClick={() => { setAudioUrl(null); audioChunksRef.current = []; }}
                                    className="rounded-xl border-slate-200 text-slate-500"
                                >
                                    <Trash2 className="w-4 h-4 mr-2" />
                                    Discard
                                </Button>
                                <Button
                                    onClick={handleTranscribe}
                                    disabled={transcribeMutation.isPending}
                                    className="bg-blue-600 hover:bg-blue-700 text-white rounded-xl shadow-lg shadow-blue-200 font-bold px-8"
                                >
                                    {transcribeMutation.isPending ? (
                                        <>
                                            <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                                            Transcribing...
                                        </>
                                    ) : (
                                        <>
                                            <CheckCircle2 className="w-4 h-4 mr-2" />
                                            Confirm & Transcribe
                                        </>
                                    )}
                                </Button>
                            </div>
                        </motion.div>
                    )}
                </AnimatePresence>
            </div>

            <div className="mt-6 flex items-start gap-3 p-4 bg-blue-50/50 rounded-xl border border-blue-100">
                <div className="mt-1">
                    <Info className="w-4 h-4 text-blue-500" />
                </div>
                <p className="text-xs text-blue-700 font-medium leading-relaxed">
                    AI will optimize your dictation based on the selected clinical keywords to ensure maximum accuracy.
                </p>
            </div>
        </Card>
    );
};

const Info = ({ className }: { className?: string }) => (
    <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
    </svg>
);

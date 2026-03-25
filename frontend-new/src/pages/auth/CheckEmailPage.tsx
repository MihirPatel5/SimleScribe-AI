import { motion } from 'framer-motion';
import { Mail, ArrowLeft, CheckCircle2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '@/components/ui/card';
import { StaticLogo } from '@/components/shared/AnimatedLogo';
import { PageTransition } from '@/components/shared/PageTransition';

export function CheckEmailPage() {
    const navigate = useNavigate();

    return (
        <PageTransition>
            <div className="relative min-h-screen w-full flex items-center justify-center overflow-hidden mesh-gradient">
                {/* Decorative Background Orbs */}
                <div className="absolute top-[-10%] left-[-10%] w-[50%] h-[50%] bg-blue-400/20 rounded-full blur-[120px] pointer-events-none" />
                <div className="absolute bottom-[-10%] right-[-10%] w-[50%] h-[50%] bg-emerald-400/20 rounded-full blur-[120px] pointer-events-none" />

                <div className="relative z-10 w-full max-w-md px-4">
                    <motion.div
                        initial={{ opacity: 0, y: 30 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.6 }}
                    >
                        <Card className="glass border-white/40 dark:border-white/5 shadow-2xl rounded-[2.5rem] overflow-hidden group">
                            <div className="absolute top-0 left-0 w-full h-1.5 bg-gradient-to-r from-blue-600 to-emerald-500 opacity-50 group-hover:opacity-100 transition-opacity" />

                            <CardHeader className="pt-12 pb-6 flex flex-col items-center text-center">
                                <motion.div
                                    initial={{ scale: 0 }}
                                    animate={{ scale: 1 }}
                                    transition={{ type: "spring", damping: 12, stiffness: 200, delay: 0.2 }}
                                    className="mb-8 p-4 bg-emerald-50 dark:bg-emerald-900/30 rounded-3xl relative"
                                >
                                    <div className="absolute inset-0 bg-emerald-400/20 blur-xl rounded-full animate-pulse-slow" />
                                    <Mail className="w-12 h-12 text-emerald-600 relative z-10" />
                                    <motion.div
                                        initial={{ opacity: 0, scale: 0 }}
                                        animate={{ opacity: 1, scale: 1 }}
                                        transition={{ delay: 0.5 }}
                                        className="absolute -top-1 -right-1"
                                    >
                                        <CheckCircle2 className="w-6 h-6 text-emerald-500 fill-white dark:fill-slate-900" />
                                    </motion.div>
                                </motion.div>

                                <CardTitle className="text-3xl font-black text-slate-900 dark:text-white tracking-tight">
                                    Check your mail
                                </CardTitle>
                                <CardDescription className="text-slate-500 dark:text-slate-400 text-lg mt-3 max-w-[280px] leading-relaxed">
                                    We've sent a secure setup link to your inbox.
                                </CardDescription>
                            </CardHeader>

                            <CardContent className="px-10 pb-10 text-center">
                                <p className="text-slate-600 dark:text-slate-400 font-medium">
                                    If an account with that email exists, you'll find a link to finalize your setup or reset your password.
                                </p>
                                <div className="mt-8 p-4 bg-blue-50/50 dark:bg-blue-900/20 rounded-2xl border border-blue-100 dark:border-blue-900/30">
                                    <p className="text-sm text-blue-700 dark:text-blue-400 font-semibold tracking-wide flex items-center justify-center gap-2">
                                        <span className="w-2 h-2 bg-blue-500 rounded-full animate-pulse" />
                                        Didn't receive it? Check your spam folder.
                                    </p>
                                </div>
                            </CardContent>

                            <CardFooter className="px-10 pb-12 flex flex-col gap-4">
                                <Button
                                    onClick={() => navigate('/login')}
                                    className="w-full h-14 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-900 dark:text-white border-2 border-slate-200 dark:border-slate-800 rounded-2xl font-bold transition-all flex items-center justify-center gap-2 group"
                                >
                                    <ArrowLeft className="w-5 h-5 group-hover:-translate-x-1 transition-transform" />
                                    Back to Login
                                </Button>

                                <div className="flex justify-center items-center gap-3">
                                    <StaticLogo size="sm" />
                                    <span className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400">
                                        SmileScribe Security
                                    </span>
                                </div>
                            </CardFooter>
                        </Card>
                    </motion.div>
                </div>
            </div>
        </PageTransition>
    );
}

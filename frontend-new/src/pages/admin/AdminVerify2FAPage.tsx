import { motion, AnimatePresence } from 'framer-motion';
import { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { ShieldCheck, Key, RefreshCcw, Ticket, ArrowLeft, Loader2, ShieldAlert } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
    Card,
    CardHeader,
    CardTitle,
    CardDescription,
    CardContent,
    CardFooter,
} from '@/components/ui/card';
import { FormItem, FormLabel, FormControl } from '@/components/ui/form';
import { StaticLogo } from '@/components/shared/AnimatedLogo';
import { PageTransition } from '@/components/shared/PageTransition';
import { toast } from 'react-toastify';
import { authApi } from '@/lib/api/auth';
import { useAuthStore } from '@/lib/store/authStore';

export function AdminVerify2FAPage() {
    const navigate = useNavigate();
    const location = useLocation();
    const login = useAuthStore((state) => state.login);

    const { email, password } = location.state || {};

    const [otp, setOtp] = useState('');
    const [backupCode, setBackupCode] = useState('');
    const [showBackup, setShowBackup] = useState(false);
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState('');

    useEffect(() => {
        if (!email || !password) {
            toast.error('Authentication session expired.');
            navigate('/admin/login');
        }
    }, [email, password, navigate]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setIsLoading(true);
        setError('');

        try {
            const payload: any = { email, password };
            if (showBackup) {
                if (!backupCode) throw new Error('Please enter a backup code.');
                payload.backup_code = backupCode;
            } else {
                if (!otp) throw new Error('Please enter your 6-digit code.');
                payload.otp = otp;
            }

            const response = await authApi.adminLogin(payload);
            const { access, refresh } = response.data;
            login(access, refresh);
            toast.success('Admin authorization granted.');
            navigate('/admin/analytics');
        } catch (err: any) {
            const message = err.response?.data?.error || err.response?.data?.detail || err.message || 'Verification failed.';
            setError(message);
            toast.error(message);
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <PageTransition>
            <div className="relative min-h-screen w-full flex items-center justify-center overflow-hidden bg-slate-900">
                <div className="absolute inset-0 opacity-20 pointer-events-none"
                    style={{ backgroundImage: 'radial-gradient(#1e293b 1px, transparent 1px)', backgroundSize: '40px 40px' }} />

                <div className="absolute top-[-10%] left-[-10%] w-[50%] h-[50%] bg-blue-600/10 rounded-full blur-[120px] pointer-events-none" />
                <div className="absolute bottom-[-10%] right-[-10%] w-[50%] h-[50%] bg-indigo-600/10 rounded-full blur-[120px] pointer-events-none" />

                <div className="relative z-10 w-full max-w-md px-4">
                    <motion.div
                        initial={{ opacity: 0, scale: 0.95 }}
                        animate={{ opacity: 1, scale: 1 }}
                    >
                        <Card className="bg-slate-900/60 backdrop-blur-3xl border-slate-800 shadow-2xl rounded-[2.5rem] overflow-hidden">
                            <div className="absolute top-0 left-0 w-full h-1.5 bg-gradient-to-r from-blue-600 to-indigo-600" />

                            <CardHeader className="pt-10 px-8 text-center">
                                <div className="flex justify-center mb-6">
                                    <div className="w-16 h-16 bg-blue-600/20 rounded-2xl border border-blue-500/30 flex items-center justify-center">
                                        <ShieldCheck className="w-8 h-8 text-blue-500" />
                                    </div>
                                </div>
                                <CardTitle className="text-2xl font-black text-white tracking-tight">
                                    Second Factor Auth
                                </CardTitle>
                                <CardDescription className="text-slate-500 font-medium">
                                    Verifying identity for <span className="text-slate-300 font-bold">{email}</span>
                                </CardDescription>
                            </CardHeader>

                            <CardContent className="px-8 pb-8">
                                {error && (
                                    <motion.div
                                        initial={{ opacity: 0, y: -10 }}
                                        animate={{ opacity: 1, y: 0 }}
                                        className="mb-6 p-4 bg-rose-500/10 border border-rose-500/30 rounded-2xl flex gap-3 items-center text-rose-400 text-sm font-bold"
                                    >
                                        <ShieldAlert className="w-5 h-5 shrink-0" />
                                        {error}
                                    </motion.div>
                                )}

                                <form onSubmit={handleSubmit} className="space-y-6">
                                    <AnimatePresence mode="wait">
                                        {!showBackup ? (
                                            <motion.div
                                                key="otp"
                                                initial={{ opacity: 0, x: -20 }}
                                                animate={{ opacity: 1, x: 0 }}
                                                exit={{ opacity: 0, x: 20 }}
                                            >
                                                <FormItem id="otp">
                                                    <FormLabel className="text-slate-400 font-black uppercase tracking-widest text-[10px] mb-2 block">Authenticator Code</FormLabel>
                                                    <div className="relative group">
                                                        <Key className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-600 group-focus-within:text-blue-500 transition-colors" />
                                                        <FormControl>
                                                            <Input
                                                                value={otp}
                                                                onChange={(e) => setOtp(e.target.value)}
                                                                placeholder="000 000"
                                                                className="h-14 pl-12 bg-slate-800/50 border-slate-700 text-white text-center text-2xl font-black tracking-[0.2em] placeholder:text-slate-700 rounded-2xl focus:ring-4 focus:ring-blue-500/10 focus:border-blue-500"
                                                                maxLength={6}
                                                            />
                                                        </FormControl>
                                                    </div>
                                                    <p className="mt-2 text-[10px] text-slate-500 font-medium">Enter the 6-digit code from your app.</p>
                                                </FormItem>
                                            </motion.div>
                                        ) : (
                                            <motion.div
                                                key="backup"
                                                initial={{ opacity: 0, x: 20 }}
                                                animate={{ opacity: 1, x: 0 }}
                                                exit={{ opacity: 0, x: -20 }}
                                            >
                                                <FormItem id="backup">
                                                    <FormLabel className="text-slate-400 font-black uppercase tracking-widest text-[10px] mb-2 block">Backup Recovery Code</FormLabel>
                                                    <div className="relative group">
                                                        <Ticket className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-600 group-focus-within:text-blue-500 transition-colors" />
                                                        <FormControl>
                                                            <Input
                                                                value={backupCode}
                                                                onChange={(e) => setBackupCode(e.target.value)}
                                                                placeholder="XXXX-XXXX"
                                                                className="h-14 pl-12 bg-slate-800/50 border-slate-700 text-white font-mono text-center tracking-widest rounded-2xl focus:ring-4 focus:ring-blue-500/10 focus:border-blue-500"
                                                            />
                                                        </FormControl>
                                                    </div>
                                                    <p className="mt-2 text-[10px] text-slate-500 font-medium tracking-tight">Use this only if you lost access to your device.</p>
                                                </FormItem>
                                            </motion.div>
                                        )}
                                    </AnimatePresence>

                                    <Button
                                        type="submit"
                                        disabled={isLoading}
                                        className="w-full h-16 bg-blue-600 hover:bg-blue-500 text-white text-lg font-black rounded-2xl shadow-xl transition-all active:scale-[0.98]"
                                    >
                                        {isLoading ? <Loader2 className="w-6 h-6 animate-spin" /> : 'Authorize Terminal'}
                                    </Button>
                                </form>

                                <div className="mt-6 flex items-center justify-between">
                                    <button
                                        onClick={() => navigate('/admin/login')}
                                        className="text-xs font-bold text-slate-500 hover:text-white flex items-center gap-2 transition-colors"
                                    >
                                        <ArrowLeft className="w-3.5 h-3.5" />
                                        Back to Login
                                    </button>
                                    <button
                                        onClick={() => {
                                            setShowBackup(!showBackup);
                                            setError('');
                                        }}
                                        className="text-xs font-bold text-blue-500 hover:text-blue-400 flex items-center gap-2 transition-colors"
                                    >
                                        <RefreshCcw className="w-3.5 h-3.5 text-blue-600" />
                                        {showBackup ? 'Use Authenticator' : 'Use Backup Code'}
                                    </button>
                                </div>
                            </CardContent>

                            <CardFooter className="px-8 pb-10 pt-0 flex justify-center">
                                <div className="flex items-center gap-3">
                                    <StaticLogo size="sm" />
                                    <span className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-600">Secure Core Access</span>
                                </div>
                            </CardFooter>
                        </Card>
                    </motion.div>
                </div>
            </div>
        </PageTransition>
    );
}

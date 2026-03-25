import { motion, AnimatePresence } from 'framer-motion';
import { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import {
    Eye,
    EyeOff,
    CheckCircle2,
    XCircle,
    Lock,
    ShieldCheck,
    Loader2,
    Check,
    ShieldAlert
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
    Card,
    CardHeader,
    CardTitle,
    CardDescription,
    CardContent,
    CardFooter
} from '@/components/ui/card';
import { FormItem, FormLabel, FormControl } from '@/components/ui/form';
import { StaticLogo } from '@/components/shared/AnimatedLogo';
import { PageTransition } from '@/components/shared/PageTransition';
import { toast } from 'react-toastify';
import { cn } from '@/lib/utils/cn';
import { authApi } from '@/lib/api/auth';

const setupSchema = z.object({
    password: z.string()
        .min(8, 'Password must be at least 8 characters')
        .regex(/[a-z]/, 'Must contain at least one lowercase letter')
        .regex(/[A-Z]/, 'Must contain at least one uppercase letter')
        .regex(/\d/, 'Must contain at least one number'),
    confirmPassword: z.string()
}).refine((data) => data.password === data.confirmPassword, {
    message: "Passwords don't match",
    path: ["confirmPassword"],
});

type SetupFormValues = z.infer<typeof setupSchema>;

export function PasswordSetupPage() {
    const navigate = useNavigate();
    const [searchParams] = useSearchParams();
    const token = searchParams.get('token');

    const [isValidating, setIsValidating] = useState(true);
    const [tokenValid, setTokenValid] = useState<boolean | null>(null);
    const [userInfo, setUserInfo] = useState<any>(null);
    const [error, setError] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [showConfirmPassword, setShowConfirmPassword] = useState(false);
    const [isSubmitting, setIsSubmitting] = useState(false);

    const {
        register,
        handleSubmit,
        watch,
        formState: { errors },
    } = useForm<SetupFormValues>({
        resolver: zodResolver(setupSchema),
        mode: 'onChange'
    });

    const password = watch('password', '');
    const confirmPassword = watch('confirmPassword', '');

    useEffect(() => {
        if (!token) {
            setTokenValid(false);
            setError('Missing setup token.');
            setIsValidating(false);
            return;
        }

        const validate = async () => {
            try {
                const response = await authApi.validateSetupToken(token);
                if (response.data.valid) {
                    setTokenValid(true);
                    setUserInfo(response.data.user);
                } else {
                    setTokenValid(false);
                    setError(response.data.message || 'Token is invalid or expired.');
                }
            } catch (err) {
                setTokenValid(false);
                setError('Failed to validate token.');
            } finally {
                setIsValidating(false);
            }
        };

        validate();
    }, [token]);

    const onSubmit = async (data: SetupFormValues) => {
        setIsSubmitting(true);
        try {
            const resp = await authApi.setupPassword({
                token,
                password: data.password,
                confirm_password: data.confirmPassword
            });

            if (resp.data.success) {
                toast.success('Password setup complete!');
                if (userInfo?.login_url) {
                    window.location.href = userInfo.login_url;
                } else {
                    navigate('/login');
                }
            } else {
                setError(resp.data.message || 'Failed to setup password.');
            }
        } catch (err: any) {
            setError(err.response?.data?.message || 'An error occurred.');
        } finally {
            setIsSubmitting(false);
        }
    };

    const getStrength = () => {
        if (!password) return 0;
        let s = 0;
        if (password.length >= 8) s++;
        if (/[a-z]/.test(password)) s++;
        if (/[A-Z]/.test(password)) s++;
        if (/\d/.test(password)) s++;
        if (/[^A-Za-z0-9]/.test(password)) s++;
        return s;
    };

    const strength = getStrength();
    const strengthColor = strength <= 2 ? 'bg-rose-500' : strength <= 4 ? 'bg-amber-500' : 'bg-emerald-500';
    const strengthText = strength <= 2 ? 'Weak' : strength <= 4 ? 'Moderate' : 'Strong';

    if (isValidating) {
        return (
            <div className="min-h-screen w-full flex flex-col items-center justify-center bg-slate-50">
                <Loader2 className="w-12 h-12 text-blue-600 animate-spin mb-4" />
                <p className="text-slate-500 font-bold animate-pulse uppercase tracking-widest text-xs">Validating security token</p>
            </div>
        );
    }

    if (tokenValid === false) {
        return (
            <PageTransition>
                <div className="min-h-screen w-full flex items-center justify-center mesh-gradient px-4">
                    <Card className="w-full max-w-md glass p-10 text-center rounded-[2.5rem] shadow-2xl border-white/40">
                        <XCircle className="w-16 h-16 text-rose-500 mx-auto mb-6" />
                        <CardTitle className="text-2xl font-black mb-4">Invalid Link</CardTitle>
                        <CardDescription className="text-slate-600 text-lg mb-8 leading-relaxed">
                            {error}
                        </CardDescription>
                        <Button onClick={() => navigate('/login')} className="w-full h-12 bg-slate-900 rounded-xl font-bold">
                            Return to Login
                        </Button>
                    </Card>
                </div>
            </PageTransition>
        );
    }

    return (
        <PageTransition>
            <div className="relative min-h-screen w-full flex items-center justify-center overflow-hidden mesh-gradient py-12 px-4">
                <div className="absolute top-[-10%] left-[-10%] w-[50%] h-[50%] bg-blue-400/20 rounded-full blur-[120px] pointer-events-none" />
                <div className="absolute bottom-[-10%] right-[-10%] w-[50%] h-[50%] bg-emerald-400/20 rounded-full blur-[120px] pointer-events-none" />

                <div className="relative z-10 w-full max-w-lg">
                    <motion.div
                        initial={{ opacity: 0, scale: 0.95 }}
                        animate={{ opacity: 1, scale: 1 }}
                        transition={{ duration: 0.5 }}
                    >
                        <Card className="glass border-white/40 dark:border-white/5 shadow-2xl rounded-[3rem] overflow-hidden group">
                            <div className="absolute top-0 left-0 w-full h-2 bg-gradient-to-r from-blue-600 via-indigo-600 to-emerald-500" />

                            <CardHeader className="pt-12 px-10 text-center sm:text-left">
                                <div className="flex flex-col sm:flex-row items-center gap-6 mb-8">
                                    <div className="p-4 bg-white dark:bg-slate-800 rounded-3xl shadow-xl border border-white dark:border-white/10">
                                        <StaticLogo size="md" />
                                    </div>
                                    <div className="flex-1">
                                        <p className="text-blue-600 font-black text-xs uppercase tracking-widest mb-1">Account Activation</p>
                                        <CardTitle className="text-3xl font-black text-slate-900 dark:text-white tracking-tight">
                                            Security Setup
                                        </CardTitle>
                                    </div>
                                </div>

                                <div className="p-5 bg-blue-50/50 dark:bg-blue-900/20 rounded-2xl border border-blue-100 dark:border-blue-900/30 flex items-center gap-4">
                                    <div className="w-12 h-12 bg-blue-600 rounded-xl flex items-center justify-center shrink-0 shadow-lg shadow-blue-200">
                                        <ShieldCheck className="w-6 h-6 text-white" />
                                    </div>
                                    <div className="text-left">
                                        <p className="text-sm font-bold text-slate-900 dark:text-white leading-none mb-1">Welcome, {userInfo?.full_name || 'Doctor'}</p>
                                        <p className="text-xs text-slate-500 font-medium tracking-tight">Set a password to secure your clinical portal.</p>
                                    </div>
                                </div>
                            </CardHeader>

                            <CardContent className="px-10 py-8">
                                {error && (
                                    <div className="mb-6 p-4 bg-rose-50 border border-rose-200 rounded-2xl flex items-center gap-3 text-rose-600 text-sm font-bold">
                                        <ShieldAlert className="w-5 h-5 shrink-0" />
                                        {error}
                                    </div>
                                )}

                                <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
                                    <FormItem id="password">
                                        <FormLabel className="text-slate-700 dark:text-slate-300 font-bold mb-2 block">Create Password</FormLabel>
                                        <div className="relative group">
                                            <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400 group-focus-within:text-blue-500 transition-colors" />
                                            <FormControl>
                                                <Input
                                                    {...register('password')}
                                                    type={showPassword ? 'text' : 'password'}
                                                    placeholder="••••••••"
                                                    className={cn(
                                                        "h-14 pl-12 pr-12 bg-white/50 dark:bg-slate-900/50 border-slate-200 dark:border-slate-800 rounded-2xl transition-all focus:ring-4 focus:ring-blue-500/10 focus:border-blue-500 font-medium",
                                                        errors.password && "border-rose-400 focus:ring-rose-500/10"
                                                    )}
                                                />
                                            </FormControl>
                                            <button
                                                type="button"
                                                onClick={() => setShowPassword(!showPassword)}
                                                className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 hover:text-blue-600 transition-colors"
                                            >
                                                {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                                            </button>
                                        </div>

                                        {/* Strength Indicator */}
                                        <AnimatePresence>
                                            {password && (
                                                <motion.div
                                                    initial={{ opacity: 0, height: 0 }}
                                                    animate={{ opacity: 1, height: 'auto' }}
                                                    exit={{ opacity: 0, height: 0 }}
                                                    className="mt-3 space-y-3"
                                                >
                                                    <div className="flex items-center justify-between">
                                                        <span className="text-[10px] uppercase font-black tracking-widest text-slate-400">Security Strength</span>
                                                        <span className={cn("text-[10px] uppercase font-black tracking-widest px-2 py-0.5 rounded-full text-white", strengthColor)}>
                                                            {strengthText}
                                                        </span>
                                                    </div>
                                                    <div className="flex gap-1.5">
                                                        {[1, 2, 3, 4, 5].map((level) => (
                                                            <div
                                                                key={level}
                                                                className={cn(
                                                                    "h-1.5 flex-1 rounded-full transition-all duration-500",
                                                                    strength >= level ? strengthColor : "bg-slate-100 dark:bg-slate-800"
                                                                )}
                                                            />
                                                        ))}
                                                    </div>
                                                </motion.div>
                                            )}
                                        </AnimatePresence>
                                        {errors.password && <p className="text-rose-500 text-xs mt-2 font-bold ml-1">{errors.password.message}</p>}
                                    </FormItem>

                                    <FormItem id="confirmPassword">
                                        <FormLabel className="text-slate-700 dark:text-slate-300 font-bold mb-2 block">Confirm Password</FormLabel>
                                        <div className="relative group">
                                            <FormControl>
                                                <Input
                                                    {...register('confirmPassword')}
                                                    type={showConfirmPassword ? 'text' : 'password'}
                                                    placeholder="••••••••"
                                                    className={cn(
                                                        "h-14 pl-5 pr-12 bg-white/50 dark:bg-slate-900/50 border-slate-200 dark:border-slate-800 rounded-2xl transition-all focus:ring-4 focus:ring-blue-500/10 focus:border-blue-500 font-medium",
                                                        errors.confirmPassword && "border-rose-400 focus:ring-rose-500/10"
                                                    )}
                                                />
                                            </FormControl>
                                            <button
                                                type="button"
                                                onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                                                className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 hover:text-blue-600 transition-colors"
                                            >
                                                {showConfirmPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                                            </button>
                                        </div>
                                        {confirmPassword && password === confirmPassword && (
                                            <div className="mt-2 flex items-center gap-1.5 text-emerald-600 text-[10px] font-black uppercase tracking-widest px-1">
                                                <Check className="w-3.5 h-3.5" />
                                                Credentials synchronized
                                            </div>
                                        )}
                                        {errors.confirmPassword && <p className="text-rose-500 text-xs mt-2 font-bold ml-1">{errors.confirmPassword.message}</p>}
                                    </FormItem>

                                    <Button
                                        type="submit"
                                        disabled={isSubmitting || !password || !confirmPassword}
                                        className="w-full h-16 bg-slate-900 hover:bg-black text-white rounded-[1.25rem] font-black text-lg shadow-2xl transition-all active:scale-[0.98] disabled:opacity-40 group"
                                    >
                                        {isSubmitting ? (
                                            <Loader2 className="w-6 h-6 animate-spin" />
                                        ) : (
                                            <>
                                                Verify & Activate Account
                                                <CheckCircle2 className="w-5 h-5 ml-2 text-emerald-400" />
                                            </>
                                        )}
                                    </Button>
                                </form>
                            </CardContent>

                            <CardFooter className="px-10 pb-12 pt-0 flex flex-col items-center">
                                <div className="flex items-center gap-8 text-slate-400">
                                    <div className="flex items-center gap-1.5">
                                        <div className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                                        <span className="text-[10px] font-black uppercase tracking-widest leading-none pt-0.5">TLS 1.3 Certified</span>
                                    </div>
                                    <div className="flex items-center gap-1.5">
                                        <div className="w-1.5 h-1.5 rounded-full bg-blue-500" />
                                        <span className="text-[10px] font-black uppercase tracking-widest leading-none pt-0.5">AES-256 Encrypted</span>
                                    </div>
                                </div>
                            </CardFooter>
                        </Card>
                    </motion.div>
                </div>
            </div>
        </PageTransition>
    );
}

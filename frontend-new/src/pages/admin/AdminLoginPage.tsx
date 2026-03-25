import { motion } from 'framer-motion';
import { useState, useEffect, useRef } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { ArrowRight, ShieldCheck, Mail, Lock, Eye, EyeOff, AlertTriangle } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import ReCAPTCHA from 'react-google-recaptcha';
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
import { cn } from '@/lib/utils/cn';
import { authApi } from '@/lib/api/auth';
import { useAuthStore } from '@/lib/store/authStore';

const adminLoginSchema = z.object({
    email: z.string().email('Please enter a valid email address'),
    password: z.string().min(1, 'Password is required'),
});

type AdminLoginFormValues = z.infer<typeof adminLoginSchema>;

export function AdminLoginPage() {
    const navigate = useNavigate();
    const login = useAuthStore((state) => state.login);
    const captchaRef = useRef<ReCAPTCHA>(null);

    const [isLoading, setIsLoading] = useState(false);
    const [showPassword, setShowPassword] = useState(false);
    const [error, setError] = useState('');
    const [retryAfter, setRetryAfter] = useState(0);
    const [captchaRequired, setCaptchaRequired] = useState(false);
    const [recaptchaToken, setRecaptchaToken] = useState<string | null>(null);
    const [recaptchaSiteKey, setRecaptchaSiteKey] = useState<string | null>(null);

    const {
        register,
        handleSubmit,
        formState: { errors },
    } = useForm<AdminLoginFormValues>({
        resolver: zodResolver(adminLoginSchema),
    });

    useEffect(() => {
        authApi.getCsrf().catch(() => { });
        authApi
            .getFrontendConfig()
            .then((res) => {
                if (res.data.recaptcha_site_key) {
                    setRecaptchaSiteKey(res.data.recaptcha_site_key);
                }
            })
            .catch((err) => console.error('Failed to load config', err));
    }, []);

    useEffect(() => {
        let timer: ReturnType<typeof setInterval>;
        if (retryAfter > 0) {
            timer = setInterval(() => {
                setRetryAfter((prev) => Math.max(0, prev - 1));
            }, 1000);
        }
        return () => clearInterval(timer);
    }, [retryAfter]);

    const onSubmit = async (data: AdminLoginFormValues) => {
        setIsLoading(true);
        setError('');

        if (captchaRequired && !recaptchaToken) {
            setError('Please complete the reCAPTCHA.');
            setIsLoading(false);
            return;
        }

        const payload: any = {
            email: data.email,
            password: data.password,
        };
        if (recaptchaToken) {
            payload.recaptcha_token = recaptchaToken;
        }

        try {
            const response = await authApi.adminLogin(payload);

            if (response.data.two_factor_required) {
                toast.info('Two-factor authentication required.');
                navigate('/admin/verify-2fa', {
                    state: {
                        email: data.email,
                        password: data.password,
                    },
                });
                return;
            }

            const { access, refresh } = response.data;
            login(access, refresh);
            toast.success('Admin login successful!');
            navigate('/admin/analytics');
        } catch (err: any) {
            const responseData = err.response?.data || {};
            const statusCode = err.response?.status;

            setRecaptchaToken(null);
            if (captchaRef.current) {
                captchaRef.current.reset();
            }

            if (statusCode === 429) {
                const waitTime = responseData.retry_after || 60;
                setRetryAfter(waitTime);
                setError(responseData.detail || `Rate limited. Please wait ${waitTime}s.`);
            } else if (responseData.error === 'captcha_required') {
                setCaptchaRequired(true);
                setError('Security verification required. Please complete the CAPTCHA.');
            } else {
                const message = responseData.error || responseData.detail || 'Invalid admin credentials.';
                setError(message);
                toast.error(message);
            }
        } finally {
            setIsLoading(false);
        }
    };

    const handleRecaptchaChange = (token: string | null) => {
        setRecaptchaToken(token);
        if (token) setError('');
    };

    return (
        <PageTransition>
            <div className="relative min-h-screen w-full flex items-center justify-center overflow-hidden bg-slate-900">
                {/* Dark Admin Background with subtle grid */}
                <div className="absolute inset-0 opacity-20 pointer-events-none"
                    style={{ backgroundImage: 'radial-gradient(#1e293b 1px, transparent 1px)', backgroundSize: '40px 40px' }} />

                {/* Glow Orbs */}
                <motion.div
                    animate={{ opacity: [0.3, 0.5, 0.3], scale: [1, 1.2, 1] }}
                    transition={{ duration: 8, repeat: Infinity }}
                    className="absolute top-1/4 left-1/4 w-[400px] h-[400px] bg-blue-600/20 rounded-full blur-[100px] pointer-events-none"
                />
                <motion.div
                    animate={{ opacity: [0.2, 0.4, 0.2], scale: [1, 1.1, 1] }}
                    transition={{ duration: 10, repeat: Infinity, delay: 1 }}
                    className="absolute bottom-1/4 right-1/4 w-[400px] h-[400px] bg-indigo-600/20 rounded-full blur-[100px] pointer-events-none"
                />

                <div className="relative z-10 w-full max-w-lg px-4">
                    <motion.div
                        initial={{ opacity: 0, y: 30 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.6 }}
                    >
                        <Card className="bg-slate-900/60 backdrop-blur-3xl border-slate-800 shadow-[0_32px_64px_-16px_rgba(0,0,0,0.5)] rounded-[3rem] overflow-hidden group">
                            <div className="absolute top-0 left-0 w-full h-2 bg-gradient-to-r from-slate-600 via-blue-600 to-slate-600" />

                            <CardHeader className="pt-12 px-10 text-center">
                                <div className="flex justify-center mb-8">
                                    <div className="p-4 bg-slate-800/80 rounded-3xl border border-slate-700 shadow-xl">
                                        <StaticLogo size="md" />
                                    </div>
                                </div>
                                <CardTitle className="text-3xl font-black text-white tracking-tight">
                                    Admin Terminal
                                </CardTitle>
                                <CardDescription className="text-slate-500 font-medium text-lg mt-2">
                                    System Administration & Management
                                </CardDescription>
                            </CardHeader>

                            <CardContent className="px-10 pb-10 pt-4">
                                {error && (
                                    <motion.div
                                        initial={{ opacity: 0, scale: 0.95 }}
                                        animate={{ opacity: 1, scale: 1 }}
                                        className="mb-8 p-4 bg-rose-500/10 border border-rose-500/50 rounded-2xl text-rose-400 text-sm font-bold flex gap-3 items-center"
                                    >
                                        <AlertTriangle className="w-5 h-5 shrink-0" />
                                        {error}
                                    </motion.div>
                                )}

                                <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
                                    <FormItem id="email">
                                        <FormLabel className="text-slate-400 font-black uppercase tracking-widest text-[10px] mb-2 block ml-1">Admin Identity</FormLabel>
                                        <div className="relative group">
                                            <Mail className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-600 group-focus-within:text-blue-500 transition-colors" />
                                            <FormControl>
                                                <Input
                                                    {...register('email')}
                                                    type="email"
                                                    placeholder="admin@smilescribe.ai"
                                                    className={cn(
                                                        "h-14 pl-12 bg-slate-800/50 border-slate-700 text-white placeholder:text-slate-600 rounded-2xl transition-all focus:ring-4 focus:ring-blue-500/10 focus:border-blue-500 font-medium",
                                                        errors.email && "border-rose-500 focus:ring-rose-500/10"
                                                    )}
                                                />
                                            </FormControl>
                                        </div>
                                        {errors.email && <p className="text-rose-500 text-[10px] font-bold mt-2 ml-1">{errors.email.message}</p>}
                                    </FormItem>

                                    <FormItem id="password">
                                        <FormLabel className="text-slate-400 font-black uppercase tracking-widest text-[10px] mb-2 block ml-1">Security Key</FormLabel>
                                        <div className="relative group">
                                            <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-600 group-focus-within:text-blue-500 transition-colors" />
                                            <FormControl>
                                                <Input
                                                    {...register('password')}
                                                    type={showPassword ? 'text' : 'password'}
                                                    placeholder="••••••••"
                                                    className={cn(
                                                        "h-14 pl-12 pr-12 bg-slate-800/50 border-slate-700 text-white placeholder:text-slate-600 rounded-2xl transition-all focus:ring-4 focus:ring-blue-500/10 focus:border-blue-500 font-medium",
                                                        errors.password && "border-rose-500 focus:ring-rose-500/10"
                                                    )}
                                                />
                                            </FormControl>
                                            <button
                                                type="button"
                                                onClick={() => setShowPassword(!showPassword)}
                                                className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-600 hover:text-white transition-colors"
                                            >
                                                {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                                            </button>
                                        </div>
                                        {errors.password && <p className="text-rose-500 text-[10px] font-bold mt-2 ml-1">{errors.password.message}</p>}
                                    </FormItem>

                                    {captchaRequired && recaptchaSiteKey && (
                                        <div className="flex justify-center p-2 bg-slate-800/30 rounded-2xl border border-slate-700/50">
                                            <ReCAPTCHA
                                                ref={captchaRef}
                                                sitekey={recaptchaSiteKey}
                                                onChange={handleRecaptchaChange}
                                                theme="dark"
                                            />
                                        </div>
                                    )}

                                    <Button
                                        type="submit"
                                        className="w-full h-16 bg-blue-600 hover:bg-blue-500 text-white text-lg font-black rounded-2xl shadow-2xl shadow-blue-900/40 transition-all active:scale-[0.98] group"
                                        disabled={isLoading || retryAfter > 0}
                                    >
                                        {isLoading ? (
                                            <div className="flex items-center gap-3">
                                                <div className="w-5 h-5 border-2 border-white/20 border-t-white rounded-full animate-spin" />
                                                Authorizing...
                                            </div>
                                        ) : retryAfter > 0 ? (
                                            `Terminal Locked (${retryAfter}s)`
                                        ) : (
                                            <div className="flex items-center gap-2">
                                                Initialize Session
                                                <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
                                            </div>
                                        )}
                                    </Button>
                                </form>
                            </CardContent>

                            <CardFooter className="px-10 pb-12 flex flex-col gap-6">
                                <div className="w-full h-px bg-slate-800" />
                                <div className="flex items-center justify-between text-slate-500">
                                    <div className="flex items-center gap-2">
                                        <ShieldCheck className="w-4 h-4 text-slate-600" />
                                        <span className="text-[10px] font-black uppercase tracking-widest pt-0.5">Secure Core V4</span>
                                    </div>
                                    <div className="flex items-center gap-2">
                                        <div className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-pulse" />
                                        <span className="text-[10px] font-black uppercase tracking-widest pt-0.5">Systems Online</span>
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

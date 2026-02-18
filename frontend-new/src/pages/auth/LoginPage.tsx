import { motion, AnimatePresence, type Variants } from 'framer-motion';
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
import { getTenantInfo } from '@/lib/utils/tenant';

const loginSchema = z.object({
  email: z.string().email('Please enter a valid email address'),
  password: z.string().min(1, 'Password is required'),
});

type LoginFormValues = z.infer<typeof loginSchema>;

const containerVariants: Variants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.1,
      delayChildren: 0.3,
    },
  },
};

const itemVariants: Variants = {
  hidden: { opacity: 0, y: 20 },
  visible: {
    opacity: 1,
    y: 0,
    transition: {
      duration: 0.5,
      ease: [0.22, 1, 0.36, 1],
    },
  },
};

export function LoginPage() {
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
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
  });

  useEffect(() => {
    // Initialize CSRF and fetch config
    authApi.getCsrf().catch(() => {});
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

  const onSubmit = async (data: LoginFormValues) => {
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
      const response = await authApi.login(payload);
      const { access, refresh } = response.data;
      login(access, refresh);
      toast.success('Login successful!');
      navigate('/dashboard');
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
        const message = responseData.detail || responseData.error || 'Invalid email or password.';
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
      <div className="relative min-h-screen w-full flex items-center justify-center overflow-hidden mesh-gradient">
        {/* Animated Orbs for Depth */}
        <motion.div
          animate={{
            scale: [1, 1.1, 1],
            rotate: [0, 5, 0],
          }}
          transition={{ duration: 10, repeat: Infinity, ease: 'easeInOut' }}
          className="absolute top-[-10%] left-[-10%] w-[50%] h-[50%] bg-blue-400/20 rounded-full blur-[120px] pointer-events-none"
        />
        <motion.div
          animate={{
            scale: [1, 1.2, 1],
            rotate: [0, -5, 0],
          }}
          transition={{ duration: 12, repeat: Infinity, ease: 'easeInOut' }}
          className="absolute bottom-[-10%] right-[-10%] w-[50%] h-[50%] bg-emerald-400/20 rounded-full blur-[120px] pointer-events-none"
        />

        <div className="relative z-10 w-full max-w-7xl px-4 grid lg:grid-cols-2 gap-12 items-center">
          {/* Left Column: Branding */}
          <motion.div
            initial={{ opacity: 0, x: -50 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.8, ease: 'easeOut' }}
            className="hidden lg:flex flex-col space-y-8"
          >
            <div className="flex items-center gap-4">
              <div
                className="p-3 bg-white/50 dark:bg-slate-800/50 backdrop-blur-md rounded-2xl shadow-lg border border-white/50 dark:border-white/10 cursor-pointer"
                onClick={() => navigate('/')}
              >
                <StaticLogo size="md" />
              </div>
              <div>
                <h1 className="text-4xl font-bold tracking-tight text-slate-900 dark:text-white">
                  SmileScribe <span className="text-blue-600">AI</span>
                </h1>
                <p className="text-slate-600 dark:text-slate-400 font-medium tracking-wide uppercase text-xs">
                  The Future of Dentistry
                </p>
              </div>
            </div>

            <div className="space-y-6">
              <h2 className="text-6xl font-extrabold text-slate-900 dark:text-white leading-[1.05] tracking-tight">
                Effortless clinical <br />
                <span className="bg-clip-text text-transparent bg-gradient-to-r from-blue-600 to-emerald-500">
                  documentation.
                </span>
              </h2>
              <p className="text-xl text-slate-600 dark:text-slate-400 max-w-md leading-relaxed">
                Focus on your patients while our AI handles the notes. Secure, HIPAA-compliant, and
                remarkably fast.
              </p>
            </div>

            <div className="flex items-center gap-8 pt-4">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-700 dark:text-slate-300">
                <div className="p-1.5 bg-emerald-100 dark:bg-emerald-900/30 rounded-lg">
                  <ShieldCheck className="w-5 h-5 text-emerald-600" />
                </div>
                HIPAA Compliant
              </div>
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-700 dark:text-slate-300">
                <div className="p-1.5 bg-blue-100 dark:bg-blue-900/30 rounded-lg">
                  <Lock className="w-5 h-5 text-blue-600" />
                </div>
                Enterprise Security
              </div>
            </div>
          </motion.div>

          {/* Right Column: Login Card */}
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.2 }}
            className="flex justify-center lg:justify-end"
          >
            <Card className="w-full max-w-md glass border-white/40 dark:border-white/5 shadow-2xl relative overflow-hidden group rounded-[2.5rem]">
              <div className="absolute top-0 left-0 w-full h-1.5 bg-gradient-to-r from-blue-600 to-emerald-500 opacity-50 group-hover:opacity-100 transition-opacity" />

              <CardHeader className="text-center sm:text-left pt-10 px-8">
                <div className="lg:hidden flex justify-center mb-8">
                  <div
                    className="p-3 bg-white/50 dark:bg-slate-800/50 backdrop-blur-md rounded-2xl shadow-lg border border-white/50"
                    onClick={() => navigate('/')}
                  >
                    <StaticLogo size="md" />
                  </div>
                </div>
                <CardTitle className="text-3xl font-bold text-slate-900 dark:text-white tracking-tight">
                  Welcome back
                </CardTitle>
                <CardDescription className="text-slate-500 dark:text-slate-400 text-base mt-2">
                  Enter your credentials to access your clinical portal.
                </CardDescription>
              </CardHeader>

              <CardContent className="px-8 pb-8 pt-4">
                {error && (
                  <motion.div
                    initial={{ opacity: 0, y: -10 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="mb-6 p-4 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 rounded-2xl text-red-600 dark:text-red-400 text-sm font-medium flex gap-3 items-center"
                  >
                    <AlertTriangle className="w-5 h-5 shrink-0" />
                    {error}
                  </motion.div>
                )}

                <motion.form
                  variants={containerVariants}
                  initial="hidden"
                  animate="visible"
                  onSubmit={handleSubmit(onSubmit)}
                  className="space-y-6"
                >
                  <motion.div variants={itemVariants}>
                    <FormItem id="email">
                      <FormLabel className="text-slate-700 dark:text-slate-300 font-semibold mb-2 block">
                        Work Email
                      </FormLabel>
                      <div className="relative group/input">
                        <Mail className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400 group-focus-within/input:text-blue-500 transition-colors" />
                        <FormControl>
                          <Input
                            {...register('email')}
                            type="email"
                            placeholder="name@clinic.com"
                            className={cn(
                              'h-12 pl-12 bg-white/60 dark:bg-slate-900/60 border-slate-200 dark:border-slate-800 rounded-xl transition-all focus:ring-4 focus:ring-blue-500/10 focus:border-blue-500',
                              errors.email && 'border-red-400 focus:ring-red-500/10'
                            )}
                          />
                        </FormControl>
                      </div>
                      <AnimatePresence mode="wait">
                        {errors.email && (
                          <motion.p
                            initial={{ opacity: 0, height: 0 }}
                            animate={{ opacity: 1, height: 'auto' }}
                            exit={{ opacity: 0, height: 0 }}
                            className="text-red-500 text-xs mt-1.5 font-medium ml-1"
                          >
                            {errors.email.message}
                          </motion.p>
                        )}
                      </AnimatePresence>
                    </FormItem>
                  </motion.div>

                  <motion.div variants={itemVariants}>
                    <FormItem id="password">
                      <div className="flex items-center justify-between mb-2">
                        <FormLabel className="text-slate-700 dark:text-slate-300 font-semibold">
                          Password
                        </FormLabel>
                        <button
                          type="button"
                          onClick={() => navigate('/forgot-password')}
                          className="text-xs font-bold text-blue-600 hover:text-blue-500 transition-colors"
                        >
                          Forgot?
                        </button>
                      </div>
                      <div className="relative group/input">
                        <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400 group-focus-within/input:text-blue-500 transition-colors" />
                        <FormControl>
                          <div className="relative">
                            <Input
                              {...register('password')}
                              type={showPassword ? 'text' : 'password'}
                              placeholder="••••••••"
                              className={cn(
                                'h-12 pl-12 pr-12 bg-white/60 dark:bg-slate-900/60 border-slate-200 dark:border-slate-800 rounded-xl transition-all focus:ring-4 focus:ring-blue-500/10 focus:border-blue-500',
                                errors.password && 'border-red-400 focus:ring-red-500/10'
                              )}
                            />
                            <button
                              type="button"
                              onClick={() => setShowPassword(!showPassword)}
                              className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition-colors"
                            >
                              {showPassword ? (
                                <EyeOff className="w-5 h-5" />
                              ) : (
                                <Eye className="w-5 h-5" />
                              )}
                            </button>
                          </div>
                        </FormControl>
                      </div>
                      <AnimatePresence mode="wait">
                        {errors.password && (
                          <motion.p
                            initial={{ opacity: 0, height: 0 }}
                            animate={{ opacity: 1, height: 'auto' }}
                            exit={{ opacity: 0, height: 0 }}
                            className="text-red-500 text-xs mt-1.5 font-medium ml-1"
                          >
                            {errors.password.message}
                          </motion.p>
                        )}
                      </AnimatePresence>
                    </FormItem>
                  </motion.div>

                  {captchaRequired && recaptchaSiteKey && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      className="flex justify-center py-2"
                    >
                      <ReCAPTCHA
                        ref={captchaRef}
                        sitekey={recaptchaSiteKey}
                        onChange={handleRecaptchaChange}
                        theme="light"
                      />
                    </motion.div>
                  )}

                  <motion.div variants={itemVariants}>
                    <Button
                      type="submit"
                      className="w-full h-14 bg-gradient-to-r from-blue-600 to-blue-700 hover:from-blue-700 hover:to-blue-800 text-white text-lg font-bold rounded-2xl shadow-[0_8px_20px_-4px_rgba(37,99,235,0.4)] transition-all active:scale-[0.98] group relative overflow-hidden"
                      disabled={isLoading || retryAfter > 0}
                    >
                      <AnimatePresence mode="wait">
                        {isLoading ? (
                          <motion.div
                            key="loading"
                            initial={{ opacity: 0, scale: 0.8 }}
                            animate={{ opacity: 1, scale: 1 }}
                            exit={{ opacity: 0, scale: 0.8 }}
                            className="flex items-center"
                          >
                            <div className="w-5 h-5 border-3 border-white/30 border-t-white rounded-full animate-spin mr-3" />
                            Verifying...
                          </motion.div>
                        ) : retryAfter > 0 ? (
                          <motion.div
                            key="retry"
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            className="flex items-center"
                          >
                            Retry in {retryAfter}s
                          </motion.div>
                        ) : (
                          <motion.div
                            key="text"
                            initial={{ opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                            className="flex items-center"
                          >
                            Sign In
                            <ArrowRight className="w-5 h-5 ml-2 group-hover:translate-x-1.5 transition-transform" />
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </Button>
                  </motion.div>
                </motion.form>
              </CardContent>

              <CardFooter className="pb-10 pt-0 px-8 flex flex-col space-y-6">
                <div className="relative w-full text-center">
                  <div className="absolute inset-0 flex items-center">
                    <span className="w-full border-t border-slate-100 dark:border-slate-800" />
                  </div>
                  <span className="relative bg-transparent px-4 text-xs font-semibold uppercase tracking-widest text-slate-400">
                    Secure Access
                  </span>
                </div>

                {!getTenantInfo().isTenant && (
                  <div className="w-full text-center text-sm">
                    <span className="text-slate-500 dark:text-slate-400 font-medium">
                      New to SmileScribe?{' '}
                    </span>
                    <button
                      onClick={() => navigate('/signup')}
                      className="font-bold text-blue-600 hover:text-blue-500 transition-colors"
                    >
                      Create free account
                    </button>
                  </div>
                )}
              </CardFooter>
            </Card>
          </motion.div>
        </div>
      </div>
    </PageTransition>
  );
}

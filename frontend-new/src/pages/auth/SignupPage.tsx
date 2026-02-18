import { motion, AnimatePresence, type Variants } from 'framer-motion';
import { useState } from 'react';
import { useForm, FormProvider } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import {
  ArrowRight,
  ArrowLeft,
  User,
  Mail,
  Lock,
  MapPin,
  Building2,
  Globe,
  Stethoscope,
  ChevronRight,
  ShieldCheck,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import PhoneInput from 'react-phone-number-input';
import 'react-phone-number-input/style.css';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardFooter } from '@/components/ui/card';
import { FormField, FormItem, FormLabel, FormControl, FormMessage } from '@/components/ui/form';
import { StaticLogo } from '@/components/shared/AnimatedLogo';
import { PageTransition } from '@/components/shared/PageTransition';
import { toast } from 'react-toastify';
import { cn } from '@/lib/utils/cn';
import { authApi } from '@/lib/api/auth';

const signupSchema = z
  .object({
    // Step 1: Personal
    fullName: z.string().min(2, 'Full name is required'),
    email: z.string().email('Invalid email address'),
    phone: z.string().min(10, 'Valid phone number is required'),
    address: z.string().min(5, 'Address is required'),
    password: z
      .string()
      .min(8, 'Password must be at least 8 characters')
      .regex(/\d/, 'Password must contain at least one digit'),
    passwordConfirm: z.string(),
    // Step 2: Clinic
    clinicName: z.string().min(2, 'Clinic name is required'),
    subdomain: z
      .string()
      .min(2, 'Subdomain is required')
      .regex(/^[a-z0-9-]+$/, 'Lower case letters, numbers and hyphens only'),
    ahpraNumber: z.string().min(5, 'AHPRA number is required'),
    country: z.string().min(2, 'Country is required'),
    salutation: z.string().optional(),
    dentistCategory: z.string().min(1, 'Category is required'),
  })
  .refine((data) => data.password === data.passwordConfirm, {
    message: "Passwords don't match",
    path: ['passwordConfirm'],
  });

type SignupFormValues = z.infer<typeof signupSchema>;

const stepVariants: Variants = {
  initial: (direction: number) => ({
    x: direction > 0 ? 50 : -50,
    opacity: 0,
  }),
  animate: {
    x: 0,
    opacity: 1,
    transition: {
      x: { type: 'spring', stiffness: 300, damping: 30 },
      opacity: { duration: 0.2 },
    },
  },
  exit: (direction: number) => ({
    x: direction > 0 ? -50 : 50,
    opacity: 0,
    transition: {
      x: { type: 'spring', stiffness: 300, damping: 30 },
      opacity: { duration: 0.2 },
    },
  }),
};

export default function SignupPage() {
  const [step, setStep] = useState(1);
  const [direction, setDirection] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const navigate = useNavigate();

  const methods = useForm<SignupFormValues>({
    resolver: zodResolver(signupSchema),
    defaultValues: {
      fullName: '',
      email: '',
      phone: '',
      address: '',
      password: '',
      passwordConfirm: '',
      clinicName: '',
      subdomain: '',
      ahpraNumber: '',
      country: 'Australia',
      salutation: '',
      dentistCategory: 'General Dentist',
    },
    mode: 'onBlur',
  });

  const { handleSubmit, trigger } = methods;

  const nextStep = async () => {
    const fieldsToValidate =
      step === 1 ? ['fullName', 'email', 'phone', 'address', 'password', 'passwordConfirm'] : [];

    // @ts-ignore
    const isValid = await trigger(fieldsToValidate);
    if (isValid) {
      setDirection(1);
      setStep(2);
    }
  };

  const prevStep = () => {
    setDirection(-1);
    setStep(1);
  };

  const onSubmit = async (data: SignupFormValues) => {
    setIsLoading(true);
    try {
      const response = await authApi.register({
        email: data.email,
        password: data.password,
        full_name: data.fullName,
        preferred_salutation: data.salutation || '',
        dentist_category: data.dentistCategory,
        home_address: data.address,
        mobile_phone_number: data.phone,
        clinic_name: data.clinicName,
        subdomain: data.subdomain,
        ahpra_registration_number: data.ahpraNumber,
        country: data.country,
      });

      toast.success('Account created successfully!');
      navigate('/verify-mobile', {
        state: {
          token: response.data.mobile_verification_token,
          mobileNumber: data.phone,
          loginUrl: response.data.login_url,
          userId: response.data.user_id,
        },
      });
    } catch (error: any) {
      console.error('Registration error:', error);
      const detail =
        error.response?.data?.detail || 'Registration failed. Please check your details.';
      toast.error(detail);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <PageTransition>
      <div className="relative min-h-screen w-full flex items-center justify-center overflow-hidden mesh-gradient py-12">
        {/* Animated Background Elements */}
        <div className="absolute top-[-5%] right-[-5%] w-[40%] h-[40%] bg-blue-400/10 rounded-full blur-[100px] animate-pulse-slow" />
        <div className="absolute bottom-[-5%] left-[-5%] w-[40%] h-[40%] bg-emerald-400/10 rounded-full blur-[100px] animate-pulse-slow" />

        <div className="relative z-10 w-full max-w-4xl px-4 flex flex-col items-center">
          {/* Logo & Header */}
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            className="flex flex-col items-center mb-10 text-center"
          >
            <div className="p-3 bg-white/50 dark:bg-slate-800/50 backdrop-blur-md rounded-2xl shadow-lg border border-white/50 dark:border-white/10 mb-4 inline-flex">
              <StaticLogo size="sm" />
            </div>
            <h1 className="text-3xl font-bold text-slate-900 dark:text-white mb-2">
              Join SmileScribe
            </h1>
            <p className="text-slate-600 dark:text-slate-400 max-w-sm">
              Experience the future of clinical documentation today.
            </p>
          </motion.div>

          <Card className="w-full glass border-white/40 dark:border-white/5 shadow-2xl overflow-hidden rounded-[2.5rem]">
            {/* Step Indicator */}
            <div className="flex w-full">
              <div
                className={cn(
                  'flex-1 h-1.5 transition-colors duration-500',
                  step >= 1 ? 'bg-blue-600' : 'bg-slate-200 dark:bg-slate-800'
                )}
              />
              <div
                className={cn(
                  'flex-1 h-1.5 transition-colors duration-500',
                  step >= 2 ? 'bg-blue-600' : 'bg-slate-200 dark:bg-slate-800'
                )}
              />
            </div>

            <CardContent className="p-8 sm:p-12">
              <FormProvider {...methods}>
                <form onSubmit={handleSubmit(onSubmit)}>
                  <AnimatePresence mode="wait" custom={direction}>
                    {step === 1 ? (
                      <motion.div
                        key="step1"
                        custom={direction}
                        variants={stepVariants}
                        initial="initial"
                        animate="animate"
                        exit="exit"
                        className="space-y-6"
                      >
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                          <FormField
                            control={methods.control}
                            name="fullName"
                            render={({ field }: any) => (
                              <FormItem>
                                <FormLabel>Full Name</FormLabel>
                                <div className="relative">
                                  <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                                  <FormControl>
                                    <Input
                                      className="pl-10"
                                      placeholder="Dr. John Doe"
                                      {...field}
                                    />
                                  </FormControl>
                                </div>
                                <FormMessage />
                              </FormItem>
                            )}
                          />
                          <FormField
                            control={methods.control}
                            name="email"
                            render={({ field }: any) => (
                              <FormItem>
                                <FormLabel>Work Email</FormLabel>
                                <div className="relative">
                                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                                  <FormControl>
                                    <Input
                                      className="pl-10"
                                      type="email"
                                      placeholder="john@smileclinic.com"
                                      {...field}
                                    />
                                  </FormControl>
                                </div>
                                <FormMessage />
                              </FormItem>
                            )}
                          />
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                          <FormField
                            control={methods.control}
                            name="phone"
                            render={({ field }: any) => (
                              <FormItem>
                                <FormLabel>Mobile Number</FormLabel>
                                <FormControl>
                                  <PhoneInput
                                    international
                                    defaultCountry="AU"
                                    className="flex h-10 w-full rounded-md border border-input bg-background/50 px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                                    value={field.value}
                                    onChange={field.onChange}
                                  />
                                </FormControl>
                                <FormMessage />
                              </FormItem>
                            )}
                          />
                          <FormField
                            control={methods.control}
                            name="address"
                            render={({ field }: any) => (
                              <FormItem>
                                <FormLabel>Home Address</FormLabel>
                                <div className="relative">
                                  <MapPin className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                                  <FormControl>
                                    <Input
                                      className="pl-10"
                                      placeholder="123 Dental St, Sydney"
                                      {...field}
                                    />
                                  </FormControl>
                                </div>
                                <FormMessage />
                              </FormItem>
                            )}
                          />
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                          <FormField
                            control={methods.control}
                            name="password"
                            render={({ field }: any) => (
                              <FormItem>
                                <FormLabel>Password</FormLabel>
                                <div className="relative">
                                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                                  <FormControl>
                                    <Input
                                      className="pl-10"
                                      type="password"
                                      placeholder="••••••••"
                                      {...field}
                                    />
                                  </FormControl>
                                </div>
                                <FormMessage />
                              </FormItem>
                            )}
                          />
                          <FormField
                            control={methods.control}
                            name="passwordConfirm"
                            render={({ field }: any) => (
                              <FormItem>
                                <FormLabel>Confirm Password</FormLabel>
                                <div className="relative">
                                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                                  <FormControl>
                                    <Input
                                      className="pl-10"
                                      type="password"
                                      placeholder="••••••••"
                                      {...field}
                                    />
                                  </FormControl>
                                </div>
                                <FormMessage />
                              </FormItem>
                            )}
                          />
                        </div>

                        <div className="flex justify-end pt-4">
                          <Button
                            type="button"
                            onClick={nextStep}
                            className="bg-blue-600 hover:bg-blue-700 text-white font-bold h-12 px-8 rounded-xl shadow-lg ring-offset-background transition-all hover:scale-[1.02] active:scale-[0.98]"
                          >
                            Next: Clinic Details
                            <ChevronRight className="w-5 h-5 ml-2" />
                          </Button>
                        </div>
                      </motion.div>
                    ) : (
                      <motion.div
                        key="step2"
                        custom={direction}
                        variants={stepVariants}
                        initial="initial"
                        animate="animate"
                        exit="exit"
                        className="space-y-6"
                      >
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                          <FormField
                            control={methods.control}
                            name="clinicName"
                            render={({ field }: any) => (
                              <FormItem>
                                <FormLabel>Clinic Name</FormLabel>
                                <div className="relative">
                                  <Building2 className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                                  <FormControl>
                                    <Input
                                      className="pl-10"
                                      placeholder="Bright Smiles Dental"
                                      {...field}
                                    />
                                  </FormControl>
                                </div>
                                <FormMessage />
                              </FormItem>
                            )}
                          />
                          <FormField
                            control={methods.control}
                            name="subdomain"
                            render={({ field }: any) => (
                              <FormItem>
                                <FormLabel>Clinic Subdomain</FormLabel>
                                <div className="flex mt-1 rounded-md shadow-sm">
                                  <span className="inline-flex items-center px-3 rounded-l-xl border border-r-0 border-input bg-slate-50 dark:bg-slate-900/50 text-slate-500 text-sm">
                                    https://
                                  </span>
                                  <FormControl>
                                    <Input
                                      className="rounded-l-none"
                                      placeholder="bright-smiles"
                                      {...field}
                                    />
                                  </FormControl>
                                </div>
                                <FormMessage />
                              </FormItem>
                            )}
                          />
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                          <FormField
                            control={methods.control}
                            name="ahpraNumber"
                            render={({ field }: any) => (
                              <FormItem>
                                <FormLabel>AHPRA Number</FormLabel>
                                <div className="relative">
                                  <ShieldCheck className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                                  <FormControl>
                                    <Input
                                      className="pl-10"
                                      placeholder="MED0001234567"
                                      {...field}
                                    />
                                  </FormControl>
                                </div>
                                <FormMessage />
                              </FormItem>
                            )}
                          />
                          <FormField
                            control={methods.control}
                            name="country"
                            render={({ field }: any) => (
                              <FormItem>
                                <FormLabel>Country</FormLabel>
                                <div className="relative">
                                  <Globe className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                                  <FormControl>
                                    <Input className="pl-10" {...field} />
                                  </FormControl>
                                </div>
                                <FormMessage />
                              </FormItem>
                            )}
                          />
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                          <FormField
                            control={methods.control}
                            name="dentistCategory"
                            render={({ field }: any) => (
                              <FormItem>
                                <FormLabel>Category</FormLabel>
                                <div className="relative">
                                  <Stethoscope className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 z-10" />
                                  <FormControl>
                                    <select
                                      {...field}
                                      className="flex h-10 w-full rounded-xl border border-input bg-background/50 pl-10 pr-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                                    >
                                      <option>General Dentist</option>
                                      <option>Periodontist</option>
                                      <option>Endodontist</option>
                                      <option>Orthodontist</option>
                                      <option>Prosthodontist</option>
                                      <option>Oral Surgeon</option>
                                    </select>
                                  </FormControl>
                                </div>
                                <FormMessage />
                              </FormItem>
                            )}
                          />
                          <FormField
                            control={methods.control}
                            name="salutation"
                            render={({ field }: any) => (
                              <FormItem>
                                <FormLabel>Salutation (Optional)</FormLabel>
                                <FormControl>
                                  <Input placeholder="e.g. Dr." {...field} />
                                </FormControl>
                                <FormMessage />
                              </FormItem>
                            )}
                          />
                        </div>

                        <div className="flex items-center justify-between pt-4">
                          <Button
                            type="button"
                            variant="ghost"
                            onClick={prevStep}
                            className="font-bold rounded-xl"
                          >
                            <ArrowLeft className="w-5 h-5 mr-2" />
                            Back
                          </Button>
                          <Button
                            type="submit"
                            disabled={isLoading}
                            className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold h-12 px-8 rounded-xl shadow-lg transition-all hover:scale-[1.02] active:scale-[0.98]"
                          >
                            {isLoading ? (
                              <div className="flex items-center">
                                <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin mr-2" />
                                Creating...
                              </div>
                            ) : (
                              <div className="flex items-center">
                                Create & Verify
                                <ArrowRight className="w-5 h-5 ml-2" />
                              </div>
                            )}
                          </Button>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </form>
              </FormProvider>
            </CardContent>

            <CardFooter className="px-8 pb-8 pt-0 flex justify-center border-t border-slate-100 dark:border-slate-800">
              <div className="mt-6 text-sm text-slate-500 font-medium">
                Already have an account?{' '}
                <button
                  onClick={() => navigate('/login')}
                  className="text-blue-600 font-bold hover:underline"
                >
                  Sign In
                </button>
              </div>
            </CardFooter>
          </Card>
        </div>
      </div>
    </PageTransition>
  );
}

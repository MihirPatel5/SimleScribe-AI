import { motion } from 'framer-motion';
import {
    ArrowRight,
    Sparkles,
    ShieldCheck,
    Mic,
    FileText,
    Clock,
    Zap,
    CheckCircle,
    Menu,
    X
} from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { StaticLogo } from '@/components/shared/AnimatedLogo';
import { PageTransition } from '@/components/shared/PageTransition';

export default function LandingPage() {
    const navigate = useNavigate();
    const [isMenuOpen, setIsMenuOpen] = useState(false);

    const features = [
        {
            icon: <Sparkles className="w-6 h-6 text-blue-600" />,
            title: "AI Note Generation",
            description: "Convert dictation into structured clinical notes in seconds using advanced dental models."
        },
        {
            icon: <ShieldCheck className="w-6 h-6 text-emerald-600" />,
            title: "HIPAA Compliant",
            description: "Enterprise-grade security and privacy protection for all patient medical data."
        },
        {
            icon: <Clock className="w-6 h-6 text-indigo-600" />,
            title: "Save 2+ Hours Daily",
            description: "Eliminate manual data entry and focus more on treatment and patient care."
        },
        {
            icon: <Zap className="w-6 h-6 text-amber-600" />,
            title: "Instant Integration",
            description: "Works seamlessly across multiple clinics and workplaces with centralized control."
        }
    ];

    return (
        <PageTransition>
            <div className="min-h-screen bg-white selection:bg-blue-100">
                {/* Navigation */}
                <nav className="fixed top-0 w-full z-50 bg-white/80 backdrop-blur-xl border-b border-slate-100">
                    <div className="max-w-7xl mx-auto px-6 h-20 flex items-center justify-between">
                        <div className="flex items-center gap-3 cursor-pointer" onClick={() => navigate('/')}>
                            <div className="p-2 bg-slate-50 rounded-xl border border-slate-100 shadow-sm">
                                <StaticLogo size="sm" />
                            </div>
                            <span className="text-xl font-black text-slate-900 tracking-tight">
                                SmileScribe <span className="text-blue-600">AI</span>
                            </span>
                        </div>

                        {/* Desktop Nav */}
                        <div className="hidden md:flex items-center gap-8">
                            <a href="#features" className="text-sm font-bold text-slate-600 hover:text-blue-600 transition-colors">Features</a>
                            <a href="#workflow" className="text-sm font-bold text-slate-600 hover:text-blue-600 transition-colors">Workflow</a>
                            <div className="h-6 w-px bg-slate-200" />
                            <button
                                onClick={() => navigate('/login')}
                                className="text-sm font-black text-slate-900 hover:text-blue-600 transition-colors"
                            >
                                Sign In
                            </button>
                            <Button
                                onClick={() => navigate('/signup')}
                                className="bg-blue-600 hover:bg-blue-700 text-white rounded-xl px-6 h-11 font-bold shadow-lg shadow-blue-100"
                            >
                                Get Started
                            </Button>
                        </div>

                        {/* Mobile Menu Toggle */}
                        <button className="md:hidden p-2 text-slate-600" onClick={() => setIsMenuOpen(!isMenuOpen)}>
                            {isMenuOpen ? <X /> : <Menu />}
                        </button>
                    </div>

                    {/* Mobile Menu */}
                    {isMenuOpen && (
                        <motion.div
                            initial={{ opacity: 0, y: -20 }}
                            animate={{ opacity: 1, y: 0 }}
                            className="md:hidden bg-white border-b border-slate-100 p-6 flex flex-col gap-4"
                        >
                            <a href="#features" className="font-bold text-slate-900">Features</a>
                            <a href="#workflow" className="font-bold text-slate-900">Workflow</a>
                            <Button onClick={() => navigate('/login')} variant="ghost" className="justify-start px-0">Sign In</Button>
                            <Button onClick={() => navigate('/signup')} className="bg-blue-600 text-white">Get Started</Button>
                        </motion.div>
                    )}
                </nav>

                {/* Hero Section */}
                <section className="relative pt-40 pb-20 overflow-hidden">
                    {/* Background Decorative Elements */}
                    <div className="absolute top-0 right-0 w-[800px] h-[800px] bg-blue-50 rounded-full blur-[120px] -translate-y-1/2 translate-x-1/2 pointer-events-none opacity-50" />
                    <div className="absolute bottom-0 left-0 w-[600px] h-[600px] bg-emerald-50 rounded-full blur-[100px] translate-y-1/2 -translate-x-1/2 pointer-events-none opacity-50" />

                    <div className="max-w-7xl mx-auto px-6 grid lg:grid-cols-2 gap-16 items-center">
                        <motion.div
                            initial={{ opacity: 0, x: -30 }}
                            animate={{ opacity: 1, x: 0 }}
                            transition={{ duration: 0.8 }}
                        >
                            <div className="inline-flex items-center gap-2 px-3 py-1 bg-blue-50 rounded-full border border-blue-100 mb-8">
                                <span className="relative flex h-2 w-2">
                                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-blue-400 opacity-75"></span>
                                    <span className="relative inline-flex rounded-full h-2 w-2 bg-blue-500"></span>
                                </span>
                                <span className="text-[10px] font-black uppercase tracking-widest text-blue-700 pt-0.5">Now in Beta: AI Clinical Review</span>
                            </div>

                            <h1 className="text-6xl sm:text-7xl font-black text-slate-900 leading-[1.05] tracking-tight mb-8">
                                The AI assist <br />
                                dentists <span className="bg-clip-text text-transparent bg-gradient-to-r from-blue-600 to-emerald-500">love.</span>
                            </h1>

                            <p className="text-xl text-slate-600 leading-relaxed mb-10 max-w-lg">
                                Automate your clinical documentation with industry-leading AI. Stop chart typing and start focusing on your patients.
                            </p>

                            <div className="flex flex-col sm:flex-row gap-4">
                                <Button
                                    onClick={() => navigate('/signup')}
                                    className="h-16 px-10 bg-blue-600 hover:bg-blue-700 text-white rounded-[1.25rem] text-lg font-black shadow-2xl shadow-blue-200 transition-all active:scale-[0.98]"
                                >
                                    Start Your Free Trial
                                    <ArrowRight className="ml-2 w-5 h-5" />
                                </Button>
                                <Button
                                    variant="ghost"
                                    className="h-16 px-8 text-slate-600 hover:bg-slate-50 rounded-[1.25rem] text-lg font-bold"
                                >
                                    Watch Demo
                                </Button>
                            </div>

                            <div className="mt-12 flex items-center gap-6">
                                <div className="flex -space-x-3">
                                    {[1, 2, 3, 4].map(i => (
                                        <div key={i} className="w-10 h-10 rounded-full border-2 border-white bg-slate-200" />
                                    ))}
                                </div>
                                <p className="text-sm font-bold text-slate-500">
                                    Joined by <span className="text-slate-900">500+</span> dental clinics
                                </p>
                            </div>
                        </motion.div>

                        <motion.div
                            initial={{ opacity: 0, scale: 0.9 }}
                            animate={{ opacity: 1, scale: 1 }}
                            transition={{ duration: 1, delay: 0.2 }}
                            className="relative"
                        >
                            <div className="relative z-10 bg-white rounded-[2.5rem] shadow-2xl border border-slate-100 overflow-hidden aspect-[4/3] flex items-center justify-center p-12">
                                <div className="w-full h-full bg-slate-50 rounded-2xl flex flex-col items-center justify-center gap-6">
                                    <Mic className="w-16 h-16 text-blue-400 animate-pulse" />
                                    <div className="space-y-3 text-center">
                                        <div className="h-4 w-48 bg-slate-200 rounded-full animate-pulse mx-auto" />
                                        <div className="h-4 w-32 bg-slate-100 rounded-full animate-pulse mx-auto" />
                                    </div>
                                </div>
                            </div>
                            {/* Floating badges */}
                            <motion.div
                                animate={{ y: [0, -10, 0] }}
                                transition={{ duration: 4, repeat: Infinity, ease: "easeInOut" }}
                                className="absolute -top-6 -right-6 z-20 bg-white p-6 rounded-3xl shadow-xl border border-slate-100 flex items-center gap-4"
                            >
                                <div className="w-10 h-10 bg-emerald-100 rounded-xl flex items-center justify-center">
                                    <CheckCircle className="w-6 h-6 text-emerald-600" />
                                </div>
                                <div>
                                    <p className="text-xs font-black uppercase tracking-widest text-slate-400 leading-none mb-1">Status</p>
                                    <p className="text-sm font-bold text-slate-900 leading-none">Note Generated</p>
                                </div>
                            </motion.div>
                        </motion.div>
                    </div>
                </section>

                {/* Features Grid */}
                <section id="features" className="py-32 bg-slate-50/50">
                    <div className="max-w-7xl mx-auto px-6">
                        <div className="text-center mb-20">
                            <h2 className="text-4xl font-black text-slate-900 tracking-tight mb-4">Precision clinical tools.</h2>
                            <p className="text-lg text-slate-500 font-medium">Built by dentists, for dentists.</p>
                        </div>

                        <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-8">
                            {features.map((feature, idx) => (
                                <motion.div
                                    key={idx}
                                    whileHover={{ y: -8 }}
                                    className="bg-white p-8 rounded-[2rem] border border-slate-100 shadow-sm hover:shadow-xl transition-all"
                                >
                                    <div className="mb-6">{feature.icon}</div>
                                    <h3 className="text-lg font-black text-slate-900 mb-3">{feature.title}</h3>
                                    <p className="text-slate-500 font-medium leading-relaxed text-sm">{feature.description}</p>
                                </motion.div>
                            ))}
                        </div>
                    </div>
                </section>

                {/* Workflow Section */}
                <section id="workflow" className="py-32">
                    <div className="max-w-7xl mx-auto px-6 grid md:grid-cols-2 gap-20 items-center">
                        <div>
                            <h2 className="text-4xl font-black text-slate-900 tracking-tight mb-6">Optimized for speed.</h2>
                            <div className="space-y-8">
                                {[
                                    { step: "01", title: "Select Template", desc: "Choose from our clinical library or create your own." },
                                    { step: "02", title: "Dictate Data", desc: "Speak naturally, our AI understands dental terminology." },
                                    { step: "03", title: "Review & Sign", desc: "Verify the generated note and synchronize to EMS." }
                                ].map((item, i) => (
                                    <div key={i} className="flex gap-6">
                                        <span className="text-4xl font-black text-blue-100">{item.step}</span>
                                        <div>
                                            <h4 className="text-xl font-black text-slate-900 mb-1">{item.title}</h4>
                                            <p className="text-slate-500 font-medium">{item.desc}</p>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                        <div className="bg-slate-900 rounded-[3rem] p-12 overflow-hidden relative min-h-[500px] flex items-center justify-center">
                            <div className="absolute top-0 right-0 w-full h-full bg-gradient-to-br from-blue-600/20 to-transparent" />
                            <FileText className="w-32 h-32 text-blue-500/20 absolute bottom-10 right-10" />
                            <div className="relative z-10 text-center space-y-6">
                                <p className="text-white text-3xl font-black tracking-tight leading-tight">Ready to ditch <br /> paperwork?</p>
                                <Button
                                    onClick={() => navigate('/signup')}
                                    className="bg-white text-slate-900 hover:bg-slate-50 rounded-xl px-8 h-12 font-black"
                                >
                                    Join the waitlist
                                </Button>
                            </div>
                        </div>
                    </div>
                </section>

                {/* Footer */}
                <footer className="py-20 border-t border-slate-100">
                    <div className="max-w-7xl mx-auto px-6 text-center">
                        <div className="flex justify-center mb-8">
                            <StaticLogo size="md" />
                        </div>
                        <p className="text-slate-400 font-medium mb-8">© 2026 SmileScribe AI. All rights reserved.</p>
                        <div className="flex justify-center gap-8">
                            <a href="#" className="text-sm font-bold text-slate-600 hover:text-blue-600">Privacy Policy</a>
                            <a href="#" className="text-sm font-bold text-slate-600 hover:text-blue-600">Terms of Service</a>
                            <a href="#" className="text-sm font-bold text-slate-600 hover:text-blue-600">Contact Us</a>
                        </div>
                    </div>
                </footer>
            </div>
        </PageTransition>
    );
}

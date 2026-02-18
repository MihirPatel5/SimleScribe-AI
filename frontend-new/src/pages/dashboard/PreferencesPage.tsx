import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
    User,
    Stethoscope,
    Settings,
    CreditCard,
    ChevronRight,
    Search
} from 'lucide-react';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { PageTransition } from '@/components/shared/PageTransition';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils/cn';
import { GeneralTab } from '@/components/preferences/GeneralTab';
import { ClinicalTab } from '@/components/preferences/ClinicalTab';
import { WorkplaceTab } from '@/components/preferences/WorkplaceTab';
import { BillingTab } from '@/components/preferences/BillingTab';

const tabs = [
    { id: 'general', label: 'General', icon: User, desc: 'Profile & account settings' },
    { id: 'clinical', label: 'Clinical', icon: Stethoscope, desc: 'Note & charting preferences' },
    { id: 'workplace', label: 'Workplace', icon: Settings, desc: 'Surgery & staff automation' },
    { id: 'billing', label: 'Billing', icon: CreditCard, desc: 'Plans & payment methods' },
];

export const PreferencesPage = () => {
    const [activeTab, setActiveTab] = useState('general');
    const currentWorkplaceId = localStorage.getItem('currentWorkplaceId') || '';

    // If no workplace is selected, clinical and workplace tabs might be limited
    // In this MVP, we assume a workplace is active to show these settings

    return (
        <DashboardLayout>
            <PageTransition>
                <div className="space-y-8">
                    {/* Header */}
                    <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
                        <div>
                            <h1 className="text-4xl font-extrabold text-slate-900 tracking-tight">
                                Settings
                            </h1>
                            <p className="text-slate-500 mt-2 text-lg">
                                Manage your personal account and clinical surgery preferences.
                            </p>
                        </div>
                    </div>

                    <div className="flex flex-col lg:flex-row gap-8">
                        {/* Sidebar Tabs */}
                        <aside className="w-full lg:w-80 space-y-2">
                            {tabs.map((tab) => (
                                <button
                                    key={tab.id}
                                    onClick={() => setActiveTab(tab.id)}
                                    className={cn(
                                        "w-full flex items-center gap-4 p-4 rounded-[2rem] transition-all text-left group",
                                        activeTab === tab.id
                                            ? "bg-white shadow-xl shadow-blue-500/10 border border-blue-50"
                                            : "hover:bg-white/60 text-slate-500 border border-transparent"
                                    )}
                                >
                                    <div className={cn(
                                        "w-12 h-12 rounded-2xl flex items-center justify-center transition-all",
                                        activeTab === tab.id
                                            ? "bg-blue-600 text-white shadow-lg shadow-blue-600/20"
                                            : "bg-slate-100 text-slate-400 group-hover:bg-slate-200"
                                    )}>
                                        <tab.icon className="w-6 h-6" />
                                    </div>
                                    <div className="flex-1">
                                        <div className={cn(
                                            "font-bold text-base transition-colors",
                                            activeTab === tab.id ? "text-slate-900" : "text-slate-600"
                                        )}>
                                            {tab.label}
                                        </div>
                                        <div className="text-[10px] text-slate-400 font-bold uppercase tracking-widest leading-none mt-1">
                                            {tab.desc}
                                        </div>
                                    </div>
                                    <ChevronRight className={cn(
                                        "w-4 h-4 transition-all",
                                        activeTab === tab.id ? "text-blue-600 opacity-100" : "opacity-0 -translate-x-2"
                                    )} />
                                </button>
                            ))}

                            <div className="mt-8 p-6 bg-gradient-to-br from-blue-600 to-indigo-700 rounded-[2.5rem] text-white shadow-xl shadow-blue-600/20 relative overflow-hidden group">
                                <div className="absolute top-0 right-0 p-4 opacity-10 group-hover:scale-110 transition-transform">
                                    <Search className="w-24 h-24" />
                                </div>
                                <h4 className="font-bold text-lg leading-snug">Need help with settings?</h4>
                                <p className="text-white/70 text-sm mt-2 font-medium">
                                    Check our knowledge base for detailed guides.
                                </p>
                                <Button className="mt-6 bg-white text-blue-600 hover:bg-blue-50 font-bold rounded-2xl w-full">
                                    Documentation
                                </Button>
                            </div>
                        </aside>

                        {/* Content Area */}
                        <main className="flex-1">
                            <AnimatePresence mode="wait">
                                <motion.div
                                    key={activeTab}
                                    initial={{ opacity: 0, y: 10 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    exit={{ opacity: 0, y: -10 }}
                                    transition={{ duration: 0.2 }}
                                >
                                    {activeTab === 'general' && <GeneralTab />}
                                    {activeTab === 'clinical' && <ClinicalTab workplaceId={currentWorkplaceId} />}
                                    {activeTab === 'workplace' && <WorkplaceTab workplaceId={currentWorkplaceId} />}
                                    {activeTab === 'billing' && <BillingTab />}
                                </motion.div>
                            </AnimatePresence>
                        </main>
                    </div>
                </div>
            </PageTransition>
        </DashboardLayout>
    );
};

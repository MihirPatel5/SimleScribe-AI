import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useAuthStore } from '@/lib/store/authStore';
import { useWorkplaceStore } from '@/lib/store/workplaceStore';
import { PageTransition } from '@/components/shared/PageTransition';
import { WorkplaceSelection } from '@/components/workplace/WorkplaceSelection';
import { WorkplaceModal } from '@/components/workplace/WorkplaceModal';
import { WorkplaceVerificationModal } from '@/components/workplace/WorkplaceVerificationModal';
import { PatientSearch } from '@/components/patient/PatientSearch';
import { PatientList } from '@/components/patient/PatientList';
import { PatientModal } from '@/components/patient/PatientModal';
import { BulkUploadModal } from '@/components/patient/BulkUploadModal';
import { NoteHistoryModal } from '@/components/patient/NoteHistoryModal';
import { SubscriptionGuard } from '@/components/auth/SubscriptionGuard';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

import { StaticLogo } from '@/components/shared/AnimatedLogo';
import { workplaceApi } from '@/lib/api/workplace';
import { patientApi } from '@/lib/api/patient';
import type { Workplace, WorkplaceCreatePayload } from '@/lib/api/workplace';
import type { Patient, PatientCreatePayload } from '@/lib/api/patient';
import { toast } from 'react-toastify';
import { cn } from '@/lib/utils/cn';
import {
  LogOut,
  LayoutDashboard,
  Users,
  History as HistoryIcon,
  Settings,
  SlidersHorizontal,
  Search,
  Building2,
  Upload,
} from 'lucide-react';

export default function DashboardPage() {
  const navigate = useNavigate();
  const user = useAuthStore((state) => state.user);
  const logout = useAuthStore((state) => state.logout);

  const { workplaces, activeWorkplace, isLoading, fetchWorkplaces, setActiveWorkplace } =
    useWorkplaceStore();

  const [isWorkplaceModalOpen, setIsWorkplaceModalOpen] = useState(false);
  const [isVerificationModalOpen, setIsVerificationModalOpen] = useState(false);
  const [isPatientModalOpen, setIsPatientModalOpen] = useState(false);
  const [isBulkUploadModalOpen, setIsBulkUploadModalOpen] = useState(false);
  const [isHistoryModalOpen, setIsHistoryModalOpen] = useState(false);
  const [pendingWorkplace, setPendingWorkplace] = useState<Workplace | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [patients, setPatients] = useState<Patient[]>([]);
  const [isPatientsLoading, setIsPatientsLoading] = useState(false);
  const [selectedPatient, setSelectedPatient] = useState<Patient | null>(null);

  useEffect(() => {
    fetchWorkplaces();
  }, [fetchWorkplaces]);

  useEffect(() => {
    if (activeWorkplace) {
      fetchPatients();
    }
  }, [activeWorkplace, searchTerm]);

  const fetchPatients = async () => {
    if (!activeWorkplace) return;
    setIsPatientsLoading(true);
    try {
      const res = await patientApi.searchPatients(activeWorkplace.id, searchTerm);
      setPatients(res.data.results);
    } catch (error) {
      console.error('Failed to fetch patients:', error);
    } finally {
      setIsPatientsLoading(false);
    }
  };

  const handleSelectWorkplace = (workplace: Workplace) => {
    const verified = JSON.parse(localStorage.getItem('verifiedWorkplaces') || '[]');
    const timestamp = localStorage.getItem(`verification_timestamp_${workplace.id}`);

    // Check if verified within last 24 hours
    const isVerified =
      verified.includes(workplace.id) &&
      timestamp &&
      new Date().getTime() - new Date(timestamp).getTime() < 24 * 60 * 60 * 1000;

    if (isVerified || user?.role === 'admin' || user?.is_staff) {
      setActiveWorkplace(workplace);
    } else {
      setPendingWorkplace(workplace);
      setIsVerificationModalOpen(true);
    }
  };

  const handleCreateWorkplace = async (payload: WorkplaceCreatePayload) => {
    await workplaceApi.createWorkplace(payload);
    toast.success('Clinic added successfully!');
    fetchWorkplaces();
    setIsWorkplaceModalOpen(false);
  };

  const handleVerificationSuccess = () => {
    if (pendingWorkplace) {
      setActiveWorkplace(pendingWorkplace);
      setIsVerificationModalOpen(false);
      setPendingWorkplace(null);
    }
  };

  const handleSignOut = () => {
    logout();
    navigate('/login');
  };

  const handleCreatePatient = async (payload: PatientCreatePayload) => {
    if (!activeWorkplace) return;
    if (selectedPatient) {
      await patientApi.updatePatient(activeWorkplace.id, selectedPatient.id, payload);
      toast.success('Patient updated successfully!');
    } else {
      await patientApi.createPatient(activeWorkplace.id, payload);
      toast.success('Patient added successfully!');
    }
    fetchPatients();
    setIsPatientModalOpen(false);
  };

  const handleDeletePatient = async (patient: Patient) => {
    if (!activeWorkplace) return;
    try {
      await patientApi.deletePatient(activeWorkplace.id, patient.id);
      toast.success('Patient deleted successfully');
      fetchPatients();
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Failed to delete patient';
      toast.error(message);
    }
  };

  // If no active workplace, show selection screen
  if (!activeWorkplace) {
    return (
      <PageTransition>
        <div className="min-h-screen w-full mesh-gradient py-12 px-6">
          <div className="max-w-7xl mx-auto flex flex-col items-center">
            <motion.div
              initial={{ opacity: 0, y: -20 }}
              animate={{ opacity: 1, y: 0 }}
              className="text-center mb-16"
            >
              <div className="p-4 bg-white/50 dark:bg-slate-800/50 backdrop-blur-md rounded-[2rem] shadow-xl border border-white/50 dark:border-white/10 mb-8 inline-flex">
                <StaticLogo size="md" />
              </div>
              <h1 className="text-4xl font-bold text-slate-900 dark:text-white mb-4">
                Welcome back, {user?.full_name?.split(' ')[0] || 'Doctor'}
              </h1>
              <p className="text-lg text-slate-600 dark:text-slate-400">
                Please select a workplace to continue.
              </p>
            </motion.div>

            <WorkplaceSelection
              workplaces={workplaces}
              onSelect={handleSelectWorkplace}
              onAdd={() => setIsWorkplaceModalOpen(true)}
              isLoading={isLoading}
            />

            <div className="mt-16 flex items-center justify-center">
              <Button
                onClick={handleSignOut}
                variant="ghost"
                className="text-slate-500 hover:text-red-500 font-bold gap-2"
              >
                <LogOut className="w-4 h-4" />
                Sign Out
              </Button>
            </div>
          </div>

          <WorkplaceModal
            isOpen={isWorkplaceModalOpen}
            onClose={() => setIsWorkplaceModalOpen(false)}
            onSuccess={handleCreateWorkplace}
            mode="add"
          />

          <WorkplaceVerificationModal
            isOpen={isVerificationModalOpen}
            onClose={() => setIsVerificationModalOpen(false)}
            workplaceId={pendingWorkplace?.id || 0}
            workplaceName={pendingWorkplace?.name || ''}
            onSuccess={handleVerificationSuccess}
          />
        </div>
      </PageTransition>
    );
  }

  // Modern Dashboard Layout
  return (
    <PageTransition>
      <div className="flex h-screen bg-slate-50 dark:bg-slate-950 overflow-hidden">
        {/* Modern Sidebar */}
        <motion.aside
          initial={false}
          animate={{ width: sidebarOpen ? 280 : 80 }}
          className="relative z-20 flex flex-col glass border-r border-white/40 dark:border-white/5 shadow-2xl transition-all duration-300"
        >
          <div className="p-6 flex items-center gap-3">
            <StaticLogo size="sm" />
            {sidebarOpen && (
              <motion.span
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="font-bold text-xl bg-clip-text text-transparent bg-gradient-to-r from-blue-600 to-blue-400"
              >
                SmileScribe
              </motion.span>
            )}
          </div>

          <nav className="flex-1 px-4 space-y-2 mt-4">
            <SidebarLink icon={LayoutDashboard} label="Dashboard" active collapsed={!sidebarOpen} />
            <SidebarLink
              icon={Users}
              label="Patients"
              collapsed={!sidebarOpen}
              onClick={() => navigate('/dashboard/patients')}
            />
            <SidebarLink icon={HistoryIcon} label="Recent Notes" collapsed={!sidebarOpen} />
            <SidebarLink icon={Settings} label="Settings" collapsed={!sidebarOpen} />
          </nav>

          <div className="p-4 border-t border-slate-100 dark:border-slate-800">
            <div
              className={cn(
                'flex items-center gap-3 p-3 rounded-2xl bg-slate-100 dark:bg-slate-900',
                !sidebarOpen && 'justify-center'
              )}
            >
              <div className="w-10 h-10 rounded-xl bg-blue-600 flex items-center justify-center text-white font-bold shrink-0">
                {user?.full_name?.charAt(0) || 'D'}
              </div>
              {sidebarOpen && (
                <div className="flex-1 min-w-0">
                  <p className="font-bold text-sm truncate">{user?.full_name}</p>
                  <p className="text-xs text-slate-500 truncate">{user?.role}</p>
                </div>
              )}
              {sidebarOpen && (
                <button
                  onClick={handleSignOut}
                  className="p-1 hover:text-red-500 transition-colors"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        </motion.aside>

        {/* Main Content Area */}
        <main className="flex-1 overflow-y-auto w-full relative">
          <SubscriptionGuard>
            <header className="sticky top-0 z-10 p-6 flex items-center justify-between border-b border-slate-200 dark:border-slate-800 bg-white/50 dark:bg-slate-900/50 backdrop-blur-xl">
              <div className="flex items-center gap-4">
                <button
                  onClick={() => setSidebarOpen(!sidebarOpen)}
                  className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors"
                >
                  <SlidersHorizontal className="w-5 h-5 text-slate-500" />
                </button>
                <div>
                  <h2 className="text-xl font-bold">{activeWorkplace.name}</h2>
                  <p className="text-xs text-slate-500">Clinical Dashboard</p>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <Button
                  variant="outline"
                  size="sm"
                  className="font-bold gap-2 rounded-xl"
                  onClick={() => setIsBulkUploadModalOpen(true)}
                >
                  <Upload className="w-4 h-4" />
                  Bulk Import
                </Button>
                <div className="relative group w-64">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 group-focus-within:text-blue-500 transition-colors" />
                  <Input
                    className="pl-10 bg-slate-100 dark:bg-slate-800 border-transparent rounded-xl h-10"
                    placeholder="Search patients..."
                  />
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  className="font-bold gap-2 text-slate-500"
                  onClick={() => setActiveWorkplace(null)}
                >
                  <Building2 className="w-4 h-4" />
                  {sidebarOpen && 'Switch Clinic'}
                </Button>
              </div>
            </header>

            <div className="p-8 space-y-8">
              <PatientSearch
                onSearch={setSearchTerm}
                onAddPatient={() => {
                  setSelectedPatient(null);
                  setIsPatientModalOpen(true);
                }}
              />

              <div className="space-y-6">
                <div className="flex items-center justify-between">
                  <h3 className="text-xl font-bold">Clinical Records</h3>
                  {patients.length > 0 && (
                    <div className="text-sm text-slate-500 font-medium">
                      Showing {patients.length} patients
                    </div>
                  )}
                </div>

                <PatientList
                  patients={patients}
                  isLoading={isPatientsLoading}
                  onSelect={(patient) => {
                    setSelectedPatient(patient);
                    setIsPatientModalOpen(true);
                  }}
                  onAction={(patient, action) => {
                    if (action === 'new-note') {
                      navigate(`/notes/new?patientId=${patient.id}`);
                    } else if (action === 'history') {
                      setSelectedPatient(patient);
                      setIsHistoryModalOpen(true);
                    } else if (action === 'menu') {
                      setSelectedPatient(patient);
                      setIsPatientModalOpen(true);
                    } else if (action === 'delete') {
                      handleDeletePatient(patient);
                    }
                  }}
                />
              </div>
            </div>
          </SubscriptionGuard>
        </main>
      </div>
      <PatientModal
        isOpen={isPatientModalOpen}
        onClose={() => {
          setIsPatientModalOpen(false);
          setSelectedPatient(null);
        }}
        onSuccess={handleCreatePatient}
        patient={selectedPatient}
        mode={selectedPatient ? 'edit' : 'add'}
      />
      <BulkUploadModal
        isOpen={isBulkUploadModalOpen}
        onClose={() => setIsBulkUploadModalOpen(false)}
        onSuccess={fetchPatients}
        workplaceId={activeWorkplace.id}
      />
      <NoteHistoryModal
        isOpen={isHistoryModalOpen}
        onClose={() => setIsHistoryModalOpen(false)}
        patient={selectedPatient}
      />
    </PageTransition>
  );
}

function SidebarLink({
  icon: Icon,
  label,
  active,
  collapsed,
  onClick
}: {
  icon: any;
  label: string;
  active?: boolean;
  collapsed?: boolean;
  onClick?: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className={cn(
        'flex items-center gap-3 w-full p-3 rounded-2xl transition-all duration-200',
        active
          ? 'bg-blue-600 text-white shadow-lg shadow-blue-500/20'
          : 'text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-900 hover:text-slate-900 dark:hover:text-white',
        collapsed && 'justify-center'
      )}
    >
      <Icon className="w-5 h-5 shrink-0" />
      {!collapsed && <span className="font-bold text-sm">{label}</span>}
    </button>
  );
}

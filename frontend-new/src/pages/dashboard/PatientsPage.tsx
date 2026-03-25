import { useEffect, useState } from 'react';
import { useWorkplaceStore } from '@/lib/store/workplaceStore';
import { PatientList } from '@/components/patient/PatientList';
import { PatientModal } from '@/components/patient/PatientModal';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { PageTransition } from '@/components/shared/PageTransition';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { patientApi } from '@/lib/api/patient';
import type { Patient, PatientCreatePayload } from '@/lib/api/patient';
import { toast } from 'react-toastify';
import { Search, Plus, Users } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

export default function PatientsPage() {
    const navigate = useNavigate();
    const { activeWorkplace } = useWorkplaceStore();
    const [patients, setPatients] = useState<Patient[]>([]);
    const [isLoading, setIsLoading] = useState(false);
    const [searchTerm, setSearchTerm] = useState('');
    const [isPatientModalOpen, setIsPatientModalOpen] = useState(false);
    const [selectedPatient, setSelectedPatient] = useState<Patient | null>(null);

    useEffect(() => {
        if (activeWorkplace) {
            fetchPatients();
        }
    }, [activeWorkplace, searchTerm]);

    const fetchPatients = async () => {
        if (!activeWorkplace) return;
        setIsLoading(true);
        try {
            const res = await patientApi.searchPatients(activeWorkplace.id, searchTerm);
            setPatients(res.data.results);
        } catch (error) {
            console.error('Failed to fetch patients:', error);
            toast.error('Failed to load patients');
        } finally {
            setIsLoading(false);
        }
    };

    const handleCreatePatient = async (payload: PatientCreatePayload) => {
        if (!activeWorkplace) return;
        try {
            if (selectedPatient) {
                await patientApi.updatePatient(activeWorkplace.id, selectedPatient.id, payload);
                toast.success('Patient updated successfully!');
            } else {
                await patientApi.createPatient(activeWorkplace.id, payload);
                toast.success('Patient added successfully!');
            }
            fetchPatients();
            setIsPatientModalOpen(false);
        } catch (error) {
            toast.error('Operation failed');
        }
    };

    const handleDeletePatient = async (patient: Patient) => {
        if (!activeWorkplace) return;
        try {
            await patientApi.deletePatient(activeWorkplace.id, patient.id);
            toast.success('Patient deleted successfully');
            fetchPatients();
        } catch (error) {
            toast.error('Failed to delete patient');
        }
    };

    if (!activeWorkplace) {
        return (
            <DashboardLayout>
                <div className="flex flex-col items-center justify-center min-h-[60vh]">
                    <Users className="w-16 h-16 text-slate-300 mb-4" />
                    <h2 className="text-xl font-bold text-slate-900">No Clinic Selected</h2>
                    <p className="text-slate-500">Please select a clinic from the dashboard to manage patients.</p>
                </div>
            </DashboardLayout>
        );
    }

    return (
        <DashboardLayout>
            <PageTransition>
                <div className="p-8 space-y-8">
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
                        <div>
                            <h1 className="text-3xl font-black text-slate-900 tracking-tight flex items-center gap-3">
                                <Users className="w-8 h-8 text-blue-600" />
                                Patient Management
                            </h1>
                            <p className="text-slate-500 font-medium">
                                Manage and view clinical records for {activeWorkplace.name}
                            </p>
                        </div>
                        <Button
                            onClick={() => {
                                setSelectedPatient(null);
                                setIsPatientModalOpen(true);
                            }}
                            className="bg-blue-600 hover:bg-blue-700 text-white rounded-xl shadow-lg shadow-blue-200 font-bold px-8 gap-2 h-12"
                        >
                            <Plus className="w-5 h-5" />
                            Add New Patient
                        </Button>
                    </div>

                    <div className="relative group max-w-2xl">
                        <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400 group-focus-within:text-blue-500 transition-colors" />
                        <Input
                            className="pl-12 bg-white border-slate-200 rounded-2xl h-14 text-lg shadow-sm"
                            placeholder="Search patients by name or ID..."
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                        />
                    </div>

                    <div className="space-y-6">
                        <div className="flex items-center justify-between">
                            <h3 className="text-xl font-bold">Clinical Records</h3>
                            {patients.length > 0 && (
                                <div className="text-sm text-slate-500 font-medium">
                                    Total {patients.length} patients
                                </div>
                            )}
                        </div>

                        <PatientList
                            patients={patients}
                            isLoading={isLoading}
                            onSelect={(patient) => {
                                setSelectedPatient(patient);
                                setIsPatientModalOpen(true);
                            }}
                            onAction={(patient, action) => {
                                if (action === 'new-note') {
                                    navigate(`/notes/new?patientId=${patient.id}`);
                                } else if (action === 'history') {
                                    navigate(`/dashboard/patients/${patient.id}/history`);
                                } else if (action === 'delete') {
                                    handleDeletePatient(patient);
                                } else if (action === 'menu') {
                                    setSelectedPatient(patient);
                                    setIsPatientModalOpen(true);
                                }
                            }}
                        />
                    </div>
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
            </PageTransition>
        </DashboardLayout>
    );
}

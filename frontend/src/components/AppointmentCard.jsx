import { Clock, User, Phone } from "lucide-react";

export default function AppointmentCard({ appointment }) {
  const statusColors = {
    confirmed: "bg-green-100 text-green-800",
    pending: "bg-yellow-100 text-yellow-800",
    cancelled: "bg-red-100 text-red-800",
  };

  return (
    <div className="bg-white rounded-lg border border-gray-200 p-4 hover:shadow-md transition-shadow duration-200">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center space-x-3">
          <div className="w-10 h-10 bg-teal-100 rounded-full flex items-center justify-center">
            <User className="w-5 h-5 text-teal-600" />
          </div>
          <div>
            <h4 className="font-medium text-gray-900">
              {appointment.patientName}
            </h4>
            <p className="text-sm text-gray-500">{appointment.treatment}</p>
          </div>
        </div>
        <span
          className={`px-2 py-1 rounded-full text-xs font-medium ${statusColors[appointment.status]}`}
        >
          {appointment.status}
        </span>
      </div>

      <div className="flex items-center justify-between text-sm text-gray-600">
        <div className="flex items-center space-x-1">
          <Clock className="w-4 h-4" />
          <span>{appointment.time}</span>
        </div>
        <div className="flex items-center space-x-1">
          <Phone className="w-4 h-4" />
          <span>{appointment.phone}</span>
        </div>
      </div>
    </div>
  );
}

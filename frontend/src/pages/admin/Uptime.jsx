import React from "react";

const serviceStatuses = [
  {
    name: "Main API",
    status: "operational",
    color: "green",
  },
  {
    name: "Transcription Service",
    status: "operational",
    color: "green",
  },
  {
    name: "Database",
    status: "outage",
    color: "red",
  },
  {
    name: "Website",
    status: "degraded",
    color: "yellow",
  },
];

const SystemUptime = () => {
  return (
    <div className="p0 sm:p-6">
      <h2 className="text-3xl font-bold text-gray-800 mb-6">System Uptime</h2>

      <div className="bg-white p-6 rounded-lg shadow space-y-4">
        {serviceStatuses.map((service) => (
          <div
            key={service.name}
            className="flex flex-wrap gap-y-2 justify-between items-center"
          >
            <span className="font-medium">{service.name}</span>
            <span
              className={`text-${service.color}-600 font-semibold bg-${service.color}-100 px-3 py-1 rounded-full`}
            >
              {service.status.charAt(0).toUpperCase() + service.status.slice(1)}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
};

export default SystemUptime;

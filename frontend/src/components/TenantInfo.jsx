/**
 * TenantInfo - Debug component to display current tenant context
 */
import React from "react";
import { getTenantInfo } from "../utils/tenant";

const TenantInfo = () => {
  const tenant = getTenantInfo();

  if (!tenant.isTenant) {
    return (
      <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 mb-4">
        <h3 className="text-blue-800 font-semibold mb-2">
          🏢 Multi-Tenant Status
        </h3>
        <p className="text-blue-600">Public Domain - Main DentalNote AI Site</p>
        <p className="text-sm text-blue-500 mt-1">
          To test tenant functionality, use: tenant-name.localhost:5173
        </p>
      </div>
    );
  }

  return (
    <div className="bg-green-50 border border-green-200 rounded-lg p-4 mb-4">
      <h3 className="text-green-800 font-semibold mb-2">
        🏢 Tenant Context Active
      </h3>
      <div className="space-y-2 text-sm">
        <div>
          <strong>Tenant:</strong>{" "}
          <span className="text-green-700">{tenant.tenantSlug}</span>
        </div>
        <div>
          <strong>Environment:</strong>{" "}
          <span className="text-green-700">
            {tenant.isProduction ? "Production" : "Development"}
          </span>
        </div>
        <div>
          <strong>Base URL:</strong>{" "}
          <span className="text-green-700">{tenant.baseURL}</span>
        </div>
        <div>
          <strong>API URL:</strong>{" "}
          <span className="text-green-700">{tenant.apiURL}</span>
        </div>
      </div>
      <div className="mt-3 p-2 bg-green-100 rounded text-xs">
        <strong>Schema-based multi-tenancy active!</strong> This tenant has
        isolated data.
      </div>
    </div>
  );
};

export default TenantInfo;

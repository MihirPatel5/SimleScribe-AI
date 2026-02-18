import React, { useState } from "react";

const ApiRateLimiter = () => {
  const [settings, setSettings] = useState({
    requestsPerMinute: 100,
    burstCapacity: 50,
  });

  const handleSliderChange = (type) => (e) => {
    const value = parseInt(e.target.value);
    setSettings((prev) => ({
      ...prev,
      [type]: value,
    }));
  };

  const handleSave = () => {
    // TODO: Implement API call to save settings
  };

  return (
    <div className="p-3 sm:p-6">
      <h2 className="text-3xl font-bold text-gray-800 mb-6">
        API Rate Limiter
      </h2>

      <div className="bg-white p-3 sm:p-6 rounded-lg shadow max-w-xl">
        <div className="mb-6">
          <label className="block text-gray-700 font-medium mb-2">
            Requests per Minute
          </label>
          <input
            type="range"
            min="10"
            max="1000"
            value={settings.requestsPerMinute}
            onChange={handleSliderChange("requestsPerMinute")}
            className="w-full"
          />
          <span className="text-gray-600">
            {settings.requestsPerMinute} req/min
          </span>
        </div>

        <div className="mb-6">
          <label className="block text-gray-700 font-medium mb-2">
            Burst Capacity
          </label>
          <input
            type="range"
            min="10"
            max="500"
            value={settings.burstCapacity}
            onChange={handleSliderChange("burstCapacity")}
            className="w-full"
          />
          <span className="text-gray-600">
            {settings.burstCapacity} requests
          </span>
        </div>

        <button
          onClick={handleSave}
          className="bg-blue-600 hover:bg-blue-700 text-white font-semibold py-2 px-4 rounded-lg"
        >
          Save Settings
        </button>
      </div>
    </div>
  );
};

export default ApiRateLimiter;

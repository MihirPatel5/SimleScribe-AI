import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    host: "0.0.0.0", // Allow external connections for subdomain testing
    port: 5173,
    proxy: {
      "/api": {
        target: "http://127.0.0.1:8000",
        changeOrigin: true,
        secure: false,
        // Support tenant subdomain headers
        onProxyReq: (proxyReq, req) => {
          // Forward the Host header for tenant detection
          if (req.headers.host) {
            proxyReq.setHeader(
              "Host",
              req.headers.host.replace(":5173", ":8000"),
            );
          }
        },
      },
    },
  },
  // Allow subdomain access in development
  define: {
    __DEV__: JSON.stringify(true),
  },
});

import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";
import { networkInterfaces } from "node:os";


function getFrontendOrigin(req) {
  const host = req.headers.host;
  const addresses = Object.values(networkInterfaces())
    .flat()
    .filter(
      (item) =>
        item &&
        item.family === "IPv4" &&
        !item.internal
    )
    .map((item) => item.address);

  const allowed = addresses.flatMap((ip) => [
    `${ip}:5173`,
    `${ip}:4173`,
  ]);

  return allowed.includes(host)
    ? `http://${host}`
    : "";
}
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");

  const backendURL =
    env.VITE_BACKEND_URL || "http://127.0.0.1:8080";

  const proxy = {
    "/api": {
  target: backendURL,
  changeOrigin: true,

  configure(proxy) {
    proxy.on("proxyReq", (proxyReq, req) => {
      proxyReq.removeHeader("X-Kitakit-Origin");

      const origin = getFrontendOrigin(req);

      if (origin) {
        proxyReq.setHeader(
          "X-Kitakit-Origin",
          origin
        );
      }
    });
  },
},

    "/uploads": {
      target: backendURL,
      changeOrigin: true,
    },
  };

  return {
    plugins: [react()],

    server: {
      host: true,
      port: 5173,
      strictPort: true,
      proxy,
    },

    preview: {
      host: true,
      port: 4173,
      strictPort: true,
      proxy,
    },
  };
});
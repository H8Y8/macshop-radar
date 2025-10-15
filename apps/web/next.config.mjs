/** @type {import('next').NextConfig} */
const config = {
  experimental: {
    typedRoutes: true,
    serverActions: {
      bodySizeLimit: "2mb"
    }
  },
  reactStrictMode: true,
  poweredByHeader: false
};

export default config;
